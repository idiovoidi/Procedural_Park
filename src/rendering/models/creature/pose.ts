/**
 * Movement. Every frame the creature's bones are set from what it is doing: feet planted and
 * lifted through a walk, a spine that sways with them, breathing, a head that looks around or at
 * you, blinking, and tails, ears and fins that follow through. Nothing is allocated per frame.
 */

import * as THREE from 'three'
import type { LegRig } from './blueprint'
import type { CreatureModel } from './model'
import { clamp, mix, smoothstep } from './vec'

export type PoseInput = {
  /** Seconds, offset per creature so no two move in step. */
  time: number
  /** Radians through the stride; two pi is one full step of every leg. */
  stride: number
  /** 0 standing, 1 at full pace. */
  pace: number
  /** 0 shut, 1 wide open. */
  mouth: number
  /** 0 open, 1 shut. */
  blink: number
  /** Where to look, relative to straight ahead: radians left/right and up/down. */
  lookYaw: number
  lookPitch: number
  /** Eyes alone, on top of the head's turn. */
  eyeYaw: number
  eyePitch: number
  /** Wingbeats so far, and how far they swing, 0..1. */
  flap: number
  effort: number
  /** How fast tails and tendrils sway. */
  sway: number
}

const _axis = new THREE.Vector3()
const _q = new THREE.Quaternion()
const _r = new THREE.Quaternion()
const _up = new THREE.Vector3(0, 1, 0)
const TAU = Math.PI * 2

