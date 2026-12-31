import { ENCOUNTER } from '@core/constants/encounter-config'
import type { AudioManager } from '@systems/audio'
import type { CameraController } from '@systems/camera'
import type { BehaviorState, CreatureInstance } from '@systems/creatures'
import { generateSpeciesName } from '@systems/creatures/genome'
import { getRarityTier } from '@systems/economy'
import {
  type Body,
  catchChance,
  crateCost,
  type Flight,
  flyStep,
  type Landing,
  launch,
  type Mood,
  predict,
  rollCrate,
  type Senses,
  WildOne,
} from '@systems/encounter'
import type { InputManager } from '@systems/input'
import * as THREE from 'three'
import { ThrowArc } from './arc'
import { type BoardView, CrateBoard } from './board'
import { bodyOf, middleOf, shapeOf } from './body'
import { buildFoldedCrate, fitCrate, SprungCrate } from './crate'
import { EncounterEffects } from './effects'
import { type Mark, MarkSprite } from './marks'

const { THROW, CRATE, COST, MOOD } = ENCOUNTER

/** How far around the player wild creatures take part. */
const NEAR_M = 34
/** A creature this near is shown on the board even while the line misses it. */
const FOCUS_M = 26

export interface EncounterDeps {
  scene: THREE.Scene
  camera: CameraController
  input: InputManager
  audio: AudioManager
  /** Wild creatures that can be seen right now. */
  creatures: () => CreatureInstance[]
  groundAt: (x: number, z: number) => number
  canStand: (creature: CreatureInstance, x: number, z: number) => boolean
  /** Trust as a share of what it takes to walk in, 0..1. */
  trust: (creature: CreatureInstance) => number
  loseTrust: (creature: CreatureInstance, amount: number) => void
  pay: (coins: number, why: string) => void
  toast: (message: string) => void
  /** The crate has latched: it is the player's now. */
  caught: (creature: CreatureInstance) => void
  /** Take it out of the world. */
  remove: (creature: CreatureInstance) => void
}

/** The badge over a creature's head, by mood. */
const MARK: Partial<Record<Mood, Mark>> = {
  wary: 'noticed',
  windup: 'charge',
  charging: 'charge',
  winded: 'wornOut',
  wornOut: 'wornOut',
}

type Stage = 'spring' | 'settle' | 'rock' | 'latch' | 'stand' | 'burst'

interface Shut {
  creature: CreatureInstance
  wild: WildOne
  crate: SprungCrate
  at: THREE.Vector3
  radius: number
  squeeze: number
  holds: boolean
  rocks: number
  rocked: number
  stage: Stage
  t: number
}

interface Thrown {
  flight: Flight
  mesh: THREE.Mesh
  carry: number
}

const STATE: Record<Mood, BehaviorState> = {
  calm: 'idle',
  wary: 'curious',
  fleeing: 'fleeing',
  windup: 'territorial',
  charging: 'territorial',
  winded: 'resting',
  wornOut: 'resting',
  crated: 'hiding',
}

const WATCHING = {
  shy: 'Nervous, about to run',
  curious: 'Watching you',
  playful: 'Ready to play chase',
  aggressive: 'Sizing you up',
  territorial: 'Guarding its ground',
} as const

const DOING: Partial<Record<Mood, string>> = {
  calm: "Hasn't noticed you",
  fleeing: 'Running off',
  windup: 'About to charge: step aside!',
  charging: 'Charging!',
  winded: 'Out of breath: throw now',
  wornOut: 'Worn out',
  crated: 'In the crate',
}

const _look = new THREE.Vector3()
const _hand = new THREE.Vector3()

/**
 * A crate in hand, in the air and round a creature, and what the wild creatures nearby make of
 * it. The rules are in systems/encounter; this moves things and shows them.
 */
export class Encounter {
  private readonly deps: EncounterDeps
  private readonly wilds = new Map<CreatureInstance, WildOne>()
  private readonly marks = new Map<CreatureInstance, MarkSprite>()
  private readonly arc: ThrowArc
  private readonly board = new CrateBoard()
  private readonly effects: EncounterEffects
  private readonly inHand: THREE.Mesh
  private out = false
  private hasThrown = false
  private eager = false
  private wait = 0
  private thrown: Thrown | null = null
  private shut: Shut | null = null
  private shove: { x: number; z: number; t: number } | null = null
  private clock = 0
  private target: CreatureInstance | null = null

