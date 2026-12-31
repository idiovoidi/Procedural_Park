/**
 * A stance: where a person's hips, hands and feet are and how their back and head bend, at the
 * design height and in their own space (+z ahead, +x their right... as you face them, your right).
 * Movements are written as stances, so any two can be blended, and `applyStance` works out every
 * joint from them.
 */

import * as THREE from 'three'
import type { V3 } from '../creature/vec'
import type { PersonModel } from './model'
import { BONE, type Measures } from './skeleton'

export type HandStance = {
  /** The wrist. */
  at: V3
  /** Which way the fingers point, and which side the thumb is on. */
  point: V3
  thumb: V3
  /** 0 flat, 1 a fist. */
  curl: number
  /** Which way the elbow pokes out. */
  elbow: V3
}

export type FootStance = {
  /** The ankle. */
  at: V3
  /** Heel up (positive) or toes up, and toes turned out, in radians. */
  pitch: number
  turn: number
}

export type Stance = {
  hips: V3
  hipsTurn: V3
  spine: V3
  chest: V3
  /** Added to wherever the head looks. */
  head: V3
  right: HandStance
  left: HandStance
  rightFoot: FootStance
  leftFoot: FootStance
}

/** What the face is doing, on top of a stance. */
export type FaceInput = {
  /** Where to look, from straight ahead: radians to +x and up. */
  lookYaw: number
  lookPitch: number
  /** 0 open, 1 shut. */
  blink: number
  /** 0 shut, 1 mid-word. */
  mouth: number
  /** Eyebrows: -1 down, 1 up. */
  brow: number
}

const hand = (): HandStance => ({
  at: [0, 0, 0],
  point: [0, -1, 0],
  thumb: [0, 0, 1],
  curl: 0.3,
  elbow: [0, 0, -1],
})
const foot = (): FootStance => ({ at: [0, 0, 0], pitch: 0, turn: 0 })

export function newStance(): Stance {
  return {
    hips: [0, 0, 0],
    hipsTurn: [0, 0, 0],
    spine: [0, 0, 0],
    chest: [0, 0, 0],
    head: [0, 0, 0],
    right: hand(),
    left: hand(),
    rightFoot: foot(),
    leftFoot: foot(),
  }
}

const ease3 = (a: V3, b: V3, t: number) => {
  for (let i = 0; i < 3; i++) a[i] += (b[i] - a[i]) * t
}
const easeHand = (a: HandStance, b: HandStance, t: number) => {
  ease3(a.at, b.at, t)
  ease3(a.point, b.point, t)
  ease3(a.thumb, b.thumb, t)
  ease3(a.elbow, b.elbow, t)
  a.curl += (b.curl - a.curl) * t
}
const easeFoot = (a: FootStance, b: FootStance, t: number) => {
  ease3(a.at, b.at, t)
  a.pitch += (b.pitch - a.pitch) * t
  a.turn += (b.turn - a.turn) * t
}

/** Move `a` toward `b` by `t` (0..1), in place. */
export function easeStance(a: Stance, b: Stance, t: number): void {
  ease3(a.hips, b.hips, t)
  ease3(a.hipsTurn, b.hipsTurn, t)
  ease3(a.spine, b.spine, t)
  ease3(a.chest, b.chest, t)
  ease3(a.head, b.head, t)
  easeHand(a.right, b.right, t)
  easeHand(a.left, b.left, t)
  easeFoot(a.rightFoot, b.rightFoot, t)
  easeFoot(a.leftFoot, b.leftFoot, t)
}

const _e = new THREE.Euler()
const _parentAt = new THREE.Vector3()
const _root = new THREE.Vector3()
const _target = new THREE.Vector3()
const _pole = new THREE.Vector3()
const _joint = new THREE.Vector3()
const _axis = new THREE.Vector3()
const _x = new THREE.Vector3()
const _y = new THREE.Vector3()
const _z = new THREE.Vector3()
const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _hipsQ = new THREE.Quaternion()
const _hipsP = new THREE.Vector3()
const _chestQ = new THREE.Quaternion()
const _chestP = new THREE.Vector3()
const _upperQ = new THREE.Quaternion()
const _lowerQ = new THREE.Quaternion()
const _endQ = new THREE.Quaternion()
const _restQ = new THREE.Quaternion()
const _rest = new THREE.Vector3()
const _dir = new THREE.Vector3()

