import { buildPerson, hold, type PersonModel, STEP_M } from '@rendering/models/person'
import { applyStance, easeStance, type FaceInput, newStance } from '@rendering/models/person/stance'
import type { Employee, Job } from '@systems/staff'
import type { Act } from '@systems/staff/crew/worker'
import * as THREE from 'three'
import { makeTool } from './tools'
import { employeeLook } from './uniform'
import {
  gatherReach,
  pailAt,
  pourTilt,
  restLaden,
  WORK_MOVES,
  type WorkInput,
  walkLaden,
} from './work-moves'

const TAU = Math.PI * 2
/** Seconds for one movement to give way to the next. */
const CHANGE_S = 0.4
const LOOK_RATE = 5
/** How far below the hand a pail or a bag hangs. */
const PAIL_HANGS_M = 0.27

export interface FigureMoment {
  act: Act
  /** Seconds into it. */
  actTime: number
  /** Metres walked since the last moment. */
  walked: number
  /** Height of the back of the creature they are with, in metres. */
  back: number
  /** Someone in the park to look round at, or null to mind their work. */
  look: THREE.Vector3 | null
}

/** An employee's body: dressed for the job, carrying its tools, and moving as the job needs. */
export class EmployeeFigure {
  public readonly group = new THREE.Group()
  /** Whether they have been stood anywhere yet. */
  public placed = false
  private readonly person: PersonModel
  private readonly tools: Tools
  private readonly now = newStance()
  private readonly next = newStance()
  private readonly from = newStance()
  private act: Act = 'rest'
  private changed = 1
  private time: number
  private stride = 0
  private readonly face: FaceInput = { lookYaw: 0, lookPitch: 0, blink: 0, mouth: 0, brow: 0 }

  constructor(employee: Readonly<Employee>) {
    const seed = Number(employee.id.slice(1)) || 0
    this.person = buildPerson(employeeLook(seed, employee.job, employee.level), 'far')
    this.time = seed * 1.7
    this.tools = TOOLS[employee.job](this.person)
    this.group.name = employee.name
    this.group.add(this.person.mesh)
  }

  /** Move on by `dt` seconds. */
  public update(dt: number, moment: FigureMoment): void {
    const { now, next, from, face, person } = this
    this.time += dt
    this.stride = (this.stride + (moment.walked / (STEP_M * person.size)) * TAU) % TAU
    if (moment.act !== this.act) {
      this.act = moment.act
      easeStance(from, now, 1)
      this.changed = 0
    }
    const input: WorkInput = {
      time: this.time,
      stride: this.stride,
      measures: person.measures,
      table: 0.95 / person.size,
      act: moment.actTime,
      back: moment.back / person.size,
    }
    const laden = this.tools.carried
    if (laden && this.act === 'walk') walkLaden(next, input)
    else if (laden && this.act === 'rest') restLaden(next, input)
    else WORK_MOVES[this.act](next, input)
    this.changed = Math.min(1, this.changed + dt / CHANGE_S)
    easeStance(now, from, 1)
    easeStance(now, next, this.changed * this.changed * (3 - 2 * this.changed))
    this.updateFace(dt, moment.look)
    applyStance(person, now, face)
    this.tools.update(this.act, moment.actTime)
    this.placed = true
  }

  /** Shadows are only worth their cost close by. */
  public setShadow(on: boolean): void {
    if (this.person.mesh.castShadow === on) return
    this.person.mesh.traverse((o) => {
      if (o instanceof THREE.Mesh && o.name !== 'stream') o.castShadow = on
    })
  }

  private updateFace(dt: number, someone: THREE.Vector3 | null): void {
    const { face, time } = this
    // Only a glance for someone in front of them: nobody turns their head right round
    let at = someone ? this.group.worldToLocal(_eye.copy(someone)) : null
    if (at && Math.abs(Math.atan2(at.x, at.z)) > 1.2) at = null
    const ease = 1 - Math.exp(-LOOK_RATE * dt)
    const yaw = at ? Math.atan2(at.x, at.z) : 0.25 * Math.sin(time * 0.31)
    const pitch = at
      ? Math.atan2(at.y - 1.6 * this.person.size, Math.max(0.3, Math.hypot(at.x, at.z)))
      : -0.05
    face.lookYaw += (yaw - face.lookYaw) * ease
    face.lookPitch += (pitch - face.lookPitch) * ease
    face.brow += ((this.act === 'shrug' ? 0.9 : 0) - face.brow) * ease
    const blink = time % 3.7
    face.blink = blink < 0.17 ? Math.sin((Math.PI * blink) / 0.17) : 0
  }

  public dispose(): void {
    this.group.removeFromParent()
    this.person.dispose()
  }
}