  constructor(deps: EncounterDeps) {
    this.deps = deps
    this.arc = new ThrowArc(deps.scene)
    this.effects = new EncounterEffects(deps.scene)
    this.inHand = buildFoldedCrate()
    this.inHand.visible = false
    this.inHand.castShadow = false
    this.inHand.scale.setScalar(0.62)
    deps.scene.add(this.inHand)
    window.addEventListener('pointerdown', this.onPointerDown)
  }

  // ---- What the player does --------------------------------------------------------------------

  public isOut(): boolean {
    return this.out
  }

  /** A crate is in the air or shut around something. */
  public isBusy(): boolean {
    return this.thrown !== null || this.shut !== null
  }

  public takeOut(): void {
    this.out = true
    this.wait = 0.15
  }

  public putAway(): void {
    if (!this.out) return
    this.out = false
    this.eager = false
    this.target = null
    this.arc.hide()
    this.board.show(null)
    this.inHand.visible = false
  }

  public throwCrate(): void {
    if (!this.out || this.isBusy()) return
    // Pressed a moment early: it goes as soon as it can
    this.eager = this.wait > 0
    if (this.eager) return
    const mesh = buildFoldedCrate()
    this.deps.scene.add(mesh)
    this.thrown = { flight: this.aim(), mesh, carry: 0 }
    this.wait = THROW.COOLDOWN_S
    this.hasThrown = true
    mesh.position.copy(this.thrown.flight.at as THREE.Vector3)
  }

  private onPointerDown = (e: PointerEvent): void => {
    // Without the mouse captured, a click is for the game window or a button
    if (!this.out || !this.deps.input.isPointerLocked()) return
    if (e.button === 0) this.throwCrate()
    else if (e.button === 2) this.putAway()
  }

  /** What `creature` is up to, for whoever runs a fight. */
  public wild(creature: CreatureInstance): WildOne {
    let wild = this.wilds.get(creature)
    if (!wild) {
      wild = new WildOne(creature.genome)
      this.wilds.set(creature, wild)
    }
    return wild
  }

  // ---- Every frame -----------------------------------------------------------------------------

  public update(dt: number): void {
    this.clock += dt
    this.wait = Math.max(0, this.wait - dt)
    if (this.out && this.deps.camera.getMode() !== 'freeroam') this.putAway()
    this.moveWild(dt)
    this.moveThrown(dt)
    this.moveShut(dt)
    this.moveShove(dt)
    this.effects.update(dt)
    if (this.eager && this.wait <= 0) this.throwCrate()
    if (this.out) this.showAim()
  }

  /** Leave everything as it is now: the player is off to another map. */
  public clear(): void {
    const { shut } = this
    if (shut) {
      // A crate that was going to hold still does
      if (shut.holds && shut.stage !== 'stand') this.settle(shut)
      if (shut.holds) this.deps.remove(shut.creature)
      shut.crate.dispose()
      this.shut = null
    }
    if (this.thrown) this.drop(this.thrown)
    this.thrown = null
    for (const creature of this.wilds.keys()) this.forget(creature)
    this.shove = null
    this.effects.clear()
    this.putAway()
  }

  // ---- Wild creatures --------------------------------------------------------------------------

  private moveWild(dt: number): void {
    const { camera } = this.deps
    const player = camera.getPlayerPosition()
    const near = this.deps
      .creatures()
      .filter((c) => Math.hypot(c.anchor.x - player.x, c.anchor.z - player.z) < NEAR_M)
    if (this.out) for (const creature of near) this.wild(creature)

    const present = new Set(this.wilds.size > 0 ? this.deps.creatures() : [])
    for (const [creature, wild] of this.wilds) {
      if (!present.has(creature) && creature !== this.shut?.creature) {
        this.forget(creature)
        continue
      }
      const senses: Senses = {
        self: creature.anchor,
        facing: creature.group.rotation.y,
        player,
        running: camera.isSprint(),
        // One that trusts the player isn't bothered by a crate
        threat: this.out && this.deps.trust(creature) < 1,
        canStand: (x, z) => this.deps.canStand(creature, x, z),
      }
      const move = wild.step(dt, senses)
      this.hear(creature, wild)
      const mood = wild.getMood()
      if (mood === 'calm') creature.drive = null
      else creature.drive = { ...move, state: STATE[mood] }
      this.showMark(dt, creature, MARK[mood] ?? null)
      if (wild.isSettled() && !this.out) this.forget(creature)
    }
  }

