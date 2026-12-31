/**
 * A wild creature that has been bothered: how much strength it has left, and what it does about
 * it. Shy ones run, curious ones watch, playful ones hop aside, aggressive and territorial ones
 * wind up and charge. At no strength left it lies down for a while; nothing here ever dies.
 *
 * It only decides. Whoever owns the creature moves it as `Move` says. No randomness: the same
 * things happening to the same creature lead to the same reaction.
 */

import { ENCOUNTER } from '@core/constants/encounter-config'
import { type CombatStats, deriveCombatStats } from '@systems/arena'
import type { Genome } from '@systems/creatures/genome'
import type { CatchState } from './chance'

const { MOOD, STRENGTH } = ENCOUNTER

export type Mood =
  /** Busy with its own things. */
  | 'calm'
  /** Has noticed the player and is making up its mind. */
  | 'wary'
  | 'fleeing'
  /** About to charge: the moment to step aside. */
  | 'windup'
  | 'charging'
  /** Catching its breath after a charge that missed. */
  | 'winded'
  | 'wornOut'
  /** Shut in a crate. */
  | 'crated'

export interface Spot {
  x: number
  z: number
}

export interface Senses {
  /** Where it is, and which way it faces (radians, 0 along +z, as creatures turn). */
  self: Spot
  facing: number
  player: Spot
  running: boolean
  /** The player is holding a crate, or a fight is on. */
  threat: boolean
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
  | 'charged'
  | 'bumped'
  | 'dodged'
  | 'wornOut'
  | 'gotUp'
  | 'settled'

const angleTo = (from: Spot, to: Spot): number => Math.atan2(to.x - from.x, to.z - from.z)
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a))
const between = (a: Spot, b: Spot): number => Math.hypot(a.x - b.x, a.z - b.z)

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
    if (this.mood === 'crated' || this.mood === 'wornOut') return 0
    const lost = Math.min(this.strength, damage)
    this.strength -= lost
    this.sinceHurt = 0
    if (this.strength <= 0) this.enter('wornOut', STRENGTH.WORN_OUT_S)
    else if (this.mood === 'calm' || this.mood === 'wary') this.react(from, self)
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
    if (this.strength <= 0) this.strength = this.stats.maxHp * STRENGTH.GETS_UP_WITH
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
    const distance = between(s.self, s.player)
    const toPlayer = angleTo(s.self, s.player)
    let face = toPlayer
    let crouch = 0
    let tired = 0

    switch (this.mood) {
      case 'crated':
        return { heading: s.facing, pace: 0, face: s.facing, crouch: 0.3, tired: 0 }

      case 'calm':
        this.regain(dt)
        if (s.threat && this.notices(s, distance)) this.notice(s.player, s.self)
        return { heading: s.facing, pace: 0, face: s.facing, crouch: 0, tired: 0 }

      case 'wornOut':
        crouch = 1
        tired = 1
        face = s.facing
        if (this.timer <= 0) {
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
        const hit = distance < MOOD.BUMP_M + this.reach()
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
        // Away from the player, round whatever is in the way
        const away = angleTo(s.player, s.self)
        this.heading += wrap(away - this.heading) * Math.min(1, dt * 2)
        const clear = DETOURS.find((turn) =>
          s.canStand(
            s.self.x + Math.sin(this.heading + turn) * LOOK_AHEAD_M,
            s.self.z + Math.cos(this.heading + turn) * LOOK_AHEAD_M
          )
        )
        if (clear === undefined) this.pace = 0
        else this.heading += clear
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
    return { heading: this.heading, pace: this.pace, face, crouch, tired }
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
    else if (distance < MOOD.CHARGE_FROM_M && this.sinceCharge > MOOD.CHARGE_AGAIN_S) {
      this.enter('windup', MOOD.WINDUP_S)
      this.events.push('windup')
    }
  }

  /** Hit, boxed in or woken: the gentle run, the fierce turn on you. */
  private react(player: Spot, self: Spot): void {
    const { temperament } = this.genome
    const fierce = temperament === 'aggressive' || temperament === 'territorial'
    if (fierce && this.spooked <= 0 && between(player, self) < MOOD.CHARGE_FROM_M) {
      this.enter('windup', MOOD.WINDUP_S)
      this.events.push('windup')
    } else this.flee(player, self, MOOD.FLEE_S)
  }

  private flee(player: Spot, self: Spot, seconds: number): void {
    this.enter('fleeing', seconds)
    this.heading = angleTo(player, self)
    const spent = 0.6 + 0.4 * this.getStrength()
    this.pace = (MOOD.FLEE_BASE + MOOD.FLEE_PER_SPEED * this.stats.speed) * spent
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

  /** Bigger creatures hit from further off. */
  private reach(): number {
    return { tiny: 0, small: 0.15, medium: 0.4, large: 0.8, huge: 1.3 }[this.genome.size]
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
    if (mood === 'wornOut') this.events.push('wornOut')
  }
}