/** Set every bone of `model` for this moment. */
export function poseCreature(model: CreatureModel, input: PoseInput): void {
  const { bones, rig, rest, size } = model
  const { time, stride, pace } = input
  const turn = (bone: number, x: number, y: number, z: number) => {
    bones[bone].rotation.set(x, y, z)
  }

  // Breathing swells the chest, faster on the move
  const breath = Math.sin(time * mix(1.7, 3.4, pace))
  const chest = bones[rig.chest]
  chest.scale.set(1 + 0.018 * breath, 1 + 0.024 * breath, 1)

  // Trunk: the back dips and rolls over the legs
  if (rig.legs.length > 0 && !rig.legs[0].tucked) {
    const four = rig.legs.length > 2
    const bob = Math.abs(Math.sin(stride)) * (four ? 0.014 : 0.026) * pace
    const settle = 0.004 * breath * (1 - pace)
    bones[rig.root].position.y = rest[rig.root * 3 + 1] + (bob - 0.012 * pace + settle) * size
    turn(rig.root, 0, Math.sin(stride) * 0.03 * pace, Math.sin(stride) * 0.035 * pace)
    turn(
      rig.chest,
      (four ? 0.02 : 0.05) * pace * Math.sin(stride * 2),
      -Math.sin(stride) * 0.05 * pace,
      0
    )
    for (const leg of rig.legs) poseLeg(model, leg, stride, pace, bob - 0.012 * pace + settle)
  } else {
    for (const leg of rig.legs) {
      // Tucked legs dangle and trail
      const s = Math.sin(time * 1.6 + leg.phase * TAU)
      turn(leg.bones[0], 0.08 * s + 0.12 * pace, 0, 0)
      turn(leg.bones[1], 0.1 * s + 0.1, 0, 0)
      turn(leg.bones[2], -0.12 * s - 0.1, 0, 0)
    }
  }

  for (const leg of rig.arches) {
    // Insect legs sweep back on the ground, then lift and reach
    const p = (((stride / TAU + leg.phase) % 1) + 1) % 1
    const down = p < 0.6
    const along = down ? 1 - (2 * p) / 0.6 : -1 + (2 * (p - 0.6)) / 0.4
    const lift = down ? 0 : Math.sin(((p - 0.6) / 0.4) * Math.PI)
    const idle = Math.sin(time * 1.3 + leg.phase * 9) * 0.012
    turn(leg.bones[0], 0, -leg.side * along * 0.3 * pace, leg.side * (lift * 0.34 * pace + idle))
    turn(leg.bones[1], 0, 0, -leg.side * (lift * 0.2 * pace + idle))
    turn(leg.bones[2], 0, 0, leg.side * lift * 0.25 * pace)
  }

  for (const arm of rig.arms) {
    const swing = Math.sin(stride + (arm.side > 0 ? 0 : Math.PI)) * pace
    const idle = Math.sin(time * 1.1 + arm.side) * 0.05
    turn(arm.bones[0], swing * 0.35 + idle, 0, arm.side * 0.04)
    turn(arm.bones[1], -0.12 * Math.abs(swing) - idle, 0, 0)
    turn(arm.bones[2], idle * 1.5, 0, 0)
  }

  if (rig.wave) {
    // A ripple running toward the tail, wider the further back
    const { amount, lengths, upright } = rig.wave
    const line = rig.wave.bones
    const beat = time * 1.1 + stride * 0.55
    for (let i = 0; i < line.length; i++) {
      const t = i / (line.length - 1)
      const still = upright || lengths < 1 ? 0.45 : 1
      const reach = amount * mix(0.55, 1, t) * mix(still, 1, pace)
      const s = Math.sin(t * TAU * lengths - beat) * reach
      if (upright) turn(line[i], s, 0, 0)
      else turn(line[i], 0, s, 0)
    }
  }

  // Neck and head share the turn, so the look runs up the neck
  const links = rig.neck.length
  const nod = Math.sin(stride * 2) * 0.03 * pace + 0.018 * breath
  const share = links > 0 ? 0.5 / links : 0
  for (const bone of rig.neck)
    turn(bone, -input.lookPitch * share + nod * 0.5, input.lookYaw * share, 0)
  if (rig.head >= 0) {
    const own = links > 0 ? 0.5 : 0.35
    turn(rig.head, -input.lookPitch * own - nod, input.lookYaw * own, Math.sin(time * 0.37) * 0.05)
  }
  if (rig.jaw >= 0) turn(rig.jaw, rig.gape * clamp(input.mouth), 0, 0)

  for (const eye of rig.eyes) {
    turn(eye.ball, -input.eyePitch, input.eyeYaw, 0)
    _axis.set(-eye.hinge[0], -eye.hinge[1], -eye.hinge[2])
    // Lids meet two thirds of the way down
    const shut = smoothstep(0, 1, input.blink)
    bones[eye.upper].quaternion.setFromAxisAngle(_axis, -shut * eye.close[0] * 1.15)
    bones[eye.lower].quaternion.setFromAxisAngle(_axis, shut * eye.close[1] * 0.5)
  }

  for (let i = 0; i < rig.ears.length; i++) {
    const { bone, side } = rig.ears[i]
    // Mostly still, with a quick flick now and then
    const flick = Math.max(0, Math.sin(time * 0.9 + i * 2.1) - 0.93) * 6
    turn(
      bone,
      Math.sin(time * 14) * flick * 0.4 - 0.1 * pace,
      side * flick * 0.6,
      side * Math.sin(time * 0.8 + i) * 0.05
    )
  }
  for (let i = 0; i < rig.feelers.length; i++) {
    const line = rig.feelers[i]
    for (let k = 0; k < line.length; k++) {
      const s = Math.sin(time * 2.1 + i * 1.7 - k * 0.8)
      const c = Math.cos(time * 1.6 + i - k * 0.7)
      turn(line[k], c * 0.09, 0, s * 0.08)
    }
  }
  for (let i = 0; i < rig.tails.length; i++) {
    const line = rig.tails[i]
    for (let k = 0; k < line.length; k++) {
      const s = Math.sin(time * input.sway - k * 0.62 + i * 0.5)
      const c = Math.cos(time * input.sway * 0.6 - k * 0.5)
      turn(line[k], c * 0.05, s * mix(0.08, 0.17, k / line.length) * mix(0.8, 1.35, pace), 0)
    }
  }

  for (const wing of rig.wings) {
    const beat = input.flap * TAU - wing.row * 0.7
    const reach = wing.beat * input.effort
    // The wrist and tip lag the shoulder, so the wing rolls through each beat
    const s = Math.sin(beat)
    const late = Math.sin(beat - 0.9)
    const later = Math.sin(beat - 1.7)
    const fold = wing.beat < 0.3 ? 1 : 0
    if (wing.bones[1] === wing.bones[0]) {
      // Folded away: a shrug now and then
      const shrug = Math.max(0, Math.sin(time * 0.5 + 1) - 0.94) * 5
      turn(wing.bones[0], 0, 0, wing.side * (0.02 * s + shrug * 0.4))
      continue
    }
    turn(
      wing.bones[0],
      -0.12 * late * reach,
      wing.side * (0.85 * fold + 0.08 * late * reach),
      wing.side * (s * reach + 0.1 - 0.12 * fold)
    )
    turn(wing.bones[1], 0, wing.side * 0.2 * fold, wing.side * (late * reach * 0.55 - 0.05))
    turn(wing.bones[2], 0, wing.side * 0.45 * fold, wing.side * (later * reach * 0.5))
  }
  for (const f of rig.fins) {
    const s = Math.sin(time * 1.5 + stride * 0.5 - f.row * 0.9)
    turn(f.bone, Math.cos(time * 1.5 - f.row) * 0.16, 0, f.side * (s * 0.22 + 0.05))
  }
  for (const tendril of rig.tendrils) {
    const sin = Math.sin(tendril.angle)
    const cos = Math.cos(tendril.angle)
    for (let k = 0; k < tendril.bones.length; k++) {
      const s = Math.sin(time * input.sway * 0.8 - k * 0.8 + tendril.angle * 1.5)
      const c = Math.cos(time * input.sway * 0.55 - k * 0.6 + tendril.angle)
      const a = s * 0.13 + 0.05 * pace
      turn(tendril.bones[k], -sin * a + c * 0.05 + 0.1 * pace, 0, cos * a)
    }
  }
  if (rig.bell >= 0) {
    // A slow pulse: squeeze in, ease out
    const p = Math.sin(time * 1.5)
    const squeeze = 0.045 * rig.pulse * Math.max(-0.4, p)
    bones[rig.bell].scale.set(1 - squeeze, 1 + squeeze * 1.1, 1 - squeeze)
  }
  for (const oar of rig.oars) {
    const { swing, hold, lag, grow } = oar
    const last = Math.max(1, oar.bones.length - 1)
    const beat = stride * 0.4 * oar.rate + oar.phase
    const reach = mix(oar.idle, 1, pace)
    for (let k = 0; k < oar.bones.length; k++) {
      const a = reach * mix(1, grow, k / last)
      const s = Math.sin(beat - k * lag) * a
      const c = Math.cos(beat - k * lag) * a
      turn(
        oar.bones[k],
        hold[0] + swing[0] * s + oar.turn[0] * c,
        hold[1] + swing[1] * s + oar.turn[1] * c,
        hold[2] + swing[2] * s + oar.turn[2] * c
      )
    }
  }
  for (const shard of rig.orbit) {
    const a = shard.phase + time * 0.35
    const at = shard.bone * 3
    const r =
      Math.hypot(rest[at], rest[at + 2]) * (1 + 0.05 * Math.sin(time * 0.9 + shard.phase * 3))
    bones[shard.bone].position.set(
      Math.sin(a) * r,
      rest[at + 1] + Math.sin(time * 1.1 + shard.phase * 2) * 0.05 * size,
      Math.cos(a) * r
    )
    _q.setFromAxisAngle(_up, time * 0.6 + shard.phase)
    _r.setFromAxisAngle(_axis.set(1, 0, 0), Math.sin(time * 0.7 + shard.phase) * 0.25)
    bones[shard.bone].quaternion.multiplyQuaternions(_q, _r)
  }
}