  private showMark(dt: number, creature: CreatureInstance, mark: Mark | null): void {
    let sprite = this.marks.get(creature)
    if (!sprite) {
      if (!mark) return
      sprite = new MarkSprite(this.deps.scene)
      this.marks.set(creature, sprite)
    }
    const { x, z, high } = bodyOf(creature)
    sprite.update(dt, mark, _hand.set(x, high, z), this.deps.camera.camera.position)
  }

  /** It is itself again, or gone. */
  private forget(creature: CreatureInstance): void {
    creature.drive = null
    this.wilds.delete(creature)
    this.marks.get(creature)?.dispose()
    this.marks.delete(creature)
  }

  private hear(creature: CreatureInstance, wild: WildOne): void {
    const { audio, toast } = this.deps
    for (const event of wild.takeEvents()) {
      const at = creature.group.position
      const wide = shapeOf(creature).width / 2
      switch (event) {
        case 'windup':
          audio.playSoundEffect('creature_growl', 0.7, at)
          this.effects.dust(this.feet(creature), wide, 10)
          break
        case 'charged':
        case 'fled':
          this.effects.dust(this.feet(creature), wide, 12)
          break
        case 'bumped': {
          const player = this.deps.camera.getPlayerPosition()
          const away = Math.hypot(player.x - at.x, player.z - at.z) || 1
          this.shove = { x: (player.x - at.x) / away, z: (player.z - at.z) / away, t: 0 }
          if (this.out) {
            this.putAway()
            toast('⚠️ It knocked the crate out of your hands. Step aside when it crouches')
          }
          break
        }
        case 'wornOut':
          this.effects.dust(this.feet(creature), wide, 18)
          break
      }
    }
  }

  private feet(creature: CreatureInstance): THREE.Vector3 {
    const { x, z } = middleOf(creature)
    return new THREE.Vector3(x, this.deps.groundAt(x, z), z)
  }

  private moveShove(dt: number): void {
    const { shove } = this
    if (!shove) return
    const { camera } = this.deps
    const left = 1 - shove.t / MOOD.SHOVE_S
    shove.t += dt
    const step = (MOOD.SHOVE_M / MOOD.SHOVE_S) * 2 * Math.max(0, left) * dt
    const at = camera.getPlayerPosition()
    if (camera.getMode() === 'freeroam')
      camera.teleport(at.x + shove.x * step, at.z + shove.z * step)
    if (shove.t >= MOOD.SHOVE_S) this.shove = null
  }

  // ---- The throw -------------------------------------------------------------------------------

  private aim(): Flight {
    const { camera } = this.deps.camera
    camera.getWorldDirection(_look)
    _hand.set(0.22, -0.18, -0.4).applyQuaternion(camera.quaternion).add(camera.position)
    return launch(_hand, _look)
  }

  private bodies(): Array<readonly [CreatureInstance, Body]> {
    const { camera, creatures } = this.deps
    const { x, z } = camera.getPlayerPosition()
    return creatures()
      .filter((c) => c !== this.shut?.creature)
      .filter((c) => Math.hypot(c.anchor.x - x, c.anchor.z - z) < NEAR_M)
      .map((c) => [c, bodyOf(c)] as const)
  }

  private moveThrown(dt: number): void {
    const { thrown } = this
    if (!thrown) return
    thrown.carry += dt
    const bodies = this.bodies()
    let landing: Landing<CreatureInstance> | null = null
    while (!landing && thrown.carry >= THROW.STEP_S) {
      thrown.carry -= THROW.STEP_S
      landing = flyStep(thrown.flight, this.deps.groundAt, bodies)
    }
    const { at, seconds } = thrown.flight
    thrown.mesh.position.set(at.x, at.y, at.z)
    thrown.mesh.rotation.set(-seconds * 9, seconds * 2.4, 0)
    if (!landing) return

    this.drop(thrown)
    this.thrown = null
    const spot = new THREE.Vector3(at.x, at.y, at.z)
    if (landing.on === 'creature') {
      this.shutAround(landing.target, spot)
      return
    }
    this.effects.dust(spot, 0.3, 10)
    this.wait = THROW.RETURN_S
    // It made a noise: whatever is close by looks up
    const player = this.deps.camera.getPlayerPosition()
    for (const [creature, wild] of this.wilds) {
      if (creature.group.position.distanceTo(spot) < 7) wild.startle(player, creature.anchor)
    }
  }

