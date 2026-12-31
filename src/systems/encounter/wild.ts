/**
 * A wild creature that has been bothered: how much strength it has left, and what it does about
 * it. Shy ones run, curious ones watch, playful ones hop aside, aggressive and territorial ones
 * wind up and charge. At no strength left it lies down for a while: nets, darts and other
 * creatures only wear it out. A weapon can go on from there, and then it dies.
 *
 * It only decides. Whoever owns the creature moves it as `Move` says. No randomness: the same
 * things happening to the same creature lead to the same reaction.
 */

import { ENCOUNTER } from '@core/constants/encounter-config'
import { WEAPONS } from '@core/constants/weapon-config'
import { type CombatStats, deriveCombatStats } from '@systems/arena'
import type { Genome } from '@systems/creatures/genome'
import type { CatchState } from './chance'

const { MOOD, STRENGTH, FIGHT, KIT } = ENCOUNTER
const { DEATH } = WEAPONS

export type Mood =
  /** Busy with its own things. */
  | 'calm'
  /** Has noticed the player and is making up its mind. */
  | 'wary'
  | 'fleeing'
  /** About to charge: the moment to step aside. */
  | 'windup'
  | 'charging'
  /** Trading blows with the player's own creature. */
  | 'fighting'
  /** Held down by a net. */
  | 'netted'
  /** Catching its breath after a charge that missed. */
  | 'winded'
  | 'wornOut'
  /** Shut in a crate. */
  | 'crated'
  /** Hit once too often. */
  | 'dead'

export interface Spot {
  x: number
  z: number
}

/** A creature to reckon with: where it is, and how far it reaches. */
export interface Foe extends Spot {
  reach: number
}

export interface Senses {
  /** Where it is, and which way it faces (radians, 0 along +z, as creatures turn). */
  self: Spot
  facing: number
  player: Spot
  running: boolean
  /** The player is holding a crate, or a fight is on. */
  threat: boolean
  /** The player's creature, if it is coming for this one. */
  foe: Foe | null
  /** How far its own body reaches, if known better than by its size. */
  reach?: number
  /** Whether it could stand there (not water, a fence or a wall). */
  canStand: (x: number, z: number) => boolean
}

/** What it wants to do this moment. */
export interface Move {
  /** Direction and pace. A pace of 0 stands still. */
  heading: number
  pace: number
  /** Which way to turn; walking creatures face where they go. */
  face: number
  /** 0 upright, 1 lying low. */
  crouch: number
  /** 0 fresh, 1 worn out: head down, eyes half shut. */
  tired: number
}

export type WildEvent =
  | 'noticed'
  | 'fled'
  | 'windup'
  /** Its blow lands on the foe, if that is still in reach. */
  | 'struck'
  | 'freed'
  | 'charged'
  | 'bumped'
  | 'dodged'
  | 'wornOut'
  | 'died'
  | 'gotUp'
  | 'settled'

export const angleTo = (from: Spot, to: Spot): number => Math.atan2(to.x - from.x, to.z - from.z)
export const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a))
export const between = (a: Spot, b: Spot): number => Math.hypot(a.x - b.x, a.z - b.z)

/** How much further bigger creatures reach, from their middle. */
export const REACH_M = { tiny: 0.25, small: 0.4, medium: 0.7, large: 1.1, huge: 1.6 } as const

/** Seconds between two strikes of a creature. */
export function strikeEvery(stats: CombatStats): number {
  const s = FIGHT.STRIKE_BASE_S - FIGHT.STRIKE_PER_SPEED_S * stats.speed
  return Math.min(FIGHT.STRIKE_MAX_S, Math.max(FIGHT.STRIKE_MIN_S, s))
}

/** The heading nearest to `heading` that is clear to walk, or null if boxed in. */
export function clearWay(self: Spot, heading: number, canStand: Senses['canStand']): number | null {
  const turn = DETOURS.find((t) =>
    canStand(
      self.x + Math.sin(heading + t) * LOOK_AHEAD_M,
      self.z + Math.cos(heading + t) * LOOK_AHEAD_M
    )
  )
  return turn === undefined ? null : heading + turn
}

