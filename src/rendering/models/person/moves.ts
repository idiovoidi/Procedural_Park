/**
 * What people do, each written as a stance for a moment in time. Movements that work at a table
 * or counter take its height. To add one: write a function here and list it in `MOVES`.
 */

import { mix, smoothstep, type V3 } from '../creature/vec'
import type { Measures } from './skeleton'
import type { HandStance, Stance } from './stance'

export type MoveInput = {
  /** Seconds, offset per person so no two move in step. */
  time: number
  /** Radians through a walk: two pi is one step with each foot. */
  stride: number
  measures: Measures
  /** Height of whatever they work at, at the design height. */
  table: number
}
export type Move = (out: Stance, input: MoveInput) => void

const TAU = Math.PI * 2
const set = (v: V3, x: number, y: number, z: number) => {
  v[0] = x
  v[1] = y
  v[2] = z
}
/** Set a hand from the numbers for a right hand; `side` -1 mirrors them. */
const place = (
  hand: HandStance,
  side: 1 | -1,
  at: V3,
  point: V3,
  thumb: V3,
  curl: number,
  elbow: V3
) => {
  set(hand.at, at[0] * side, at[1], at[2])
  set(hand.point, point[0] * side, point[1], point[2])
  set(hand.thumb, thumb[0] * side, thumb[1], thumb[2])
  set(hand.elbow, elbow[0] * side, elbow[1], elbow[2])
  hand.curl = curl
}

/** Standing easy: breathing, and the weight drifting from one foot to the other. */
const stand: Move = (out, { time, measures: m }) => {
  const breath = Math.sin(time * 1.5)
  const shift = smoothstep(-0.5, 0.5, Math.sin(time * 0.23)) * 2 - 1
  set(out.hips, 0.017 * shift, -0.006 - 0.003 * Math.abs(shift), 0)
  set(out.hipsTurn, 0, 0.03 * shift, 0.022 * shift)
  set(out.spine, 0.015, -0.02 * shift, -0.026 * shift)
  set(out.chest, -0.012 + 0.008 * breath, -0.01 * shift, -0.006 * shift)
  set(out.head, 0.006 * breath, 0, 0.012 * shift)
  const x = m.shoulder[0] + 0.07
  for (const side of [1, -1] as const) {
    const swing = 0.012 * Math.sin(time * 0.7 + side)
    place(
      side > 0 ? out.right : out.left,
      side,
      [x + 0.004 * breath, 0.905 + 0.004 * breath, 0.055 + swing],
      [-0.05, -1, 0.14],
      [-0.35, 0.1, 1],
      0.34,
      [0.35, 0, -1]
    )
    const foot = side > 0 ? out.rightFoot : out.leftFoot
    set(foot.at, (m.ankle[0] + 0.022) * side, m.ankle[1], m.ankle[2] + (side > 0 ? 0.02 : -0.02))
    foot.pitch = 0
    foot.turn = 0.12
  }
}

/** Both hands on the counter, leaning in to talk. */
const lean: Move = (out, input) => {
  stand(out, input)
  const { time, table } = input
  const breath = Math.sin(time * 1.5)
  out.spine[0] += 0.13
  out.chest[0] += 0.07
  out.hips[2] -= 0.045
  for (const side of [1, -1] as const) {
    place(
      side > 0 ? out.right : out.left,
      side,
      [0.285, table + 0.04 + 0.002 * breath, 0.36 + (side > 0 ? 0.03 : 0)],
      [-0.3, -0.14, 1],
      [-1, 0.12, -0.2],
      0.1,
      [1, 0.1, -0.7]
    )
  }
}

/** An arm up and the hand going side to side. */
const wave: Move = (out, input) => {
  stand(out, input)
  const s = Math.sin(input.time * 8.4)
  out.chest[2] -= 0.05
  place(
    out.right,
    1,
    [0.4 + 0.055 * s, 1.545 - 0.012 * Math.abs(s), 0.17],
    [0.34 * s + 0.08, 1, 0.05],
    [-1, 0.3 * s, 0.12],
    0.06,
    [0.8, -0.9, -0.25]
  )
}