/** Where a joint is once its parent has been turned and moved. */
function carry(
  out: THREE.Vector3,
  joint: V3,
  parent: V3,
  parentP: THREE.Vector3,
  parentQ: THREE.Quaternion
): THREE.Vector3 {
  return out
    .set(joint[0] - parent[0], joint[1] - parent[1], joint[2] - parent[2])
    .applyQuaternion(parentQ)
    .add(parentP)
}

/** Turn from a frame given by a direction and a second one roughly beside it. */
function frame(out: THREE.Quaternion, along: THREE.Vector3, beside: THREE.Vector3): void {
  _y.copy(along).normalize()
  _x.copy(beside).addScaledVector(_y, -beside.dot(_y)).normalize()
  _z.crossVectors(_x, _y)
  out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z))
}

/**
 * Two bones reaching for a target: sets `_joint` (elbow or knee) and the turns of both bones in
 * `_upperQ` and `_lowerQ`, all in the person's space.
 */
function reach(root: V3, middle: V3, end: V3): void {
  const a = Math.hypot(middle[0] - root[0], middle[1] - root[1], middle[2] - root[2])
  const b = Math.hypot(end[0] - middle[0], end[1] - middle[1], end[2] - middle[2])
  _axis.subVectors(_target, _root)
  const far = Math.min(_axis.length(), (a + b) * 0.9995)
  _axis.normalize()
  _target.copy(_root).addScaledVector(_axis, far)
  const along = (a * a - b * b + far * far) / (2 * far)
  const out = Math.sqrt(Math.max(0, a * a - along * along))
  _pole.addScaledVector(_axis, -_pole.dot(_axis)).normalize()
  _joint.copy(_root).addScaledVector(_axis, along).addScaledVector(_pole, out)
  _rest.set(middle[0] - root[0], middle[1] - root[1], middle[2] - root[2]).normalize()
  _upperQ.setFromUnitVectors(_rest, _dir.subVectors(_joint, _root).normalize())
  _rest.set(end[0] - middle[0], end[1] - middle[1], end[2] - middle[2]).normalize()
  _lowerQ.setFromUnitVectors(_rest, _dir.subVectors(_target, _joint).normalize())
}

const mirrored = (p: V3, side: number): V3 => [p[0] * side, p[1], p[2]]

/** Set every bone from a stance and a face. `limits` keep the head from turning too far. */
export function applyStance(model: PersonModel, stance: Stance, face: FaceInput): void {
  const { bones, joints, measures: m } = model
  const at = (bone: number) => joints[bone].at
  const local = (bone: number, inverseOf: THREE.Quaternion, world: THREE.Quaternion) =>
    bones[bone].quaternion.copy(_q.copy(inverseOf).invert()).multiply(world)

  // Trunk
  const hips = at(BONE.hips)
  _hipsP.set(hips[0] + stance.hips[0], hips[1] + stance.hips[1], hips[2] + stance.hips[2])
  _hipsQ.setFromEuler(_e.set(stance.hipsTurn[0], stance.hipsTurn[1], stance.hipsTurn[2]))
  bones[BONE.hips].position.copy(_hipsP)
  bones[BONE.hips].quaternion.copy(_hipsQ)
  bones[BONE.spine].rotation.set(stance.spine[0], stance.spine[1], stance.spine[2])
  bones[BONE.chest].rotation.set(stance.chest[0], stance.chest[1], stance.chest[2])
  carry(_parentAt, at(BONE.spine), hips, _hipsP, _hipsQ)
  _chestQ.copy(_hipsQ).multiply(bones[BONE.spine].quaternion)
  carry(_chestP, at(BONE.chest), at(BONE.spine), _parentAt, _chestQ)
  _chestQ.multiply(bones[BONE.chest].quaternion)

  // Head: it turns back whatever the trunk turned, then looks
  const lean = stance.spine[0] + stance.chest[0] + stance.hipsTurn[0]
  const twist = stance.spine[1] + stance.chest[1] + stance.hipsTurn[1]
  const yaw = THREE.MathUtils.clamp(face.lookYaw - twist, -1.5, 1.5)
  const pitch = THREE.MathUtils.clamp(face.lookPitch + lean, -0.8, 0.7)
  bones[BONE.neck].rotation.set(-pitch * 0.35, yaw * 0.36, stance.head[2] * 0.4)
  bones[BONE.head].rotation.set(
    -pitch * 0.5 + stance.head[0],
    yaw * 0.48 + stance.head[1],
    stance.head[2] * 0.6
  )
  for (const eye of [BONE.eyeR, BONE.eyeL]) bones[eye].rotation.set(-pitch * 0.15, yaw * 0.16, 0)
  // Lids ride with the eyes and meet just below the middle
  const lids = Math.max(0, -face.lookPitch) * 0.3
  for (const lid of [BONE.lidR, BONE.lidL]) {
    bones[lid].rotation.x = lids + (0.88 - lids) * face.blink - 0.08 * Math.max(0, face.brow)
  }
  bones[BONE.jaw].rotation.x = 0.13 * face.mouth
  bones[BONE.brows].position.y = at(BONE.brows)[1] - at(BONE.head)[1] + 0.0042 * face.brow

  poseArm(model, stance.right, m, 1, local)
  poseArm(model, stance.left, m, -1, local)
  poseLeg(model, stance.rightFoot, m, 1, local)
  poseLeg(model, stance.leftFoot, m, -1, local)
}