/** Ways round something in the path, nearest to straight on first. */
const DETOURS = [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9, Math.PI]
/** How far ahead it looks for them, in metres. */
const LOOK_AHEAD_M = 2.2

export class WildOne {
  public readonly genome: Genome
  public readonly stats: CombatStats
  private strength: number
  private mood: Mood = 'calm'
  private timer = 0
  private sinceHurt = Number.POSITIVE_INFINITY
  private sinceCharge = Number.POSITIVE_INFINITY
  private quiet = 0
  private heading = 0
  private pace = 0
  private breakouts = 0
  private spooked = 0
  private drowsy = 0
  /** While it lies worn out: for how long already, and what is left before a weapon kills it. */
  private lying = 0
  private life = 1
  private strikeIn = 0
  private lunge = 0
  private foe: Foe | null = null
  private thrown = 0
  private events: WildEvent[] = []

  constructor(genome: Genome) {
    this.genome = genome
    this.stats = deriveCombatStats(genome)
    this.strength = this.stats.maxHp
  }

  public getMood(): Mood {
    return this.mood
  }

  /** Share of its strength left, 0..1. */
  public getStrength(): number {
    return this.strength / this.stats.maxHp
  }

  public isSpooked(): boolean {
    return this.spooked > 0
  }

  public isDrowsy(): boolean {
    return this.drowsy > 0
  }

  /** Held or out of breath: every hit counts for more. */
  public isOpen(): boolean {
    return this.mood === 'winded' || this.mood === 'netted'
  }

  /** Nothing left to remember: as good as a creature that was never bothered. */
  public isSettled(): boolean {
    return this.mood === 'calm' && this.strength >= this.stats.maxHp && this.spooked <= 0
  }

  /** The state that decides a crate's chance, with the trust it has (0..1 of what it takes). */
  public catchState(trust: number): CatchState {
    return {
      strength: this.getStrength(),
      trust,
      unseen: this.mood === 'calm',
      winded: this.mood === 'winded',
      netted: this.mood === 'netted',
      wornOut: this.mood === 'wornOut',
      breakouts: this.breakouts,
      spooked: this.spooked > 0,
    }
  }

  /** What happened since the last call. */
  public takeEvents(): WildEvent[] {
    const events = this.events
    this.events = []
    return events
  }

  // ---- What happens to it ----------------------------------------------------------------------

  /** Take `damage` from its strength. Returns what it really lost. */
  public hurt(damage: number, from: Spot, self: Spot): number {
    if (!Number.isFinite(damage) || damage <= 0) return 0
    if (!this.canBeHurt()) return 0
    const lost = Math.min(this.strength, damage)
    this.strength -= lost
    this.sinceHurt = 0
    if (this.strength <= 0) this.enter('wornOut', STRENGTH.WORN_OUT_S)
    else if (this.mood === 'calm' || this.mood === 'wary') this.react(from, self)
    return lost
  }

  private canBeHurt(): boolean {
    return this.mood !== 'crated' && this.mood !== 'wornOut' && this.mood !== 'dead'
  }

  /**
   * A weapon hits it. Like `hurt` while it stands; once it lies worn out (and a moment has passed,
   * so a shot already on its way doesn't count) it goes on to its life, and can die.
   */
  public strike(damage: number, from: Spot, self: Spot): number {
    if (this.mood !== 'wornOut') return this.hurt(damage, from, self)
    if (!this.isMortal() || !Number.isFinite(damage) || damage <= 0) return 0
    const { maxHp } = this.stats
    const before = this.life
    this.life = Math.max(0, before - damage / (maxHp * DEATH.LIFE))
    // Being hit keeps it down
    this.timer = Math.max(this.timer, STRENGTH.WORN_OUT_S / 2)
    if (this.life <= 0) {
      this.mood = 'dead'
      this.events.push('died')
    }
    return (before - this.life) * maxHp * DEATH.LIFE
  }