/** A cloth going round and round on the counter. */
const wipe: Move = (out, input) => {
  lean(out, input)
  const { time, table } = input
  const a = time * 4.2
  const drift = 0.13 * Math.sin(time * 0.5)
  out.spine[1] += 0.05 * Math.sin(a) - drift * 0.6
  out.spine[0] += 0.05
  place(
    out.right,
    1,
    [0.17 + drift + 0.085 * Math.cos(a), table + 0.034, 0.41 + 0.06 * Math.sin(a)],
    [-0.35, -0.1, 1],
    [-1, 0.05, -0.35],
    0.16,
    [1, 0.15, -0.5]
  )
}

/** Something small held in front and rubbed up, like an apple on a cloth. */
const polish: Move = (out, input) => {
  stand(out, input)
  const s = Math.sin(input.time * 6.5)
  out.head[0] += 0.05
  place(out.left, -1, [0.13, 1.13, 0.27], [-0.75, 0.05, 0.65], [0, 1, 0.1], 0.5, [0.9, -0.7, -0.4])
  place(
    out.right,
    1,
    [0.125 + 0.02 * s, 1.165 + 0.015 * Math.cos(input.time * 6.5), 0.29],
    [-0.9, -0.15, 0.4],
    [0, 0.8, 0.6],
    0.45,
    [1, -0.5, -0.3]
  )
}

/** Walking on the spot: move the person along by `STEP_M` for every two pi of stride. */
export const STEP_M = 1.28
const walk: Move = (out, { stride, measures: m }) => {
  const s = Math.sin(stride)
  const c = Math.cos(stride)
  set(out.hips, 0.014 * s, -0.024 + 0.014 * Math.cos(stride * 2), 0)
  set(out.hipsTurn, 0.05, -0.1 * c, 0.03 * s)
  set(out.spine, 0.045, 0.09 * c, -0.03 * s)
  set(out.chest, 0, 0.1 * c, 0)
  set(out.head, 0.012 * Math.cos(stride * 2), 0, 0)
  for (const side of [1, -1] as const) {
    // Each foot is down for a little over half its step
    const p = (((stride / TAU + (side > 0 ? 0 : 0.5)) % 1) + 1) % 1
    const DOWN = 0.58
    const foot = side > 0 ? out.rightFoot : out.leftFoot
    const reach = STEP_M * DOWN * 0.5
    let z: number
    let lift = 0
    let pitch: number
    if (p < DOWN) {
      const t = p / DOWN
      z = mix(reach, -reach, t)
      const push = smoothstep(0.62, 1, t)
      pitch = 0.62 * push - 0.3 * smoothstep(0.16, 0, t)
      lift = 0.1 * push + 0.018 * smoothstep(0.16, 0, t)
    } else {
      const t = (p - DOWN) / (1 - DOWN)
      z = mix(-reach, reach, smoothstep(0, 1, t) * 0.7 + t * 0.3)
      lift = mix(0.1, 0.018, t) + 0.05 * Math.sin(Math.PI * t)
      pitch = mix(0.62, -0.3, smoothstep(0, 0.85, t))
    }
    set(foot.at, (m.ankle[0] - 0.012) * side, m.ankle[1] + lift, m.ankle[2] + z)
    foot.pitch = pitch
    foot.turn = 0.07
    // The arm swings against its leg
    const swing = -Math.cos(stride + (side > 0 ? 0 : Math.PI)) * 0.9
    place(
      side > 0 ? out.right : out.left,
      side,
      [m.shoulder[0] + 0.065, 0.92 + 0.045 * Math.max(0, swing), 0.05 + 0.2 * swing],
      [-0.08, -1, 0.25 + 0.35 * swing],
      [-0.4, 0.2, 1],
      0.42,
      [0.3, 0, -1]
    )
  }
}