  private drop(thrown: Thrown): void {
    thrown.mesh.removeFromParent()
    thrown.mesh.geometry.dispose()
  }

  private chance(creature: CreatureInstance): number {
    const state = this.wild(creature).catchState(this.deps.trust(creature))
    return catchChance(creature.genome, state)
  }

  // ---- The crate round a creature ----------------------------------------------------------------

  private shutAround(creature: CreatureInstance, hit: THREE.Vector3): void {
    const chance = this.chance(creature)
    const wild = this.wild(creature)
    const { holds, rocks } = rollCrate(creature.genome.seed, wild.shutIn(), chance)
    const shape = shapeOf(creature)
    const fit = fitCrate(shape)
    const crate = new SprungCrate(fit.crate)
    const at = this.feet(creature)
    crate.group.position.copy(at)
    crate.group.rotation.y = creature.group.rotation.y
    this.deps.scene.add(crate.group)
    this.effects.sparks(hit, 0.7)
    const radius = Math.max(fit.crate.width, fit.crate.depth) / 2
    this.effects.dust(at, radius * 0.8, 20)
    this.shut = {
      creature,
      wild,
      crate,
      at,
      radius,
      squeeze: fit.squeeze,
      holds,
      rocks,
      rocked: 0,
      stage: 'spring',
      t: 0,
    }
  }

  private moveShut(dt: number): void {
    const { shut } = this
    if (!shut) return
    shut.t += dt
    const { crate, creature, at, radius } = shut
    const next = (stage: Stage) => {
      shut.stage = stage
      shut.t = 0
    }
    const inside = shut.stage !== 'burst'
    if (inside && shut.stage !== 'stand') {
      const scale = creature.group.scale.x
      creature.group.scale.setScalar(scale + (shut.squeeze - scale) * Math.min(1, dt * 14))
    }

    switch (shut.stage) {
      case 'spring':
        crate.setOpen(shut.t / CRATE.SPRING_S)
        if (shut.t >= CRATE.SPRING_S) {
          crate.setOpen(1)
          this.effects.dust(at, radius, 14)
          next('settle')
        }
        break
      case 'settle':
        crate.latch(shut.t / CRATE.SETTLE_S)
        if (shut.t >= CRATE.SETTLE_S) next('rock')
        break
      case 'rock': {
        const t = Math.min(1, shut.t / CRATE.ROCK_S)
        // A shove from inside, then it drops back and lies still a moment
        const lean = t < 0.6 ? Math.sin((t / 0.6) * Math.PI) : 0
        const side = shut.rocked % 2 === 0 ? 1 : -1
        crate.rock(lean * side * (0.6 + 0.2 * shut.rocked), shut.rocked % 2 === 1)
        if (t < 1) break
        shut.rocked++
        this.effects.dust(at, radius, 8)
        if (shut.rocked < shut.rocks) next('rock')
        else if (shut.holds) {
          this.settle(shut)
          next('latch')
        } else {
          this.breakOut(shut)
          next('burst')
        }
        break
      }
      case 'latch':
        crate.latch(shut.t / CRATE.LATCH_S)
        if (shut.t >= CRATE.LATCH_S) next('stand')
        break
      case 'stand':
        if (shut.t < CRATE.STAND_S) break
        crate.shrink((shut.t - CRATE.STAND_S) / 0.35)
        creature.group.scale.setScalar(
          shut.squeeze * Math.max(0.001, 1 - (shut.t - CRATE.STAND_S) / 0.35)
        )
        if (shut.t >= CRATE.STAND_S + 0.35) {
          this.effects.dust(at, radius * 0.5, 12)
          this.forget(creature)
          this.deps.remove(creature)
          crate.dispose()
          this.shut = null
        }
        break
      case 'burst': {
        const life = 1.6
        const scale = creature.group.scale.x
        creature.group.scale.setScalar(scale + (1 - scale) * Math.min(1, dt * 10))
        crate.fly(dt, shut.t / life)
        if (shut.t >= life) {
          creature.group.scale.setScalar(1)
          crate.dispose()
          this.shut = null
        }
        break
      }
    }
  }