  /** The next hit of a weapon goes to its life. */
  public isMortal(): boolean {
    return this.mood === 'wornOut' && this.lying >= DEATH.MERCY_S
  }

  /** What is left of it once it is worn out, 0..1. */
  public getLife(): number {
    return this.life
  }

  /** Something knocked the wind out of it: it stands there, open to anything, for a while. */
  public stagger(seconds: number): void {
    if (this.canBeHurt() && this.mood !== 'netted') this.enter('winded', seconds)
  }

  /** A bang nearby. The fierce come for whoever made it, everyone else runs. */
  public alarm(from: Spot, self: Spot): void {
    if (this.mood === 'calm' || this.mood === 'wary') this.react(from, self)
  }

  /** A net lands on it. False if there is nothing to hold. */
  public net(): boolean {
    if (!this.canBeHurt()) return false
    const { size, temperament } = this.genome
    // The more worn it is, the longer it takes to struggle free
    const weak = 1.4 - 0.4 * this.getStrength()
    this.enter('netted', KIT.NET_S * KIT.NET_SIZE[size] * KIT.NET_TEMPERAMENT[temperament] * weak)
    return true
  }

  /** A sleep dart: saps some strength and slows it for a while. Returns what it lost. */
  public dart(from: Spot, self: Spot): number {
    const lost = this.hurt(this.stats.maxHp * KIT.DART_SAPS[this.genome.size], from, self)
    if (lost > 0) this.drowsy = KIT.DROWSY_S
    return lost
  }

  /** A crate has shut around it. Returns which crate this is for it, counted from 1. */
  public shutIn(): number {
    this.mood = 'crated'
    this.pace = 0
    return ++this.thrown
  }

  /** The crate burst. It is more worked up each time, and after a few it is spooked. */
  public breakOut(player: Spot, self: Spot): void {
    this.breakouts++
    this.quiet = 0
    if (this.breakouts >= MOOD.BREAKOUTS) {
      this.spooked = MOOD.SPOOKED_S
      this.breakouts = 0
      this.flee(player, self, MOOD.FLEE_S * 1.6)
      return
    }
    if (this.strength <= 0) {
      this.life = 1
      this.strength = this.stats.maxHp * STRENGTH.GETS_UP_WITH
    }
    this.react(player, self)
  }

  /** Something startled it: a crate that landed close by. */
  public startle(player: Spot, self: Spot): void {
    if (this.mood === 'calm') this.notice(player, self)
    else if (this.mood === 'wary') this.timer = Math.min(this.timer, 0.3)
  }

  // ---- What it does ----------------------------------------------------------------------------

