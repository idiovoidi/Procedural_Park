import { GAME_CONFIG } from '@core/constants'
import { describeStatus } from '@game/staff/words'
import type { PenGrid } from '@systems/park'
import type { Employee } from '@systems/staff'
import { type Neighbour, Worker, type WorkPlace } from '@systems/staff/crew/worker'
import type { PromptView } from '@ui/components/park-prompt'
import * as THREE from 'three'
import { trunkSize } from './creature-size'
import { EmployeeFigure } from './EmployeeFigure'
import { troubleSign } from './trouble-sign'
import { rankOf } from './uniform'

const W = GAME_CONFIG.ECONOMY.STAFF.WALK
const CELL = GAME_CONFIG.PARK.CELL_SIZE_M
/** Taken for a creature whose body is still to come. */
const UNGROWN_SIDE_M = 0.4

export interface CrewDeps {
  scene: THREE.Scene
  grid: PenGrid
  heightAt: (x: number, z: number) => number
  creaturesIn: (penId: string) => Array<{ id: string; group: THREE.Object3D }>
  hold: (creatureId: string, seconds: number) => void
}

interface Member {
  employee: Readonly<Employee>
  worker: Worker
  /** Grown on a later frame than they were hired on, one person a frame. */
  figure: EmployeeFigure | null
  sign: THREE.Sprite | null
  /** The look they were grown for, and the status their sign shows. */
  look: string
  status: string
}

/** The park's employees, out and about: one walking figure for each person on the team. */
export class Crew {
  public readonly group = new THREE.Group()
  private readonly deps: CrewDeps
  private readonly members = new Map<string, Member>()
  private readonly place: WorkPlace

  constructor(deps: CrewDeps) {
    this.deps = deps
    this.place = {
      grid: deps.grid,
      hold: deps.hold,
      taken: (worker, at) =>
        [...this.members.values()].some((m) => {
          const goal = m.worker.getGoal()
          return m.worker !== worker && Math.hypot(goal.x - at.x, goal.z - at.z) < W.ELBOW_ROOM_M
        }),
      creaturesIn: (penId) =>
        deps.creaturesIn(penId).map(({ id, group }): Neighbour => {
          const { x, z } = group.position
          const side = trunkSize(group)?.side ?? UNGROWN_SIDE_M
          return { id, x, z, yaw: group.rotation.y, reach: side + W.BESIDE_M }
        }),
    }
    this.group.name = 'Employees'
    deps.scene.add(this.group)
  }

  /** Bring the figures in line with who works here now. */
  public sync(team: readonly Readonly<Employee>[]): void {
    const here = new Set(team.map((e) => e.id))
    for (const id of [...this.members.keys()]) if (!here.has(id)) this.remove(id)
    team.forEach((employee, i) => {
      let m = this.members.get(employee.id)
      const look = `${employee.job}:${rankOf(employee.level)}`
      if (!m) {
        const worker = new Worker(employee, this.place, this.restSpot(i))
        m = { employee, worker, figure: null, sign: null, look, status: '' }
        this.members.set(employee.id, m)
      } else if (m.look !== look) {
        this.undress(m)
        m.look = look
      }
      m.employee = employee
      m.worker.setEmployee(employee)
      if (m.status !== employee.status) this.setSign(m)
    })
  }

  /** Grow the body of the first person who is near enough to be seen and hasn't one yet. */
  private growNext(eye: THREE.Vector3): void {
    for (const m of this.members.values()) {
      if (m.figure) continue
      if (Math.hypot(m.worker.x - eye.x, m.worker.z - eye.z) > W.DRAW_WITHIN_M) continue
      m.figure = new EmployeeFigure(m.employee)
      this.group.add(m.figure.group)
      this.setSign(m)
      return
    }
  }

  private undress(m: Member): void {
    m.sign?.removeFromParent()
    m.sign = null
    m.status = ''
    m.figure?.dispose()
    m.figure = null
  }

  private setSign(m: Member): void {
    if (!m.figure) return
    m.sign?.removeFromParent()
    m.sign = troubleSign(m.employee.status)
    m.status = m.employee.status
    if (!m.sign) return
    m.sign.position.y = 2.2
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
    this.growNext(eye)
    for (const { worker, figure } of this.members.values()) {
      if (!figure) continue
      const away = Math.hypot(worker.x - eye.x, worker.z - eye.z)
      figure.group.visible = away < W.DRAW_WITHIN_M
      if (away > W.MOVE_WITHIN_M && figure.placed) continue
      const [x, z] = [worker.x, worker.z]
      worker.update(dt)
      const ground = this.deps.heightAt(worker.x, worker.z)
      figure.group.position.set(worker.x, ground + worker.lift, worker.z)
      figure.group.rotation.y = worker.yaw
      const working = worker.act !== 'walk' && worker.act !== 'climb'
      const creature = working ? this.creatureOf(worker) : null
      figure.setShadow(away < W.SHADOW_WITHIN_M)
      figure.update(dt, {
        act: worker.act,
        actTime: worker.actTime,
        walked: Math.hypot(worker.x - x, worker.z - z),
        back: creature ? creature.position.y - ground + (trunkSize(creature)?.back ?? 1) : 1,
        look: creature || away > W.NOTICE_WITHIN_M || worker.act === 'climb' ? null : eye,
      })
    }
  }

  private creatureOf(worker: Worker): THREE.Object3D | null {
    const [pen, id] = [worker.getPen(), worker.getCreature()]
    if (!pen || !id) return null
    return this.deps.creaturesIn(pen).find((c) => c.id === id)?.group ?? null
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
      if (!figure) continue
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
    this.undress(m)
    this.members.delete(id)
  }

  public dispose(): void {
    for (const id of [...this.members.keys()]) this.remove(id)
    this.group.removeFromParent()
  }
}

const _look = new THREE.Vector3()
const _to = new THREE.Vector3()
