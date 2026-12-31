import { GAME_CONFIG } from '@core/constants'
import type { SoundScene, Utterance } from '@systems/audio'
import { talkativeness } from '@systems/audio/soundtrack/voices'
import type { BehaviorState, CreatureInstance } from '@systems/creatures'
import { timeOfDay } from '@systems/economy'
import { VEHICLES } from '@systems/track/Train'
import { onDialogToggle } from '@ui/kit'
import * as THREE from 'three'
import { onGlobe } from '../globe/globe-moments'
import type { GameSystems } from '../SystemsCoordinator'
import { cueFor } from './cues'
import { Footsteps, hearFrom, listenForWater } from './surroundings'

const S = GAME_CONFIG.SOUND
/** Seconds between looks around: often enough to hear, seldom enough to cost nothing. */
const LOOK_EVERY = 0.2
const WATER_EVERY = 0.6
/** The same effect is not repeated sooner than this, however many messages arrive at once. */
const EFFECT_GAP = 0.12
const EYE_HEIGHT = 1.6
/** A journey that starts within this many seconds of the globe's own sound is the same one. */
const GLOBE_TRIP = 6
const ENGINE = VEHICLES[0]
type TrainState = SoundScene['train']
const NO_TRAIN: TrainState = { speed: 0, near: 0, pan: 0 }

/** What a creature says when its mood changes, and how likely it is to say anything. */
const ON_MOOD: Partial<Record<BehaviorState, readonly [Utterance, number]>> = {
  curious: ['call', 0.35],
  playing: ['happy', 0.6],
  feeding: ['happy', 0.4],
  territorial: ['angry', 0.7],
  fleeing: ['startled', 0.7],
  shy: ['startled', 0.25],
  posing: ['happy', 0.5],
}

/**
 * SoundDirector
 * Watches the game and tells the soundtrack about it: where the player is and what is around
 * them, the time of day, the train, the creatures nearby, and the news on screen. The rest of the
 * game doesn't know it is there. It loads with the soundtrack, after the first click.
 */
export class SoundDirector {
  private readonly systems: GameSystems
  private readonly extraCreatures: () => CreatureInstance[]
  private readonly forward = new THREE.Vector3()
  private readonly steps = new Footsteps()
  private readonly moods = new WeakMap<CreatureInstance, BehaviorState>()
  private readonly spoke = new WeakMap<CreatureInstance, number>()
  private readonly played = new Map<string, number>()
  private water = { near: 0, pan: 0 }
  private lookedAt = 0
  private waterAt = -1e9
  private quietUntil = 0
  private now = 0
  private trainWas: { halted: boolean; speed: number } | null = null
  private readonly engine = new THREE.Matrix4()
  private airborne = false

  constructor(systems: GameSystems, extraCreatures: () => CreatureInstance[]) {
    this.systems = systems
    this.extraCreatures = extraCreatures
    const { ui, maps, park, build } = systems
    ui.onToast = (message) => this.hear(message)
    onDialogToggle((open) => this.effect(open ? 'panel_open' : 'panel_close', 0.8))
    maps.onTravel(() => {
      this.steps.reset()
      // Setting off from a globe has already been heard
      const left = this.played.get('globe_leave') ?? Number.NEGATIVE_INFINITY
      if (this.now - left > GLOBE_TRIP) this.effect('travel')
    })
    onGlobe((moment) => this.effect(moment))
    let pieces = countPieces(park)
    park.onEdit(() => {
      const before = pieces
      pieces = countPieces(park)
      if (build.isActive()) this.effect(pieces < before ? 'build_remove' : 'build_place')
    })
  }

  private hear(message: string): void {
    const cue = cueFor(message)
    if (cue) this.effect(cue)
  }

  private effect(name: Parameters<GameSystems['audio']['playSoundEffect']>[0], volume = 1): void {
    if (this.now - (this.played.get(name) ?? -1) < EFFECT_GAP) return
    this.played.set(name, this.now)
    this.systems.audio.playSoundEffect(name, volume)
  }

  /** Call every frame, paused or not. */
  public update(now: number): void {
    this.now = now
    const { audio, camera, state } = this.systems
    if (!audio.isReady()) return
    const eye = camera.camera.position
    const forward = camera.camera.getWorldDirection(this.forward)
    audio.setEars({
      x: eye.x,
      y: eye.y,
      z: eye.z,
      forwardX: forward.x,
      forwardY: forward.y,
      forwardZ: forward.z,
    })
    if (!state.shouldPauseGameLoop()) this.walk()
    // By the clock on the wall, so a slow computer hears as much as a fast one
    const since = now - this.lookedAt
    if (since < LOOK_EVERY) return
    this.lookedAt = now
    this.look(forward)
    if (!state.shouldPauseGameLoop()) this.listenToCreatures(Math.min(since, 1))
  }

  private walk(): void {
    const { camera, scene } = this.systems
    if (camera.getMode() !== 'freeroam' || this.systems.build.isAbove()) {
      this.steps.reset()
      return
    }
    const { x, y, z } = camera.getPlayerPosition()
    const ground = scene.terrainSystem.getFloorHeightAt(x, z)
    const up = y - ground - EYE_HEIGHT
    if (up > 0.25) {
      if (!this.airborne) this.effect('jump')
      this.airborne = true
      this.steps.reset()
      return
    }
    if (this.airborne && up < 0.08) {
      this.airborne = false
      this.effect('land')
    }
    if (!this.steps.move(x, z, camera.isSprint() ? S.STRIDE_FAST : S.STRIDE)) return
    const land = scene.terrainSystem.getGround()
    const path = land ? Math.max(land.read(x, z, 'paving'), land.read(x, z, 'earth')) : 0
    this.effect(path > 0.4 ? 'step_gravel' : 'step_grass', camera.isSprint() ? 1.25 : 1)
  }