/**
 * Walk one leg. The foot slides back along the ground for a bit over half the stride, then lifts
 * and swings forward; hip and knee are solved so the foot is where it should be.
 */
function poseLeg(
  model: CreatureModel,
  leg: LegRig,
  stride: number,
  pace: number,
  rise: number
): void {
  const { bones } = model
  const [root, knee, ankle, ball] = leg.joints
  const p = (((stride / TAU + leg.phase) % 1) + 1) % 1
  const grounded = 0.58
  const drop = root[1] - ball[1]
  const step = 0.3 * drop * pace
  let forward: number
  let lift = 0
  if (p < grounded) forward = mix(step, -step, p / grounded)
  else {
    const t = (p - grounded) / (1 - grounded)
    forward = mix(-step, step, smoothstep(0, 1, t))
    lift = Math.sin(t * Math.PI)
  }
  // How far the foot rolls: heel up as it leaves, toes up as it lands
  const push = p < grounded ? smoothstep(0.32, grounded, p) : 1 - smoothstep(grounded, 0.8, p)
  const roll = pace * (0.55 * push + 0.25 * lift)
  // The body has risen, so in its own frame the ground has dropped
  const footY = ball[1] - rise + lift * 0.17 * drop * pace
  const footZ = ball[2] + forward

  // The shank tips forward with the roll, carrying the ankle
  const sy = ankle[1] - ball[1]
  const sz = ankle[2] - ball[2]
  const c = Math.cos(roll)
  const s = Math.sin(roll)
  const ankleY = footY + sy * c - sz * s
  const ankleZ = footZ + sy * s + sz * c

  // Two bones from hip to ankle, bending the way the leg already bends
  const a = Math.hypot(knee[1] - root[1], knee[2] - root[2])
  const b = Math.hypot(ankle[1] - knee[1], ankle[2] - knee[2])
  const dy = ankleY - root[1]
  const dz = ankleZ - root[2]
  const d = clamp(Math.hypot(dy, dz), Math.abs(a - b) * 1.02 + 1e-4, (a + b) * 0.998)
  const bend = Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1))
  const cross =
    (ankle[1] - root[1]) * (knee[2] - root[2]) - (ankle[2] - root[2]) * (knee[1] - root[1])
  const toward = Math.atan2(dz, dy)
  const upper = toward + (cross > 0 ? bend : -bend)
  const kneeY = root[1] + Math.cos(upper) * a
  const kneeZ = root[2] + Math.sin(upper) * a
  const lower = Math.atan2(ankleZ - kneeZ, ankleY - kneeY)

  // Turn each bone from its resting direction; a turn around x takes y toward z
  const restUpper = Math.atan2(knee[2] - root[2], knee[1] - root[1])
  const restLower = Math.atan2(ankle[2] - knee[2], ankle[1] - knee[1])
  const turnUpper = upper - restUpper
  const turnLower = lower - restLower
  bones[leg.bones[0]].rotation.set(turnUpper, 0, 0)
  bones[leg.bones[1]].rotation.set(turnLower - turnUpper, 0, 0)
  bones[leg.bones[2]].rotation.set(roll - turnLower, 0, 0)
  // Toes stay flat on the ground, and droop as the foot swings
  bones[leg.bones[3]].rotation.set(-roll + 0.45 * lift * pace, 0, 0)
}
