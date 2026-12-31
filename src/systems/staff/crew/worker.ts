/**
 * An employee on their round, as something to watch
 * Walks from pen to pen and does each job's small tasks there: fill the trough, empty the bin,
 * brush a creature. It is only for show: `StaffSystem` does the real work on the economy clock,
 * whether or not anyone is watching. Pure (no Three.js), so it is tested on its own.
 */

import { GAME_CONFIG } from '@core/constants'
import {
  type Cell,
  cellToWorld,
  type Pen,
  type PenGrid,
  type PropKind,
  worldToCell,
} from '@systems/park'
import type { Employee } from '../StaffSystem'
import { findRoute, type Point, type Waypoint } from './route'

const W = GAME_CONFIG.ECONOMY.STAFF.WALK
const CELL = GAME_CONFIG.PARK.CELL_SIZE_M

/** What the body is doing. */
export type Act =
  | 'walk'
  | 'climb'
  /** Emptying a pail into the trough. */
  | 'pour'
  /** Bending to the bin and lifting goods out. */
  | 'gather'
  /** Stroking a creature. */
  | 'pat'
  /** Long strokes with a brush. */
  | 'brush'
  /** Crouched, listening to a creature's chest. */
  | 'listen'
  /** Standing easy, with nothing to do. */
  | 'rest'
  /** Arms out: they would, but something is missing. */
  | 'shrug'

/** A creature living in a pen, as far as a worker cares. */
export interface Neighbour {
  id: string
  x: number
  z: number
  /** Which way it faces, in radians. */
  yaw: number
  /** How far from its middle to stand, in metres, when beside it. */
  reach: number
}

export interface WorkPlace {
  grid: PenGrid
  creaturesIn(penId: string): Neighbour[]
  /** Whether someone else is standing, or about to stand, right there. */
  taken?(worker: Worker, at: Point): boolean
  /** Ask a creature to stand still for a while. */
  hold?(creatureId: string, seconds: number): void
}

interface Task {
  act: Act
  seconds: number
  penId: string
  /** A thing on a cell of the pen... */
  prop?: Cell
  /** ...or one of its creatures. */
  creature?: string
}

export class Worker {
  public x: number
  public z: number
  /** Height above the ground while climbing. */
  public lift = 0
  public yaw = 0
  public act: Act = 'rest'
  /** Seconds into the current act. */
  public actTime = 0

  private readonly place: WorkPlace
  private readonly rest: Point
  private readonly rand: () => number
  private employee: Readonly<Employee>
  private route: Waypoint[] = []
  private tasks: Task[] = []
  private task: Task | null = null
  private penIndex = 0
  private left = 0

  constructor(
    employee: Readonly<Employee>,
    place: WorkPlace,
    rest: Point,
    rand: () => number = Math.random
  ) {
    this.employee = employee
    this.place = place
    this.rest = rest
    this.x = rest.x
    this.z = rest.z
    this.rand = rand
  }

  /** Take over an employee's latest state. */
  public setEmployee(employee: Readonly<Employee>): void {
    this.employee = employee
  }

  /** Where they are heading, or where they are. */
  public getGoal(): Point {
    return this.route.at(-1) ?? this
  }

  /** The creature they are with or on their way to, if any. */
  public getCreature(): string | null {
    return this.task?.creature ?? null
  }

  /** The pen they are busy in, if any. */
  public getPen(): string | null {
    return this.task?.penId ?? null
  }

  public update(dt: number): void {
    this.actTime += dt
    if (this.route.length > 0) {
      this.walk(dt)
      return
    }
    this.lift = 0
    if (this.left > 0) {
      this.left -= dt
      this.faceTask(dt)
      return
    }
    this.nextTask()
  }

  // ---- Deciding ---------------------------------------------------------------------------

  private pens(): Readonly<Pen>[] {
    return this.employee.pens.flatMap((id) => this.place.grid.getPen(id) ?? [])
  }

  private nextTask(): void {
    this.task = null
    const pens = this.pens()
    const { status } = this.employee
    if (status === 'unpaid' || status === 'resting' || pens.length === 0) {
      this.tasks = []
      if (Math.hypot(this.x - this.rest.x, this.z - this.rest.z) > W.ARRIVE_M) this.go(this.rest)
      else this.do(status === 'unpaid' ? 'shrug' : 'rest', W.PAUSE_SECONDS)
      return
    }
    if (this.tasks.length === 0) {
      this.penIndex = (this.penIndex + 1) % pens.length
      this.tasks = this.plan(pens[this.penIndex])
    }
    const task = this.tasks.shift()
    if (!task) return
    const spot = this.spotFor(task)
    if (!spot) return // it was taken away meanwhile: on to the next
    this.task = task
    if (task.creature) this.place.hold?.(task.creature, W.HOLD_SECONDS)
    this.go(spot)
    this.left = task.seconds
  }

  /** What to do in one pen, in order. */
  private plan(pen: Readonly<Pen>): Task[] {
    const penId = pen.id
    const props = (kind: PropKind): Cell[] =>
      pen.cells.filter((c) => this.place.grid.getProps(c).includes(kind))
    const creatures = shuffle(this.place.creaturesIn(penId), this.rand)
    const visit = (act: Act, seconds: number, most: number): Task[] =>
      creatures.slice(0, most).map((c) => ({ act, seconds, penId, creature: c.id }))
    const { job, status } = this.employee
    const jobs: Task[] =
      job === 'keeper'
        ? [
            ...props('trough').map(
              (prop): Task => ({
                act: status === 'noFood' ? 'shrug' : 'pour',
                seconds: 5,
                penId,
                prop,
              })
            ),
            ...props('bin').map((prop): Task => ({ act: 'gather', seconds: 4, penId, prop })),
            ...visit('pat', 4, 1),
          ]
        : job === 'groomer'
          ? visit('brush', 8, 2)
          : visit('listen', 8, 2)
    if (jobs.length > 0) return jobs
    // Nothing here to look after yet: have a look round the pen.
    const cell = pen.cells[Math.floor(this.rand() * pen.cells.length)]
    return [{ act: status === 'noTrough' ? 'shrug' : 'rest', seconds: 5, penId, prop: cell }]
  }