  public step(dt: number, s: Senses): Move {
    this.timer -= dt
    this.sinceHurt += dt
    this.sinceCharge += dt
    this.spooked = Math.max(0, this.spooked - dt)
    this.drowsy = Math.max(0, this.drowsy - dt)
    this.strikeIn -= dt * (this.drowsy > 0 ? KIT.DROWSY_STRIKES : 1)
    this.foe = s.foe
    const distance = between(s.self, s.player)
    const toPlayer = angleTo(s.self, s.player)
    let face = toPlayer
    let crouch = 0
    let tired = 0

    switch (this.mood) {
      case 'crated':
        return { heading: s.facing, pace: 0, face: s.facing, crouch: 0.3, tired: 0 }

      case 'dead':
        return { heading: s.facing, pace: 0, face: s.facing, crouch: 1, tired: 1 }

      case 'calm':
        this.regain(dt)
        if (s.foe && between(s.self, s.foe) < FIGHT.NOTICE_M) this.react(s.foe, s.self)
        else if (s.threat && this.notices(s, distance)) this.notice(s.player, s.self)
        return { heading: s.facing, pace: 0, face: s.facing, crouch: 0, tired: 0 }

      case 'wornOut':
        crouch = 1
        tired = 1
        face = s.facing
        this.lying += dt
        if (this.timer <= 0) {
          this.life = 1
          this.strength = this.stats.maxHp * STRENGTH.GETS_UP_WITH
          this.sinceHurt = 0
          this.events.push('gotUp')
          this.react(s.player, s.self)
        }
        break

      case 'winded':
        this.pace = 0
        crouch = 0.35
        tired = 0.6
        if (this.timer <= 0) this.enter('wary', this.patience())
        break

      case 'netted':
        crouch = 0.7
        tired = 0.3
        face = s.facing
        if (this.timer > 0) break
        this.events.push('freed')
        this.react(s.player, s.self)
        break

      case 'fighting': {
        const { foe } = s
        if (!foe) {
          this.enter('wary', this.patience())
          break
        }
        face = angleTo(s.self, foe)
        this.heading = face
        crouch = 0.15
        const gap = between(s.self, foe) - foe.reach - (s.reach ?? REACH_M[this.genome.size])
        this.lunge = Math.max(0, this.lunge - dt)
        this.pace =
          this.lunge > 0 ? FIGHT.LUNGE_SPEED : gap > FIGHT.REACH_M ? this.topPace() * 0.7 : 0
        if (this.pace > 0) this.heading = clearWay(s.self, face, s.canStand) ?? face
        if (this.strikeIn <= 0 && gap <= FIGHT.REACH_M + 0.2) {
          this.strikeIn = strikeEvery(this.stats) * FIGHT.TEMPERAMENT[this.genome.temperament]
          this.lunge = FIGHT.LUNGE_S
          this.events.push('struck')
        } else if (
          this.isFierce() &&
          distance < MOOD.CHARGE_FROM_M &&
          this.sinceCharge > FIGHT.CHARGE_PLAYER_EVERY_S
        )
          this.windUp()
        break
      }

      case 'windup':
        this.pace = 0
        crouch = 0.55
        // It keeps lining up until just before it goes
        this.heading = toPlayer
        if (this.timer <= 0) {
          this.enter('charging', MOOD.CHARGE_MAX_S)
          this.pace = MOOD.CHARGE_SPEED
          this.events.push('charged')
        }
        break

      case 'charging': {
        const off = wrap(toPlayer - this.heading)
        const steer = MOOD.CHARGE_STEER * dt
        this.heading += Math.max(-steer, Math.min(steer, off))
        face = this.heading
        const hit = distance < MOOD.BUMP_M + this.bumpReach()
        const past = Math.abs(off) > Math.PI / 2
        const blocked = !s.canStand(
          s.self.x + Math.sin(this.heading) * LOOK_AHEAD_M,
          s.self.z + Math.cos(this.heading) * LOOK_AHEAD_M
        )
        if (hit || past || blocked || this.timer <= 0) {
          this.sinceCharge = 0
          this.events.push(hit ? 'bumped' : 'dodged')
          if (hit) this.enter('wary', MOOD.CHARGE_AGAIN_S)
          else this.enter('winded', MOOD.WINDED_S)
        }
        break
      }

      case 'fleeing': {
        // Away from whoever is closest, round whatever is in the way
        const { foe } = s
        const from = foe && between(foe, s.self) < distance ? foe : s.player
        const away = angleTo(from, s.self)
        this.heading += wrap(away - this.heading) * Math.min(1, dt * 2)
        const clear = clearWay(s.self, this.heading, s.canStand)
        if (clear === null) this.pace = 0
        else this.heading = clear
        face = this.heading
        tired = 0.5 * (1 - this.getStrength())
        if (this.timer <= 0 || distance > MOOD.SAFE_M) this.enter('wary', this.patience())
        break
      }

      case 'wary': {
        this.regain(dt)
        this.pace = 0
        tired = 0.6 * (1 - this.getStrength())
        crouch = 0.12
        if (s.foe && between(s.self, s.foe) < FIGHT.NOTICE_M) {
          this.react(s.foe, s.self)
          break
        }
        const bothered = s.threat && distance < this.noticeRange() * 1.4
        this.quiet = bothered ? 0 : this.quiet + dt
        if (this.quiet >= MOOD.CALM_AFTER_S) {
          this.mood = 'calm'
          this.breakouts = 0
          this.events.push('settled')
        } else if (bothered && this.timer <= 0) this.act(s, distance)
        break
      }
    }
    const pace = this.pace * (this.drowsy > 0 ? KIT.DROWSY_PACE : 1)
    if (this.drowsy > 0) tired = Math.max(tired, 0.5)
    return { heading: this.heading, pace, face, crouch, tired }
  }

