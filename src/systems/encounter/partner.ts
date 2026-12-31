/**
 * The player's own creature out in the world: it walks at the player's side, goes for the wild one
 * it is sent at, strikes, steps back and strikes again. It gets worn out, never worse, and then
 * goes home to rest. Like WildOne it only decides; someone else moves it.
 */

import { ENCOUNTER } from '@core/constants/encounter-config'
import { type CombatStats, deriveCombatStats } from '@systems/arena'
import type { Genome } from '@systems/creatures/genome'
import {
  angleTo,
  between,
  clearWay,
  type Foe,
  type Move,
  REACH_M,
  type Senses,
  type Spot,
  strikeEvery,
  wrap,
} from './wild'

const { PARTNER, FIGHT } = ENCOUNTER

export type PartnerDoing = 'heel' | 'closing' | 'lunge' | 'back' | 'guard' | 'wornOut'

export interface PartnerSenses {
  self: Spot
  facing: number
  player: Spot
  /** Which way the player looks, radians, 0 along +z. */
  playerFacing: number
  /** The wild creature it was sent at. `down` while there is nothing left to fight. */
  foe: (Foe & { down: boolean }) | null
  /** How far its own body reaches, if known better than by its size. */
  reach?: number
  canStand: Senses['canStand']
}

export type PartnerEvent = 'struck' | 'wornOut' | 'lost'

export class Partner {
  public readonly genome: Genome
  public readonly stats: CombatStats
  private strength: number
  private doing: PartnerDoing = 'heel'
  private timer = 0
  private strikeIn = 0.4
  private quiet = 0
  /** It hasn't landed a hit in this fight yet: horns count for more. */
  private fresh = true
  private events: PartnerEvent[] = []

  /** `strength` is the share it sets out with. */
  constructor(genome: Genome, strength = 1) {
    this.genome = genome
    this.stats = deriveCombatStats(genome)
    this.strength = this.stats.maxHp * Math.min(1, Math.max(0, strength))
  }

  public getDoing(): PartnerDoing {
    return this.doing
  }

  public getStrength(): number {
    return this.strength / this.stats.maxHp
  }

  public takeEvents(): PartnerEvent[] {
    const events = this.events
    this.events = []
    return events
  }

  /** A new fight: its first hit is a first hit again. */
  public engage(): void {
    this.fresh = true
  }

  /** Whether the hit it is about to land is its first. Asking uses it up. */
  public isFirstHit(): boolean {
    const first = this.fresh
    this.fresh = false
    return first
  }

  public hurt(damage: number): number {
    if (!Number.isFinite(damage) || damage <= 0 || this.doing === 'wornOut') return 0
    const lost = Math.min(this.strength, damage)
    this.strength -= lost
    this.quiet = 0
    if (this.strength <= 0) {
      this.doing = 'wornOut'
      this.events.push('wornOut')
    }
    return lost
  }

  public step(dt: number, s: PartnerSenses): Move {
    this.strikeIn -= dt
    this.timer -= dt
    this.quiet += dt
    const tired = 0.6 * (1 - this.getStrength())
    const still = { heading: s.facing, pace: 0, face: s.facing, crouch: 0, tired }
    if (this.doing === 'wornOut') return { ...still, crouch: 1, tired: 1 }

    const { foe } = s
    if (!foe) {
      this.doing = 'heel'
      this.rest(dt)
      return { ...still, ...this.heel(s) }
    }
    const face = angleTo(s.self, foe)
    if (foe.down) {
      // It has done its part: stand over it while you throw
      this.doing = 'guard'
      this.rest(dt)
      return { ...still, face, ...this.standAside(s, foe) }
    }
    const gap = this.gap(s, foe)
    switch (this.doing) {
      case 'lunge':
        if (this.timer > 0) return { ...still, heading: face, face, pace: FIGHT.LUNGE_SPEED }
        if (gap <= FIGHT.REACH_M + 0.6) this.events.push('struck')
        this.doing = 'back'
        this.timer = FIGHT.BACK_S
        break
      case 'back':
        if (this.timer > 0)
          return { ...still, heading: face + Math.PI, face, pace: FIGHT.BACK_SPEED, crouch: 0.15 }
        this.doing = 'closing'
        break
      default:
        this.doing = 'closing'
    }
    const round = this.flank(s, foe)
    if (gap > FIGHT.REACH_M || round !== null) {
      const heading = clearWay(s.self, round ?? face, s.canStand) ?? face
      return { ...still, heading, face: heading, pace: this.chase() }
    }
    if (this.strikeIn <= 0 && this.doing === 'closing') {
      this.strikeIn = strikeEvery(this.stats)
      this.doing = 'lunge'
      this.timer = FIGHT.LUNGE_S
    }
    return { ...still, face, crouch: 0.2 }
  }

