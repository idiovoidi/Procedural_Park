import { GAME_CONFIG } from '@core/constants'
import * as THREE from 'three'
import { forwardDistance, type StationDef, type TrackPath } from './track-path'

const { CRUISE, PULL_AWAY, BRAKE, HARD_BRAKE, BEND_GRIP, DWELL_SECONDS, KEEP_CLEAR } =
  GAME_CONFIG.TRAIN

/** Height of the rail heads above the line the track follows. */
export const RAIL_TOP = 0.3

/** One vehicle of the train: `at` metres ahead of the train's middle. */
export interface Vehicle {
  kind: 'engine' | 'coach' | 'wagon'
  at: number
  /** Distance between its axles; both keep to the rails, so it leans into every bend. */
  wheelbase: number
  wheelRadius: number
}

/** The train, front to back. It is as long as a platform, so it fits every halt. */
export const VEHICLES: readonly Vehicle[] = [
  { kind: 'engine', at: 5, wheelbase: 1.5, wheelRadius: 0.42 },
  { kind: 'coach', at: 1.2, wheelbase: 1.7, wheelRadius: 0.3 },
  { kind: 'coach', at: -2.3, wheelbase: 1.7, wheelRadius: 0.3 },
  { kind: 'wagon', at: -5.6, wheelbase: 1.6, wheelRadius: 0.3 },
]
/** From the train's middle to either end. */
export const TRAIN_HALF_LENGTH = 7

/** The rider's eyes, on the engine's footplate: x right, y above the rails, z back. */
const SEAT = { vehicle: VEHICLES[0] as Vehicle, x: 0.34, y: 2.24, z: 1.1 }

/** Metres between the points the line is measured at. */
const STEP = 0.5
const UP = new THREE.Vector3(0, 1, 0)
const _front = new THREE.Vector3()
const _rear = new THREE.Vector3()
const _right = new THREE.Vector3()
const _up = new THREE.Vector3()

const wrap = (v: number, length: number) => ((v % length) + length) % length

/**
 * Train
 * The park train as numbers: where it is on the line, how fast it goes and where it stands. It
 * runs by itself, slowing for bends, halting at every station and braking for whoever is in the
 * way. What it looks like is in `structures/train.ts`; who is in the way, in `TrainManager`.
 */
export class Train {
  /** Metres from the start of the line to the middle of the train. */
  private s = 0
  private speed = 0
  private pace = 1
  private dwell = 0
  /** The halt it stands at or has just left, which is not stopped at again. */
  private halt = -1
  private path!: TrackPath
  private length = 1
  /** Fastest the train may go with its middle at each point of the line. */
  private limits: number[] = []
  private points: THREE.Vector3[] = []
  /** The friend's train this one copies on a visit: its place and how fast that moves. */
  private lead: { s: number; speed: number } | null = null
  /** Metres run since the park opened, which is what turns the wheels. */
  public travelled = 0
  public onArrive: ((station: StationDef) => void) | null = null

  constructor(path: TrackPath) {
    this.setPath(path)
  }

  /** Put the train on another line, at the start or `at` a share of the way round. */
  public setPath(path: TrackPath, at = 0): void {
    if (path === this.path) return
    this.path = path
    const curve = path.trackCurve
    this.length = curve.getLength()
    const count = Math.round(this.length / STEP)
    this.points = Array.from({ length: count }, (_, i) => curve.getPointAt(i / count))
    this.limits = this.measureLimits()
    this.lead = null
    this.putAt(at)
  }

  /** Back to the start of the line. A friend's train is theirs to move. */
  public restart(): void {
    if (!this.lead) this.putAt(0)
  }

  private putAt(at: number): void {
    this.s = wrap(at, 1) * this.length
    this.speed = 0
    this.dwell = 0
    this.halt = -1
  }

  /** How fast it runs: 1 is normal. */
  public setPace(pace: number): void {
    this.pace = pace
  }

  /** Where the middle of the train is on the loop, 0 to 1. */
  public getProgress(): number {
    return this.s / this.length
  }

  /** Metres a second it is really doing. */
  public getSpeed(): number {
    return this.speed * (this.lead ? 1 : this.pace)
  }

  /** The station it is standing at, or null. */
  public getStation(): StationDef | null {
    return this.dwell > 0 ? (this.path.stations[this.halt] ?? null) : null
  }

  /**
   * Copy a friend's train, `at` this share of its loop now and `sinceLast` seconds after the last
   * word of it. Below 0, or not a number: they can't say, so run by itself again.
   */
  public follow(at: number, sinceLast: number): void {
    if (!(at >= 0 && at <= 1)) {
      this.lead = null
      return
    }
    const s = wrap(at, 1) * this.length
    if (!this.lead) {
      this.putAt(at)
      this.lead = { s, speed: 0 }
      return
    }
    const moved = this.ahead(this.lead.s, s)
    if (sinceLast > 0) {
      const speed = Math.max(0, Math.min(CRUISE * 4, this.lead.speed + moved / sinceLast))
      this.lead.speed += (speed - this.lead.speed) * 0.3
    }
    this.lead.s = s
  }

