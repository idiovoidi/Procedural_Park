/**
 * How each weapon handles: what pressing, holding and letting go of the trigger does, and when it
 * is ready again. It knows nothing of the world; whoever holds the weapon acts on its events.
 */

import { WEAPONS, type WeaponId } from '@core/constants/weapon-config'

const { spear, bow, thumper, rifle } = WEAPONS

export type Act =
  /** The point is out: whatever is in reach is hit. */
  | { type: 'thrust' }
  | { type: 'throw' }
  /** An arrow leaves the string, 0..1 of a full draw. */
  | { type: 'loose'; draw: number }
  | { type: 'shot' }
  | { type: 'overheated' }
  | { type: 'empty' }

export interface Handling {
  press(): void
  release(): void
  /** Drop whatever was started: it is put away, or was knocked aside. */
  cancel(): void
  update(dt: number): void
  /** 0 ready .. 1 just used. */
  waitShare(): number
  /** 0..1: the bow drawn, the spear drawn back. */
  drawn(): number
  /** What is left, for the slot: arrows, or null where nothing runs out. */
  left(): number | null
}

/** A press this shortly before a weapon is ready still counts. */
const SOON_S = 0.25

abstract class Base implements Handling {
  protected held = false
  /** Pressed a moment early. */
  protected eager = false
  protected wait = 0
  protected whole = 1
  protected readonly acts: Act[] = []

  public takeActs(): Act[] {
    return this.acts.splice(0)
  }

  public press(): void {
    this.held = true
    if (this.wait > 0) this.eager = this.wait < SOON_S
    else this.start()
  }

  public release(): void {
    this.held = false
  }

  public cancel(): void {
    this.held = false
    this.eager = false
  }

  public update(dt: number): void {
    this.wait = Math.max(0, this.wait - dt)
    if (this.eager && this.wait <= 0) {
      this.eager = false
      this.start()
      if (!this.held) this.release()
    }
  }

  public waitShare(): number {
    return this.wait / this.whole
  }

  public drawn(): number {
    return 0
  }

  public left(): number | null {
    return null
  }

  protected busy(seconds: number): void {
    this.wait = this.whole = seconds
  }

  protected abstract start(): void
}

/** Tap to thrust. Hold on to draw back, let go to throw. */
export class SpearHandling extends Base {
  /** Seconds since the thrust began, or null. */
  private age: number | null = null
  private cocked = 0
  private away = 0

  protected start(): void {
    if (this.away > 0) {
      this.acts.push({ type: 'empty' })
      return
    }
    this.age = 0
    this.busy(spear.THRUST_S)
  }

  public override update(dt: number): void {
    super.update(dt)
    this.away = Math.max(0, this.away - dt)
    const { age } = this
    if (age !== null) {
      this.age = age + dt
      if (age < spear.LANDS_S && this.age >= spear.LANDS_S) this.acts.push({ type: 'thrust' })
      if (this.age >= spear.THRUST_S) this.age = null
    }
    const cocking =
      this.held && !this.isAway() && (this.age === null || this.age > spear.COCK_AFTER_S)
    this.cocked = cocking
      ? Math.min(1, this.cocked + dt / spear.COCK_S)
      : Math.max(0, this.cocked - dt * 5)
  }

  public override release(): void {
    if (this.held && this.cocked >= 1) {
      this.acts.push({ type: 'throw' })
      this.away = spear.RETURNS_S
      this.cocked = 0
      this.age = null
    }
    super.release()
  }

  public override cancel(): void {
    super.cancel()
    this.cocked = 0
  }

  /** How far into the thrust it is, 0..1, or null between thrusts. */
  public thrusting(): number | null {
    return this.age === null ? null : this.age / spear.THRUST_S
  }

  public isAway(): boolean {
    return this.away > 0
  }

  /** Fetched from where it landed. */
  public fetch(): void {
    this.away = 0
  }

  public override drawn(): number {
    return this.cocked
  }

  public override waitShare(): number {
    return this.away > 0 ? this.away / spear.RETURNS_S : super.waitShare()
  }

  public override left(): number | null {
    return this.away > 0 ? 0 : null
  }
}

/** Hold to draw, let go to shoot. */
export class BowHandling extends Base {
  private draw = 0
  private arrows: number = bow.ARROWS
  private making = 0

  protected start(): void {
    if (this.arrows <= 0) this.acts.push({ type: 'empty' })
  }

  public override update(dt: number): void {
    super.update(dt)
    const pulling = this.held && this.wait <= 0 && this.arrows > 0
    this.draw = pulling ? Math.min(1, this.draw + dt / bow.DRAW_S) : Math.max(0, this.draw - dt * 6)
    if (this.arrows >= bow.ARROWS) this.making = 0
    else {
      this.making += dt
      if (this.making >= bow.NEW_ARROW_S) this.give()
    }
  }

  public override release(): void {
    if (this.held && this.draw >= bow.MIN_DRAW && this.wait <= 0) {
      this.acts.push({ type: 'loose', draw: this.draw })
      this.arrows--
      this.draw = 0
      this.busy(bow.NOCK_S)
    }
    super.release()
  }

  public override cancel(): void {
    super.cancel()
    this.draw = 0
  }

  /** One picked up again. False if the quiver is full. */
  public give(): boolean {
    this.making = 0
    if (this.arrows >= bow.ARROWS) return false
    this.arrows++
    return true
  }

  public override drawn(): number {
    return this.draw
  }

  public override left(): number {
    return this.arrows
  }
}

export class ThumperHandling extends Base {
  protected start(): void {
    this.acts.push({ type: 'shot' })
    this.busy(thumper.RELOAD_S)
  }

  /** It wasn't fired after all (nothing to pay with). */
  public undo(): void {
    this.wait = 0
  }
}

/** Fires as long as it is held, until it is too hot. */
export class RifleHandling extends Base {
  private heat = 0
  private hot = false
  private cool = 0

  protected start(): void {
    if (this.hot) return
    this.acts.push({ type: 'shot' })
    this.busy(rifle.AGAIN_S)
    this.cool = rifle.COOL_AFTER_S
    this.heat = Math.min(1, this.heat + 1 / rifle.SHOTS_TO_HOT)
    if (this.heat >= 0.999) {
      this.hot = true
      this.acts.push({ type: 'overheated' })
    }
  }

  public override update(dt: number): void {
    super.update(dt)
    this.cool = Math.max(0, this.cool - dt)
    if (this.cool <= 0) this.heat = Math.max(0, this.heat - dt / rifle.COOL_S)
    if (this.heat <= 0) this.hot = false
    if (this.held && this.wait <= 0) this.start()
  }

  public getHeat(): number {
    return this.heat
  }

  public isTooHot(): boolean {
    return this.hot
  }

  public override waitShare(): number {
    return this.hot ? this.heat : 0
  }
}

export interface Handlings {
  spear: SpearHandling
  bow: BowHandling
  thumper: ThumperHandling
  rifle: RifleHandling
}

export const newHandlings = (): Handlings & Record<WeaponId, Base> => ({
  spear: new SpearHandling(),
  bow: new BowHandling(),
  thumper: new ThumperHandling(),
  rifle: new RifleHandling(),
})