  /** Where to stand for a task, or null if what it is about has gone. */
  private spotFor(task: Task): Point | null {
    const { grid } = this.place
    const pen = grid.getPen(task.penId)
    if (!pen) return null
    if (task.creature) {
      const c = this.place.creaturesIn(task.penId).find((n) => n.id === task.creature)
      if (!c) return null
      // Beside it, on the side they are on already if that is inside the fence
      const away = Math.atan2(this.x - c.x, this.z - c.z)
      const near = c.yaw + (Math.sin(away - c.yaw) >= 0 ? Math.PI / 2 : -Math.PI / 2)
      const inside: Point[] = []
      for (const angle of [near, near + Math.PI, near + 0.6, near - 0.6, away, away + Math.PI]) {
        const at = { x: c.x + Math.sin(angle) * c.reach, z: c.z + Math.cos(angle) * c.reach }
        if (grid.getPenAtWorld(at.x, at.z)?.id === task.penId) inside.push(at)
      }
      // Best with nobody and nothing in the way
      const clear = inside.filter((at) => grid.getProps(worldToCell(at.x, at.z)).length === 0)
      const free = (at: Point) => !this.place.taken?.(this, at)
      return clear.find(free) ?? clear[0] ?? inside[0] ?? { x: c.x, z: c.z }
    }
    if (!task.prop) return null
    const { prop } = task
    const middle = cellToWorld(prop)
    const near = pen.cells
      .filter((c) => Math.abs(c.x - prop.x) + Math.abs(c.z - prop.z) === 1)
      .filter((c) => grid.getProps(c).length === 0 && grid.getWater(c) === 'none')
      .map(cellToWorld)
      .sort((a, b) => this.far(a) - this.far(b))[0]
    if (!near) return { x: middle.x, z: middle.z + CELL * 0.45 }
    const share = W.PROP_REACH_M / CELL
    return {
      x: middle.x + (near.x - middle.x) * share,
      z: middle.z + (near.z - middle.z) * share,
    }
  }

  private far(p: Point): number {
    return Math.hypot(p.x - this.x, p.z - this.z)
  }

  // ---- Moving -----------------------------------------------------------------------------

  private go(to: Point): void {
    this.route = findRoute(this.place.grid, this, to)
    this.set('walk')
  }

  private do(act: Act, seconds: number): void {
    this.set(act)
    this.left = seconds
  }

  private set(act: Act): void {
    if (this.act === act) return
    this.act = act
    this.actTime = 0
  }

  private walk(dt: number): void {
    const next = this.route[0]
    const [dx, dz] = [next.x - this.x, next.z - this.z]
    const distance = Math.hypot(dx, dz)
    this.set(next.climb ? 'climb' : 'walk')
    const speed = next.climb ? W.CLIMB_M_S : W.WALK_M_S
    if (distance > 0.05) this.turn(Math.atan2(dx, dz), dt)
    // Ease round a corner instead of pivoting on it
    const facing = Math.cos(angleBetween(this.yaw, Math.atan2(dx, dz)))
    const step = speed * dt * Math.max(0.25, facing)
    if (next.climb) {
      const share = 1 - Math.min(1, distance / (W.FENCE_CLEAR_M * 2))
      this.lift = Math.sin(share * Math.PI) * W.CLIMB_LIFT_M
    } else this.lift = 0
    if (step >= distance) {
      this.x = next.x
      this.z = next.z
      this.route.shift()
      if (this.route.length === 0) this.arrive()
      return
    }
    this.x += (dx / distance) * step
    this.z += (dz / distance) * step
  }

  private arrive(): void {
    this.lift = 0
    if (!this.task) return
    if (this.task.creature) {
      this.place.hold?.(this.task.creature, this.task.seconds)
      // It wandered off before they got there: go after it
      const c = this.place.creaturesIn(this.task.penId).find((n) => n.id === this.task?.creature)
      if (c && this.far(c) > c.reach + W.CREATURE_SLACK_M) {
        const spot = this.spotFor(this.task)
        if (spot) {
          this.go(spot)
          return
        }
      }
    }
    this.set(this.task.act)
    this.actTime = 0
  }

  private faceTask(dt: number): void {
    const t = this.task
    if (!t) return
    const at = t.creature
      ? this.place.creaturesIn(t.penId).find((n) => n.id === t.creature)
      : t.prop && cellToWorld(t.prop)
    if (at) this.turn(Math.atan2(at.x - this.x, at.z - this.z), dt)
  }

  private turn(to: number, dt: number): void {
    const left = angleBetween(this.yaw, to)
    const most = W.TURN_RAD_S * dt
    this.yaw += Math.max(-most, Math.min(most, left))
  }
}

/** The signed turn from one heading to another, the short way round. */
function angleBetween(from: number, to: number): number {
  const d = (to - from) % (Math.PI * 2)
  return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d
}

function shuffle<T>(items: readonly T[], rand: () => number): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}
