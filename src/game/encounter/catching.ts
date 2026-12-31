import { ENCOUNTER } from '@core/constants/encounter-config'
import type { CreatureInstance } from '@systems/creatures'
import { rollCrate, type WildOne } from '@systems/encounter'
import type * as THREE from 'three'
import { shapeOf, sizeOf } from './body'
import { fitCrate, SprungCrate } from './crate'
import type { EncounterEffects } from './effects'

const { CRATE } = ENCOUNTER

type Stage = 'spring' | 'settle' | 'rock' | 'latch' | 'stand' | 'burst'

/** What just happened: the latch dropped, the crate burst, or nothing is left of it. */
export type CatchNews = 'latched' | 'burst' | 'over' | null

/** The burst crate's pieces lie about this long; a shut one takes this long to shrink away. */
const PIECES_S = 1.6
const LEAVE_S = 0.35

/** A crate that has sprung open round a creature, up to its end one way or the other. */
export class CrateRound {
  public readonly creature: CreatureInstance
  public readonly wild: WildOne
  /** Whether it is going to hold. Decided the moment it hits; the rocking only builds up to it. */
  public readonly holds: boolean
  public readonly radius: number
  public readonly at: THREE.Vector3
  private readonly crate: SprungCrate
  private readonly effects: EncounterEffects
  /** Its scale in the open, and in the crate. */
  private readonly size: number
  private readonly squeeze: number
  private readonly rocks: number
  private rocked = 0
  private stage: Stage = 'spring'
  private t = 0

  constructor(
    scene: THREE.Scene,
    effects: EncounterEffects,
    creature: CreatureInstance,
    wild: WildOne,
    chance: number,
    at: THREE.Vector3
  ) {
    const { holds, rocks } = rollCrate(creature.genome.seed, wild.shutIn(), chance)
    const fit = fitCrate(shapeOf(creature))
    this.creature = creature
    this.wild = wild
    this.effects = effects
    this.at = at
    this.holds = holds
    this.rocks = rocks
    this.size = sizeOf(creature)
    this.squeeze = fit.squeeze * this.size
    this.radius = Math.max(fit.crate.width, fit.crate.depth) / 2
    this.crate = new SprungCrate(fit.crate)
    this.crate.group.position.copy(at)
    this.crate.group.rotation.y = creature.group.rotation.y
    scene.add(this.crate.group)
    effects.dust(at, this.radius * 0.8, 20)
  }

  /** Still shut round it. */
  public isShut(): boolean {
    return this.stage !== 'burst'
  }

  /** Held, and already told so. */
  public isLatched(): boolean {
    return this.stage === 'latch' || this.stage === 'stand'
  }

  private enter(stage: Stage): void {
    this.stage = stage
    this.t = 0
  }

  public update(dt: number): CatchNews {
    this.t += dt
    const { crate, creature, at, radius, t } = this
    if (this.stage !== 'burst' && this.stage !== 'stand') {
      const scale = creature.group.scale.y
      creature.group.scale.setScalar(scale + (this.squeeze - scale) * Math.min(1, dt * 14))
    }

    switch (this.stage) {
      case 'spring':
        crate.setOpen(t / CRATE.SPRING_S)
        if (t < CRATE.SPRING_S) break
        this.effects.dust(at, radius, 14)
        this.enter('settle')
        break
      case 'settle':
        crate.latch(t / CRATE.SETTLE_S)
        if (t >= CRATE.SETTLE_S) this.enter('rock')
        break
      case 'rock':
        return this.rock(Math.min(1, t / CRATE.ROCK_S))
      case 'latch':
        crate.latch(t / CRATE.LATCH_S)
        if (t >= CRATE.LATCH_S) this.enter('stand')
        break
      case 'stand': {
        const gone = (t - CRATE.STAND_S) / LEAVE_S
        if (gone < 0) break
        crate.shrink(gone)
        creature.group.scale.setScalar(this.squeeze * Math.max(0.001, 1 - gone))
        if (gone < 1) break
        this.effects.dust(at, radius * 0.5, 12)
        return 'over'
      }
      case 'burst': {
        const scale = creature.group.scale.y
        creature.group.scale.setScalar(scale + (this.size - scale) * Math.min(1, dt * 10))
        crate.fly(dt, t / PIECES_S)
        if (t < PIECES_S) break
        creature.group.scale.setScalar(this.size)
        return 'over'
      }
    }
    return null
  }

  private rock(t: number): CatchNews {
    // A shove from inside, then it drops back and lies still a moment
    const lean = t < 0.6 ? Math.sin((t / 0.6) * Math.PI) : 0
    const side = this.rocked % 2 === 0 ? 1 : -1
    this.crate.rock(lean * side * (0.6 + 0.2 * this.rocked), this.rocked % 2 === 1)
    if (t < 1) return null
    this.rocked++
    this.effects.dust(this.at, this.radius, 8)
    if (this.rocked < this.rocks) {
      this.enter('rock')
      return null
    }
    if (this.holds) {
      this.enter('latch')
      return 'latched'
    }
    this.enter('burst')
    this.crate.burst()
    return 'burst'
  }

  public dispose(): void {
    this.crate.dispose()
  }
}