/** The things one person carries. */
interface Tools {
  /** Whether they walk about with something heavy in one hand. */
  readonly carried: boolean
  update(act: Act, t: number): void
}

const _at = new THREE.Vector3()
const _palm = new THREE.Vector3()
const _eye = new THREE.Vector3()
const DOWN = new THREE.Vector3(0, -1, 0)

/** The way the right palm faces, in the hand's own space. */
function palmOf({ measures: m }: PersonModel): THREE.Vector3 {
  return new THREE.Vector3(...m.handPoint).cross(new THREE.Vector3(...m.handThumb))
}

/** A thing that keeps upright below the right hand, or stands on the ground while they work. */
function hangs(person: PersonModel, thing: THREE.Object3D, drop: number) {
  const hand = person.bones.find((b) => b.name === 'knuckleR') as THREE.Bone
  person.mesh.add(thing)
  return () => {
    hand.updateWorldMatrix(true, false)
    _at.setFromMatrixPosition(hand.matrixWorld)
    person.mesh.worldToLocal(_at)
    thing.position.set(_at.x, _at.y - drop, _at.z)
    thing.rotation.set(0, 0, 0)
  }
}

const TOOLS: Record<Job, (person: PersonModel) => Tools> = {
  keeper(person) {
    const pail = new THREE.Group()
    const handle = makeTool('handle')
    handle.position.y = 0.13
    const feed = makeTool('feed')
    feed.position.y = 0.09
    const goods = makeTool('goods')
    goods.position.y = 0.1
    goods.visible = false
    pail.add(makeTool('pail'), handle, feed, goods)
    const stream = makeTool('stream')
    stream.castShadow = false
    person.mesh.add(stream)
    const handful = makeTool('handful')
    const palm = palmOf(person)
    handful.position
      .set(...person.measures.handPoint)
      .multiplyScalar(0.11)
      .addScaledVector(palm, 0.05)
    hold(person, 'handR', handful)
    const carry = hangs(person, pail, PAIL_HANGS_M)
    return {
      carried: true,
      update(act, t) {
        const tilt = act === 'pour' ? pourTilt(t) : 0
        stream.visible = tilt > 0.45 && t < 3.6
        feed.visible = act === 'pour' ? t < 2.6 : goods.visible === false
        handful.visible = act === 'gather' && t % 2 > 0.85 && t % 2 < 1.6
        if (act === 'gather') {
          goods.visible = t > 1.7
          feed.visible = false
        } else if (act === 'pour') goods.visible = false
        handle.rotation.x = act === 'pour' || act === 'gather' ? 1.35 : 0
        if (act === 'pour') {
          const [x, y, z] = pailAt(t)
          pail.position.set(x, y, z)
          pail.rotation.set(tilt * 1.95, 0, 0)
          stream.position.set(x, y + 0.02, z + 0.17)
          stream.scale.set(1, Math.max(0.05, y - 0.42), 1)
        } else if (act === 'gather') {
          pail.position.set(-0.27, 1.02, 0.36)
          pail.rotation.set(0.12 + 0.05 * gatherReach(t), 0, 0.1)
        } else if (act === 'pat' || act === 'shrug') {
          pail.position.set(-0.46, 0.14, 0.1)
          pail.rotation.set(0, 0.4, 0)
        } else carry()
      },
    }
  },
  groomer(person) {
    const brush = makeTool('brush')
    const { handPoint, handThumb } = person.measures
    _palm.copy(palmOf(person))
    // Across the palm, bristles away from it
    const x = new THREE.Vector3(...handThumb)
    const y = _palm.clone().negate()
    const z = new THREE.Vector3().crossVectors(x, y)
    brush.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z))
    brush.position
      .set(...handPoint)
      .multiplyScalar(0.095)
      .addScaledVector(_palm, 0.045)
    hold(person, 'handR', brush)
    return { carried: false, update() {} }
  },
  vet(person) {
    const bag = makeTool('bag')
    const carry = hangs(person, bag, 0.03)
    hold(person, 'chest', makeTool('stethoscope'))
    const listener = makeTool('listener')
    _palm.copy(palmOf(person))
    listener.quaternion.setFromUnitVectors(DOWN.clone().negate(), _palm)
    listener.position
      .set(...person.measures.handPoint)
      .multiplyScalar(0.15)
      .addScaledVector(_palm, 0.03)
    hold(person, 'handR', listener)
    return {
      carried: true,
      update(act) {
        listener.visible = act === 'listen'
        if (act === 'walk' || act === 'rest' || act === 'climb') carry()
        else {
          bag.position.set(0.52, 0.285, 0.02)
          bag.rotation.set(0, 0.5, 0)
        }
      },
    }
  },
}