  /** Patience has run out. */
  private act(s: Senses, distance: number): void {
    const { temperament } = this.genome
    if (this.spooked > 0 || temperament === 'shy') this.flee(s.player, s.self, MOOD.FLEE_S)
    else if (temperament === 'playful') {
      // A hop to one side, turning about with every hop
      const side = Math.floor(this.sinceHurt + this.thrown + this.heading * 3) % 2 === 0 ? 1 : -1
      this.flee(s.player, s.self, MOOD.SKIP_S)
      this.heading += side * 1.1
    } else if (temperament === 'curious') this.timer = this.patience()
    else if (distance < MOOD.CHARGE_FROM_M && this.sinceCharge > MOOD.CHARGE_AGAIN_S) this.windUp()
  }

  private isFierce(): boolean {
    const { temperament } = this.genome
    return temperament === 'aggressive' || temperament === 'territorial'
  }

  private windUp(): void {
    this.enter('windup', MOOD.WINDUP_S)
    this.events.push('windup')
  }

  /** As fast as it can go. */
  private topPace(): number {
    return MOOD.FLEE_BASE + MOOD.FLEE_PER_SPEED * this.stats.speed
  }

  /** Hit, boxed in or woken: against a foe all but the shy fight; else the gentle run, the fierce turn on you. */
  private react(player: Spot, self: Spot): void {
    const calm = this.spooked <= 0 && this.genome.temperament !== 'shy'
    if (calm && this.foe) {
      this.enter('fighting', 0)
      this.strikeIn = Math.max(this.strikeIn, 0.6)
    } else if (calm && this.isFierce() && between(player, self) < MOOD.CHARGE_FROM_M) this.windUp()
    else this.flee(player, self, MOOD.FLEE_S)
  }

  private flee(player: Spot, self: Spot, seconds: number): void {
    this.enter('fleeing', seconds)
    this.heading = angleTo(player, self)
    const spent = 0.6 + 0.4 * this.getStrength()
    this.pace = this.topPace() * spent
    this.events.push('fled')
  }

  private notice(player: Spot, self: Spot): void {
    this.enter('wary', this.patience())
    this.heading = angleTo(self, player)
    this.quiet = 0
    this.events.push('noticed')
  }

  private notices(s: Senses, distance: number): boolean {
    const range = this.noticeRange()
    const inSight = Math.abs(wrap(angleTo(s.self, s.player) - s.facing)) < MOOD.SIGHT_RAD
    return distance < range * (inSight || s.running ? 1 : MOOD.BEHIND)
  }

  private noticeRange(): number {
    return MOOD.NOTICE_M[this.genome.temperament] * (this.spooked > 0 ? 1.5 : 1)
  }

  private patience(): number {
    return this.spooked > 0 ? 0.4 : MOOD.PATIENCE_S[this.genome.temperament]
  }

  /** Bigger creatures bump you from further off. */
  private bumpReach(): number {
    return REACH_M[this.genome.size] - REACH_M.tiny
  }

  private regain(dt: number): void {
    if (this.sinceHurt < STRENGTH.REST_S) return
    const { maxHp } = this.stats
    this.strength = Math.min(maxHp, this.strength + maxHp * STRENGTH.REGAIN_PER_S * dt)
  }

  private enter(mood: Mood, seconds: number): void {
    this.mood = mood
    this.timer = seconds
    if (mood !== 'fleeing' && mood !== 'charging') this.pace = 0
    if (mood === 'wornOut') {
      this.lying = 0
      this.events.push('wornOut')
    }
  }
}
