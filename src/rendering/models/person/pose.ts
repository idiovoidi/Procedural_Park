/**
 * Keeps one person moving: blends from what they were doing to what they do now, and looks after
 * blinking, talking, nodding and where their eyes rest.
 */

import { smoothstep } from '../creature/vec'
import type { PersonModel } from './model'
import { MOVES, type MoveName, STEP_M } from './moves'
import { DESIGN_HEIGHT, HEAD } from './skeleton'
import { applyStance, easeStance, type FaceInput, newStance } from './stance'

const TAU = Math.PI * 2
/** How quickly eyes and head get to where they are going, per second. */
const LOOK_RATE = 5
/** Seconds for one movement to give way to the next. */
const CHANGE_S = 0.45

export class PersonPose {
  readonly person: PersonModel
  /** Height of the counter or table they work at, in metres. */
  table = 0.95
  private move: MoveName = 'stand'
  private readonly now = newStance()
  private readonly next = newStance()
  /** Where they were when the movement last changed, and how far they are from it, 0..1. */
  private readonly from = newStance()
  private changed = 1
  private time: number
  private stride = 0
  private blinkIn: number
  private talking = 0
  private nodding = 0
  private goalYaw = 0
  private goalPitch = 0
  private browGoal = 0
  private readonly face: FaceInput = { lookYaw: 0, lookPitch: 0, blink: 0, mouth: 0, brow: 0 }

  /** `offset` in seconds keeps people from moving in step. */
  constructor(person: PersonModel, offset = 0) {
    this.person = person
    this.time = offset
    this.blinkIn = 1 + (offset % 3)
  }

  getMove(): MoveName {
    return this.move
  }

  setMove(move: MoveName): void {
    if (move === this.move) return
    this.move = move
    easeStance(this.from, this.now, 1)
    this.changed = 0
  }

  /** Look at a point in the person's own space (metres, +z ahead of them), or ahead with null. */
  lookAt(point: { x: number; y: number; z: number } | null): void {
    if (!point) {
      this.goalYaw = 0
      this.goalPitch = -0.04
      return
    }
    const eyes = HEAD[1] * this.person.size
    this.goalYaw = Math.atan2(point.x, point.z)
    this.goalPitch = Math.atan2(point.y - eyes, Math.max(0.3, Math.hypot(point.x, point.z)))
  }

  /** Talk for this many seconds. */
  talk(seconds: number): void {
    this.talking = seconds
  }

  nod(): void {
    this.nodding = 1
  }

  /** Eyebrows: 0 easy, 1 raised. */
  setBrow(raise: number): void {
    this.browGoal = raise
  }

  /** Move on by `dt` seconds, having walked `metres` meanwhile. */
  update(dt: number, metres = 0): void {
    this.time += dt
    this.stride = (this.stride + (metres / (STEP_M * this.person.size)) * TAU) % TAU
    const { next, now, face } = this
    const size = this.person.look.height / DESIGN_HEIGHT
    MOVES[this.move](next, {
      time: this.time,
      stride: this.stride,
      measures: this.person.measures,
      table: this.table / size,
    })
    this.changed = Math.min(1, this.changed + dt / CHANGE_S)
    easeStance(now, this.from, 1)
    easeStance(now, next, smoothstep(0, 1, this.changed))

    const look = 1 - Math.exp(-LOOK_RATE * dt)
    face.lookYaw += (this.goalYaw - face.lookYaw) * look
    face.lookPitch += (this.goalPitch - face.lookPitch) * look
    face.brow += (this.browGoal + 0.35 * Math.min(1, this.talking) - face.brow) * look

    this.blinkIn -= dt
    if (this.blinkIn < -0.17) this.blinkIn = 2.2 + 2.6 * (0.5 + 0.5 * Math.sin(this.time * 7.3))
    face.blink = this.blinkIn < 0 ? Math.sin((Math.PI * -this.blinkIn) / 0.17) : 0

    this.talking = Math.max(0, this.talking - dt)
    const t = this.time
    const word = Math.max(0, Math.sin(t * 13) * 0.6 + Math.sin(t * 21 + 1) * 0.4) + 0.1
    const mouth = this.talking > 0 ? word * Math.min(1, this.talking * 4) : 0
    face.mouth += (mouth - face.mouth) * (1 - Math.exp(-26 * dt))

    const nod = this.nodding
    this.nodding = Math.max(0, nod - dt * 1.5)
    const tilt = now.head[0]
    now.head[0] += 0.2 * Math.sin((1 - nod) * TAU) * nod
    applyStance(this.person, now, face)
    now.head[0] = tilt
  }
}