  /**
   * Run for `dt` seconds. `clear` is how many metres of line are free in front of the engine;
   * at 0 or less someone is in or right before the train, and it won't move off.
   */
  public update(dt: number, clear = Number.POSITIVE_INFINITY): void {
    if (dt <= 0) return
    if (this.lead) {
      this.copyLead(dt)
      return
    }
    if (this.dwell > 0) {
      this.dwell = Math.max(0, this.dwell - dt)
      return
    }
    const h = dt * this.pace
    const { stations } = this.path
    const left = stations[this.halt]
    if (left && this.ahead(left.t * this.length, this.s) > 3) this.halt = -1

    let next = -1
    let toHalt = Number.POSITIVE_INFINITY
    stations.forEach(({ t }, i) => {
      if (i === this.halt) return
      const d = forwardDistance(this.s / this.length, t) * this.length
      if (d < toHalt) {
        toHalt = d
        next = i
      }
    })

    const limit = this.limitHere()
    const room = Math.max(0, clear - KEEP_CLEAR)
    const allowed = Math.min(limit, Math.sqrt(2 * BRAKE * toHalt), Math.sqrt(2 * HARD_BRAKE * room))
    this.speed = Math.min(allowed, this.speed + PULL_AWAY * h)
    const step = Math.min(this.speed * h, room)
    if (toHalt < 0.03 || step >= toHalt) {
      this.advance(toHalt)
      this.speed = 0
      this.halt = next
      this.dwell = DWELL_SECONDS
      this.onArrive?.(stations[next] as StationDef)
      return
    }
    this.advance(step)
  }

  /** Where a vehicle stands: both its axles are on the rails. Local -Z is forward, y from the rail head. */
  public place(vehicle: Vehicle, out: THREE.Matrix4): THREE.Matrix4 {
    const half = vehicle.wheelbase / 2
    this.pointAt(vehicle.at + half, _front)
    this.pointAt(vehicle.at - half, _rear)
    const back = _rear.clone().sub(_front).normalize()
    _right.crossVectors(UP, back).normalize()
    _up.crossVectors(back, _right)
    out.makeBasis(_right, _up, back)
    return out.setPosition(_front.add(_rear).multiplyScalar(0.5).addScaledVector(_up, RAIL_TOP))
  }

  /** The rider's eyes, and the way their seat faces. */
  public seat(out: THREE.Matrix4): THREE.Matrix4 {
    this.place(SEAT.vehicle, out)
    _front.set(SEAT.x, SEAT.y, SEAT.z).applyMatrix4(out)
    return out.setPosition(_front)
  }

  /** Whether a spot is within `metres` of the train's middle: a quick look before `locate`. */
  public isNear({ x, z }: { x: number; z: number }, metres: number): boolean {
    const p = this.points[Math.floor(this.s / STEP) % this.points.length] as THREE.Vector3
    return (p.x - x) ** 2 + (p.z - z) ** 2 < metres * metres
  }

  /**
   * Where a spot on the ground is seen from the train: `along` metres ahead of its middle
   * (negative behind), `side` metres to the right of the rails, and the rails' height there.
   */
  public locate(
    x: number,
    z: number
  ): { along: number; side: number; y: number; right: THREE.Vector3 } {
    let best = 0
    let nearest = Number.POSITIVE_INFINITY
    this.points.forEach((p, i) => {
      const d = (p.x - x) ** 2 + (p.z - z) ** 2
      if (d < nearest) {
        nearest = d
        best = i
      }
    })
    const n = this.points.length
    const p = this.points[best] as THREE.Vector3
    const q = this.points[(best + 1) % n] as THREE.Vector3
    const right = new THREE.Vector3().subVectors(q, p).cross(UP).normalize()
    const side = (x - p.x) * right.x + (z - p.z) * right.z
    return { along: this.ahead(this.s, (best / n) * this.length), side, y: p.y, right }
  }

  private copyLead(dt: number): void {
    const lead = this.lead
    if (!lead) return
    lead.s = wrap(lead.s + lead.speed * dt, this.length)
    const gap = this.ahead(this.s, lead.s)
    const moved = lead.speed * dt
    this.speed = lead.speed
    // Too far apart to catch up without a silly dash: the friend put their train back to the start
    if (Math.abs(gap) > 20) this.s = lead.s
    else this.advance(Math.max(0, moved + (gap - moved) * Math.min(1, 2 * dt)))
  }

  private limitHere(): number {
    const n = this.limits.length
    const i = (this.s / this.length) * n
    const from = this.limits[Math.floor(i) % n] as number
    const to = this.limits[(Math.floor(i) + 1) % n] as number
    return from + (to - from) * (i % 1)
  }

  private advance(metres: number): void {
    this.s = wrap(this.s + metres, this.length)
    this.travelled += metres
  }

  /** Metres from one place on the loop to another, the short way round: negative is behind. */
  private ahead(from: number, to: number): number {
    const d = wrap(to - from, this.length)
    return d > this.length / 2 ? d - this.length : d
  }

  private pointAt(ahead: number, out: THREE.Vector3): void {
    this.path.trackCurve.getPointAt(wrap(this.s + ahead, this.length) / this.length, out)
  }

  /** Slow enough for the sharpest bend under the train, and braking for the next one in good time. */
  private measureLimits(): number[] {
    const n = this.points.length
    const at = (i: number) => this.points[wrap(i, n)] as THREE.Vector3
    const reach = Math.round(1.5 / STEP)
    const heading = (i: number) => {
      const [a, b] = [at(i - reach), at(i + reach)]
      return Math.atan2(b.x - a.x, b.z - a.z)
    }
    const bend = this.points.map((_, i) => {
      const turn = heading(i + reach) - heading(i - reach)
      return Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) / (2 * reach * STEP)
    })
    const under = Math.round(TRAIN_HALF_LENGTH / STEP)
    const limits = bend.map((_, i) => {
      let sharpest = 1e-6
      for (let k = -under; k <= under; k++) sharpest = Math.max(sharpest, bend[wrap(i + k, n)] ?? 0)
      return Math.min(CRUISE, Math.sqrt(BEND_GRIP / sharpest))
    })
    for (let i = 2 * n - 1; i >= 0; i--) {
      const next = limits[(i + 1) % n] as number
      limits[i % n] = Math.min(limits[i % n] as number, Math.sqrt(next * next + 2 * BRAKE * STEP))
    }
    return limits
  }
}