  /**
   * The park train, on board or from across the park: its speed drives the chuffs, and it brakes
   * and rings into a halt and whistles out of it.
   */
  private listenToTrain(right: { x: number; z: number }): TrainState {
    const { camera, audio, scene, maps } = this.systems
    const { train } = scene
    if (!train || !maps.isAtHub()) {
      this.trainWas = null
      return NO_TRAIN
    }
    const halted = train.getStation() !== null
    const speed = train.getSpeed()
    let { near, pan } = { near: 1, pan: 0 }
    if (camera.getMode() !== 'ride') {
      train.place(ENGINE, this.engine)
      const at = { x: this.engine.elements[12], z: this.engine.elements[14] }
      const heard = hearFrom(camera.camera.position, right, at, S.TRAIN.REACH)
      near = heard.near * S.TRAIN.BESIDE
      pan = heard.pan
    }
    const was = this.trainWas
    if (was && near > 0.02) {
      if (halted && !was.halted) audio.trainArrives(near, pan)
      if (was.halted && !halted) audio.trainWhistles(near, pan)
      const slow = S.TRAIN.BRAKES_AT
      if (!halted && was.speed >= slow && speed < slow) audio.trainBrakes(near, pan)
    }
    this.trainWas = { halted, speed }
    return { speed: Math.min(1, speed / GAME_CONFIG.TRAIN.CRUISE), near, pan }
  }

  /** The globe's hum, from the one in the plaza or the one where you land. */
  private listenToGlobe(right: { x: number; z: number }): SoundScene['hum'] {
    const { camera, scene } = this.systems
    const ball = scene.getGlobe()?.getBall()
    if (!ball) return { near: 0, pan: 0 }
    // From where the player stands: choosing a world, the view backs off to fit all of it in
    return hearFrom(camera.getPlayerPosition(), right, ball, S.HUM.REACH)
  }

  private look(forward: THREE.Vector3): void {
    const { audio, camera, scene, simClock, maps } = this.systems
    const { x, z } = camera.camera.position
    const def = maps.getCurrentDef()
    const biome = def?.biome ?? 'park'
    const flat = Math.hypot(forward.x, forward.z) || 1
    const right = { x: -forward.z / flat, z: forward.x / flat }
    if (this.now - this.waterAt >= WATER_EVERY) {
      this.waterAt = this.now
      // What fills the hollows of a lava, ice or cloud world makes no sound of water
      this.water = /lava|volcan|ember|cinder|ash|snow|ice|frost|float|cloud|sky/.test(biome)
        ? { near: 0, pan: 0 }
        : listenForWater(
            (px, pz) => scene.terrainSystem.getHeightAt(px, pz),
            x,
            z,
            right,
            S.WATER_REACH
          )
    }
    const time = timeOfDay(simClock.getTick())
    audio.update({
      atHome: maps.isAtHub(),
      biome,
      // Its music is one, but each region of the Kinlands has its own wildlife
      land: def?.evolving ? scene.terrainSystem.getBiomeAt(x, z) : undefined,
      hour: time.hour + time.minute / 60,
      night: time.night,
      waterNear: this.water.near,
      waterPan: this.water.pan,
      train: this.listenToTrain(right),
      hum: this.listenToGlobe(right),
    })
  }

  /** Creatures speak up when something changes for them, and now and then for no reason at all. */
  private listenToCreatures(seconds: number): void {
    const { creatures, residents, camera } = this.systems
    const eye = camera.camera.position
    const near: Array<{ creature: CreatureInstance; distance: number }> = []
    for (const creature of [
      ...creatures.getAllCreatures(),
      ...residents.getInstances(),
      ...this.extraCreatures(),
    ]) {
      const before = this.moods.get(creature)
      this.moods.set(creature, creature.behaviorState)
      if (!creature.group.visible) continue
      const distance = eye.distanceTo(creature.group.position)
      if (distance > S.CREATURES.REACH) continue
      near.push({ creature, distance })
      if (before === undefined || before === creature.behaviorState) continue
      const [meaning, chance] = ON_MOOD[creature.behaviorState] ?? []
      if (meaning && Math.random() < (chance ?? 0)) this.speak(creature, meaning)
    }
    if (near.length === 0) return
    if (Math.random() > (S.CREATURES.CALLS / 60) * seconds) return
    // Closer and chattier creatures are likelier to be the one
    const weights = near.map(
      ({ creature, distance }) => talkativeness(creature.genome) / (4 + distance)
    )
    let pick = Math.random() * weights.reduce((a, b) => a + b, 0)
    for (const [i, weight] of weights.entries()) {
      pick -= weight
      if (pick > 0) continue
      this.speak(near[i].creature, 'call')
      return
    }
  }

  private speak(creature: CreatureInstance, meaning: Utterance): void {
    if (this.now < this.quietUntil) return
    if (this.now - (this.spoke.get(creature) ?? -1e9) < S.CREATURES.REST) return
    this.quietUntil = this.now + S.CREATURES.GAP
    this.spoke.set(creature, this.now)
    this.systems.audio.speak(creature.genome, meaning, creature.group.position)
  }
}

function countPieces(park: GameSystems['park']): number {
  const { fences, water, roofs, props } = park.serialize()
  return fences.length + water.length + roofs.length + props.length
}