  /** Clear ground between it and the foe. */
  private gap(s: PartnerSenses, foe: Foe): number {
    return between(s.self, foe) - foe.reach - (s.reach ?? REACH_M[this.genome.size])
  }

  /** Whether it is in front of the foe as the player sees it, and a place beside the foe if so. */
  private besides(s: PartnerSenses, foe: Foe, room: number): { inTheWay: boolean; spot: Spot } {
    const toPlayer = angleTo(foe, s.player)
    const off = wrap(angleTo(foe, s.self) - toPlayer)
    // On whichever side it is already
    const at = toPlayer + (off < 0 ? -1 : 1) * (PARTNER.CLEAR_RAD + 0.35)
    const out = foe.reach + (s.reach ?? REACH_M[this.genome.size]) + room
    return {
      inTheWay: Math.abs(off) < PARTNER.CLEAR_RAD,
      spot: { x: foe.x + Math.sin(at) * out, z: foe.z + Math.cos(at) * out },
    }
  }

  /** The way round to the foe's side while it stands between the player and the foe, else null. */
  private flank(s: PartnerSenses, foe: Foe): number | null {
    if (this.doing !== 'closing' || between(s.self, foe) > PARTNER.FLANK_FROM_M) return null
    const { inTheWay, spot } = this.besides(s, foe, FIGHT.REACH_M)
    return inTheWay ? angleTo(s.self, spot) : null
  }

  /** Make room for the crate. */
  private standAside(s: PartnerSenses, foe: Foe): Partial<Move> {
    const { inTheWay, spot } = this.besides(s, foe, PARTNER.ASIDE_M)
    const off = between(s.self, spot)
    if (off < 0.5 || (!inTheWay && this.gap(s, foe) > PARTNER.ASIDE_M * 0.6)) return {}
    const heading = clearWay(s.self, angleTo(s.self, spot), s.canStand)
    if (heading === null) return {}
    return { heading, face: heading, pace: Math.min(3.5, off * 2 + 0.5) }
  }

  private heel(s: PartnerSenses): Partial<Move> {
    const [sin, cos] = [Math.sin(s.playerFacing), Math.cos(s.playerFacing)]
    const spot = {
      x: s.player.x - cos * PARTNER.HEEL_SIDE_M - sin * PARTNER.HEEL_BACK_M,
      z: s.player.z + sin * PARTNER.HEEL_SIDE_M - cos * PARTNER.HEEL_BACK_M,
    }
    const off = between(s.self, spot)
    if (off > PARTNER.LOST_M) this.events.push('lost')
    if (off < 1.1) return { face: s.playerFacing }
    const heading = clearWay(s.self, angleTo(s.self, spot), s.canStand)
    if (heading === null) return {}
    return { heading, face: heading, pace: Math.min(PARTNER.HEEL_MAX_SPEED, off * 1.5) }
  }

  /** Get its breath back while nothing is happening. */
  private rest(dt: number): void {
    if (this.quiet < PARTNER.REST_AFTER_S || this.doing === 'wornOut') return
    const { maxHp } = this.stats
    this.strength = Math.min(maxHp, this.strength + maxHp * PARTNER.REST_PER_S * dt)
  }

  private chase(): number {
    return PARTNER.CHASE_BASE + PARTNER.CHASE_PER_SPEED * this.stats.speed
  }
}

/** How well it would do in a fight, to offer the strongest first. */
export function fightingWorth(genome: Genome): number {
  const { maxHp, damage, hits, damageTaken, dodge } = deriveCombatStats(genome)
  return Math.sqrt((maxHp / (damageTaken * (1 - dodge))) * damage * hits)
}