  /** The latch drops. */
  private settle(shut: Shut): void {
    const top = shut.at.clone()
    top.y += shut.radius * 1.2
    this.effects.sparks(top, 1.3, true)
    this.deps.pay(crateCost('holds'), 'Transport crate')
    this.putAway()
    this.deps.caught(shut.creature)
  }

  private breakOut(shut: Shut): void {
    const { creature, wild } = shut
    shut.crate.burst()
    const middle = shut.at.clone()
    middle.y += shut.radius
    this.effects.sparks(middle, 1.2)
    this.effects.dust(shut.at, shut.radius, 26)
    this.deps.pay(crateCost('bursts'), 'Crate repair')
    this.deps.loseTrust(creature, COST.BURST_TRUST)
    wild.breakOut(this.deps.camera.getPlayerPosition(), creature.anchor)
    this.deps.toast(
      wild.isSpooked()
        ? `⚠️ It broke out and is spooked now: give it a minute (repair 🪙 ${COST.BURST})`
        : `⚠️ It broke out! (repair 🪙 ${COST.BURST})`
    )
  }

  // ---- What the player sees ----------------------------------------------------------------------

  private showAim(): void {
    const { camera } = this.deps.camera
    const ready = this.wait <= 0 && !this.isBusy()
    this.inHand.visible = ready
    if (ready) {
      const bob = Math.sin(this.clock * 2.1) * 0.008
      this.inHand.position
        .set(0.62, -0.42 + bob, -1.15)
        .applyQuaternion(camera.quaternion)
        .add(camera.position)
      this.inHand.quaternion.copy(camera.quaternion)
      this.inHand.rotateY(-0.5)
      this.inHand.rotateX(0.35)
    }

    const flight = this.aim()
    const path = predict(flight.at, _look, this.deps.groundAt, this.bodies())
    this.target = path.landing.on === 'creature' ? path.landing.target : null
    if (ready) {
      const end = path.points[path.points.length - 1]
      const ring = this.target
        ? { ...this.feet(this.target), radius: Math.max(0.8, bodyOf(this.target).radius * 1.25) }
        : path.landing.on === 'ground'
          ? { ...end, radius: 0.45 }
          : null
      this.arc.show(path, camera.position, ring)
    } else this.arc.hide()
    this.board.show(this.boardView())
  }

  /** The creature the crate would hit, else the one nearest the middle of the view. */
  private focus(): CreatureInstance | null {
    if (this.shut && this.shut.stage !== 'burst') return this.shut.creature
    // One that is coming at you matters most
    for (const [creature, wild] of this.wilds) {
      const mood = wild.getMood()
      if (mood === 'windup' || mood === 'charging') return creature
    }
    if (this.target) return this.target
    const { camera } = this.deps.camera
    let best: CreatureInstance | null = null
    let least = 0.5
    for (const creature of this.wilds.keys()) {
      _hand.copy(creature.group.position).sub(camera.position)
      if (_hand.length() > FOCUS_M) continue
      const off = _hand.angleTo(_look)
      if (off < least) {
        best = creature
        least = off
      }
    }
    return best
  }

  private boardView(): BoardView {
    const creature = this.focus()
    const wild = creature ? this.wild(creature) : null
    const mood = wild?.getMood() ?? 'calm'
    return {
      creature:
        creature && wild
          ? {
              name: generateSpeciesName(creature.genome),
              rarity: getRarityTier(creature.genome.rarity).name,
              strength: wild.getStrength(),
              doing:
                wild.isSpooked() && mood !== 'crated'
                  ? 'Spooked: give it a minute'
                  : (DOING[mood] ?? WATCHING[creature.genome.temperament]),
            }
          : null,
      chance: this.target && !this.isBusy() ? this.chance(this.target) : null,
      keys: this.hasThrown
        ? []
        : [
            ['Click', 'Throw'],
            ['Right-click', 'Put away'],
          ],
    }
  }
}
