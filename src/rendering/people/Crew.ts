import { GAME_CONFIG } from '@core/constants'
import { describeStatus } from '@game/staff/words'
import type { PenGrid } from '@systems/park'
import type { Employee } from '@systems/staff'
import { type Neighbour, Worker } from '@systems/staff/crew/worker'
import type { PromptView } from '@ui/components/park-prompt'
import * as THREE from 'three'
import { buildStandIn, type WorkerFigure } from './figure'
import { troubleSign } from './trouble-sign'

const W = GAME_CONFIG.ECONOMY.STAFF.WALK
const CELL = GAME_CONFIG.PARK.CELL_SIZE_M

export interface CrewDeps {
  scene: THREE.Scene
  grid: PenGrid
  heightAt: (x: number, z: number) => number
  creaturesIn: (penId: string) => Neighbour[]
  hold: (creatureId: string, seconds: number) => void
}

interface Member {
  employee: Readonly<Employee>
  worker: Worker
  figure: WorkerFigure
  walked: number
  sign: THREE.Sprite | null
  /** The look they were built for, and the status their sign shows. */
  look: string
  status: string
}

/** The park's employees, out and about: one walking figure for each person on the team. */
export class Crew {
  public readonly group = new THREE.Group()
  private readonly deps: CrewDeps
  private readonly members = new Map<string, Member>()

  constructor(deps: CrewDeps) {
    this.deps = deps
    this.group.name = 'Employees'
    deps.scene.add(this.group)
  }

  /** Bring the figures in line with who works here now. */
  public sync(team: readonly Readonly<Employee>[]): void {
    const here = new Set(team.map((e) => e.id))
    for (const id of [...this.members.keys()]) if (!here.has(id)) this.remove(id)
    team.forEach((employee, i) => {
      let m = this.members.get(employee.id)
      const look = `${employee.job}:${employee.level}`
      if (!m) {
        const worker = new Worker(employee, this.deps, this.restSpot(i))
        m = {
          employee,
          worker,
          figure: this.build(employee),
          walked: 0,
          sign: null,
          look,
          status: '',
        }
        this.members.set(employee.id, m)
      } else if (m.look !== look) {
        m.figure.group.removeFromParent()
        m.figure.dispose()
        m.figure = this.build(employee)
        m.look = look
        m.status = ''
      }
      m.employee = employee
      m.worker.setEmployee(employee)
      if (m.status !== employee.status) this.setSign(m)
    })
  }

  private build(e: Readonly<Employee>): WorkerFigure {
    const figure = buildStandIn({ seed: Number(e.id.slice(1)), job: e.job, level: e.level })
    this.group.add(figure.group)
    return figure
  }

  private setSign(m: Member): void {
    m.sign?.removeFromParent()
    m.sign = troubleSign(m.employee.status)
    m.status = m.employee.status
    if (!m.sign) return
    m.sign.position.y = 2.15
    m.figure.group.add(m.sign)
  }

  /** Along the park side of the build land, where the path from the plaza comes in. */
  private restSpot(index: number): { x: number; z: number } {
    const b = this.deps.grid.getBounds()
    const side = index % 2 === 0 ? 1 : -1
    const middle = ((b.minX + b.maxX + 1) / 2) * CELL
    return { x: middle + side * (0.8 + Math.floor(index / 2) * 1.6), z: (b.maxZ + 1) * CELL + 1 }
  }

  public update(dt: number, eye: THREE.Vector3): void {
    for (const m of this.members.values()) {
      const { worker, figure } = m
      const away = Math.hypot(worker.x - eye.x, worker.z - eye.z)
      figure.group.visible = away < W.DRAW_WITHIN_M
      if (away > W.MOVE_WITHIN_M && m.walked > 0) continue
      const [x, z] = [worker.x, worker.z]
      worker.update(dt)
      m.walked += Math.hypot(worker.x - x, worker.z - z)
      const ground = this.deps.heightAt(worker.x, worker.z)
      figure.group.position.set(worker.x, ground + worker.lift, worker.z)
      figure.group.rotation.y = worker.yaw
      figure.pose(worker.act, worker.actTime, m.walked)
    }
  }

  public setVisible(visible: boolean): void {
    this.group.visible = visible
  }

  /** Who is being looked at from close by, and how they are getting on, for the prompt. */
  public describeInView(camera: THREE.Camera): PromptView | null {
    const e = this.inView(camera)
    if (!e) return null
    return {
      kind: 'person',
      name: e.name,
      job: `Level ${e.level} ${e.job}`,
      doing: describeStatus(e),
      trouble: e.status !== 'working' && e.status !== 'resting',
      actions: [{ key: '2', label: 'Employees', ready: true }],
    }
  }

  private inView(camera: THREE.Camera): Readonly<Employee> | null {
    if (!this.group.visible) return null
    camera.getWorldDirection(_look)
    let best: { employee: Readonly<Employee>; score: number } | null = null
    for (const { employee, figure } of this.members.values()) {
      _to.copy(figure.group.position).sub(camera.position)
      _to.y += 1.2
      const distance = _to.length()
      if (distance > W.READ_WITHIN_M) continue
      const score = _to.divideScalar(distance || 1).dot(_look)
      if (score > W.READ_CONE && (!best || score > best.score)) best = { employee, score }
    }
    return best?.employee ?? null
  }

  private remove(id: string): void {
    const m = this.members.get(id)
    if (!m) return
    m.figure.group.removeFromParent()
    m.figure.dispose()
    this.members.delete(id)
  }

  public dispose(): void {
    for (const id of [...this.members.keys()]) this.remove(id)
    this.group.removeFromParent()
  }
}

const _look = new THREE.Vector3()
const _to = new THREE.Vector3()