type SetLocal = (bone: number, inverseOf: THREE.Quaternion, world: THREE.Quaternion) => void

function poseArm(
  model: PersonModel,
  hand: HandStance,
  m: Measures,
  side: 1 | -1,
  local: SetLocal
): void {
  const { bones, joints } = model
  const first = side > 0 ? BONE.armR : BONE.armL
  const shoulder = mirrored(m.shoulder, side)
  const elbow = mirrored(m.elbow, side)
  const wrist = mirrored(m.wrist, side)
  carry(_root, shoulder, joints[BONE.chest].at, _chestP, _chestQ)
  _target.set(...hand.at)
  _pole.set(...hand.elbow)
  reach(shoulder, elbow, wrist)
  // The hand's own turn, from where it points and where its thumb is
  _dir.set(m.handPoint[0] * side, m.handPoint[1], m.handPoint[2])
  _rest.set(m.handThumb[0] * side, m.handThumb[1], m.handThumb[2])
  frame(_restQ, _dir, _rest)
  frame(_endQ, _dir.set(...hand.point), _rest.set(...hand.thumb))
  _endQ.multiply(_restQ.invert())
  // The forearm rolls half way with the hand, as the two bones in it do
  _rest.set(wrist[0] - elbow[0], wrist[1] - elbow[1], wrist[2] - elbow[2]).normalize()
  _q.copy(_lowerQ).invert().multiply(_endQ)
  const roll = 2 * Math.atan2(_q.x * _rest.x + _q.y * _rest.y + _q.z * _rest.z, _q.w)
  const turn = Math.atan2(Math.sin(roll), Math.cos(roll)) * 0.55
  _lowerQ.multiply(_restQ.setFromAxisAngle(_rest, turn))
  local(first, _chestQ, _upperQ)
  local(first + 1, _upperQ, _lowerQ)
  local(first + 2, _lowerQ, _endQ)
  // Fingers close round the thumb's side
  _axis.set(m.handThumb[0] * side, m.handThumb[1], m.handThumb[2]).multiplyScalar(-side)
  bones[first + 3].quaternion.setFromAxisAngle(_axis, hand.curl * 1.35)
  bones[first + 4].quaternion.setFromAxisAngle(_axis, hand.curl * 1.7)
}

function poseLeg(
  model: PersonModel,
  foot: FootStance,
  m: Measures,
  side: 1 | -1,
  local: SetLocal
): void {
  const { joints } = model
  const first = side > 0 ? BONE.thighR : BONE.thighL
  const hip = mirrored(m.hip, side)
  carry(_root, hip, joints[BONE.hips].at, _hipsP, _hipsQ)
  _target.set(...foot.at)
  _pole.set(foot.turn * side * 0.6, 0, 1)
  reach(hip, mirrored(m.knee, side), mirrored(m.ankle, side))
  _endQ.setFromEuler(_e.set(foot.pitch, foot.turn * side, 0, 'YXZ'))
  _e.order = 'XYZ'
  local(first, _hipsQ, _upperQ)
  local(first + 1, _upperQ, _lowerQ)
  local(first + 2, _lowerQ, _endQ)
}