/** Arms out under a crate; the crate's middle is about [0, 1.08, 0.42]. */
const arms = (out: Stance, y: number, z: number, x: number) => {
  for (const side of [1, -1] as const) {
    place(
      side > 0 ? out.right : out.left,
      side,
      [x, y, z],
      [-0.12, 0.05, 1],
      [0.35, 1, 0],
      0.3,
      [0.7, -0.8, -0.5]
    )
  }
}
const carryStill: Move = (out, input) => {
  stand(out, input)
  out.spine[0] -= 0.06
  arms(out, 1.0, 0.33, 0.235)
}
const carryWalk: Move = (out, input) => {
  walk(out, input)
  out.spine[0] -= 0.06
  out.spine[1] *= 0.4
  out.chest[1] *= 0.4
  arms(out, 1.0 + 0.012 * Math.cos(input.stride * 2), 0.33, 0.235)
}

/** Down on one knee with a hand held out low, to feed or check a creature. */
const tend: Move = (out, input) => {
  const { time, measures: m } = input
  stand(out, input)
  set(out.hips, 0, -0.44, -0.06)
  set(out.hipsTurn, 0.12, 0, 0)
  set(out.spine, 0.26, 0, 0)
  set(out.chest, 0.1 + 0.01 * Math.sin(time * 1.5), 0.08, 0)
  set(out.leftFoot.at, -(m.ankle[0] + 0.03), m.ankle[1], 0.3)
  out.leftFoot.pitch = 0
  set(out.rightFoot.at, m.ankle[0] + 0.03, m.ankle[1] + 0.05, -0.36)
  out.rightFoot.pitch = 1.05
  const s = Math.sin(time * 2.1)
  place(
    out.right,
    1,
    [0.2, 0.66 + 0.02 * s, 0.56 + 0.02 * Math.cos(time * 1.3)],
    [-0.1, -0.1, 1],
    [1, 0.25, 0],
    0.18,
    [0.5, -1, 0]
  )
  place(out.left, -1, [0.15, 0.62, 0.3], [-0.3, -0.45, 0.8], [-1, 0.3, 0], 0.25, [1, 0, -0.4])
}

/** Long strokes with a broom held across the body. */
const sweep: Move = (out, input) => {
  stand(out, input)
  const s = Math.sin(input.time * 2.6)
  out.spine[0] += 0.16
  out.spine[1] += 0.22 * s
  out.chest[1] += 0.14 * s
  out.hipsTurn[1] += 0.1 * s
  const across = 0.12 * s
  place(
    out.right,
    1,
    [0.13 + across, 1.2, 0.3],
    [-0.8, -0.1, 0.5],
    [0.1, 1, 0.2],
    0.85,
    [1, -0.4, -0.5]
  )
  place(
    out.left,
    -1,
    [0.05 - across * 1.6, 0.93, 0.4],
    [-0.8, -0.2, 0.5],
    [0.1, 1, 0.2],
    0.85,
    [1, -0.5, -0.4]
  )
}

/** Writing on a board held in the left arm. */
const note: Move = (out, input) => {
  stand(out, input)
  const { time } = input
  out.head[0] += 0.12
  const write = Math.sin(time * 9) * smoothstep(-0.2, 0.3, Math.sin(time * 1.1))
  place(
    out.left,
    -1,
    [0.17, 1.09, 0.25],
    [-0.45, 0.1, 0.8],
    [0.25, 0.9, -0.2],
    0.4,
    [0.8, -0.9, -0.3]
  )
  place(
    out.right,
    1,
    [0.115 + 0.008 * write, 1.17 + 0.004 * Math.cos(time * 7), 0.27],
    [-0.75, -0.25, 0.6],
    [-0.3, 0.9, 0.2],
    0.55,
    [1, -0.6, -0.3]
  )
}

export const MOVES = {
  stand,
  lean,
  wave,
  wipe,
  polish,
  walk,
  carryStill,
  carryWalk,
  tend,
  sweep,
  note,
}
export type MoveName = keyof typeof MOVES
