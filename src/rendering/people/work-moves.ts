/**
 * What employees do at work, written as stances in the same way as the movements in
 * rendering/models/person/moves.ts, on top of which they build. A person faces +z; what they work
 * on is in front of them.
 */

import { MOVES } from '@rendering/models/person'
import type { Move, MoveInput } from '@rendering/models/person/moves'
import type { HandStance, Stance } from '@rendering/models/person/stance'
import type { Act } from '@systems/staff/crew/worker'

export interface WorkInput extends MoveInput {
  /** Seconds into the act. */
  act: number
  /** Height of the back of the creature they are with, at the design height. */
  back: number
}
type WorkMove = (out: Stance, input: WorkInput) => void
type P = [number, number, number]

const ease = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t

function place(hand: HandStance, at: P, point: P, thumb: P, curl: number, elbow: P): void {
  hand.at = at
  hand.point = point
  hand.thumb = thumb
  hand.curl = curl
  hand.elbow = elbow
}

/** An arm hanging with something heavy in the hand. Side 1 is `right`, -1 `left`. */
function hang(out: Stance, side: 1 | -1, { measures: m }: MoveInput, swing = 0): void {
  place(
    side > 0 ? out.right : out.left,
    [(m.shoulder[0] + 0.1) * side, 0.875, 0.03 + 0.05 * swing],
    [0.04 * side, -1, 0.05],
    [-0.1 * side, 0.05, 1],
    0.95,
    [0.4 * side, 0, -1]
  )
}

/** Below this a creature is looked after from one knee. */
export const KNEEL_BELOW = 0.78

/** By a creature: standing and bending to a tall one, or down on one knee by a low one. */
function beside(out: Stance, input: WorkInput): void {
  if (input.back < KNEEL_BELOW) {
    MOVES.tend(out, input)
    return
  }
  MOVES.stand(out, input)
  const bend = Math.max(0, 1.2 - input.back)
  out.spine[0] += 0.08 + 0.4 * bend
  out.chest[0] += 0.05 + 0.25 * bend
  out.hips[2] -= 0.02 + 0.08 * bend
}

/** Where a hand rests on that creature's side. */
const touch = (input: WorkInput) => Math.min(1.32, Math.max(0.3, input.back - 0.07))

const walkWith =
  (carrying: boolean): Move =>
  (out, input) => {
    MOVES.walk(out, input)
    if (carrying) {
      hang(out, 1, input, Math.sin(input.stride))
      out.chest[2] -= 0.04
    }
  }

/** Seconds a full pail takes to lift, empty and lower again. */
export const POUR_S = 5
/** How far the pail is tipped, 0 to 1, `t` seconds in. */
export const pourTilt = (t: number) => ease(0.9, 1.9, t) * (1 - ease(3.7, 4.4, t))
const POUR_FROM: P = [0.3, 0.6, 0.12]
/** The middle of the pail while it is being emptied, in the person's own space. */
export function pailAt(t: number): P {
  const up = ease(0, 0.9, t) * (1 - ease(4.2, POUR_S, t))
  const shake = 0.012 * Math.sin(t * 19) * ease(2.4, 2.7, t) * (1 - ease(3.4, 3.7, t))
  return [
    mix(POUR_FROM[0], 0, up),
    mix(POUR_FROM[1], 0.92, up) + shake,
    mix(POUR_FROM[2], 0.47, up),
  ]
}
const pour: WorkMove = (out, input) => {
  MOVES.stand(out, input)
  const t = input.act
  const tilt = pourTilt(t)
  const [x, y, z] = pailAt(t)
  out.spine[0] += 0.1 + 0.16 * tilt
  out.chest[0] += 0.08 * tilt
  out.hips[2] -= 0.05 * tilt
  // One hand on the rim, the other under the foot of it, which comes up as it tips
  place(
    out.right,
    [x + 0.17, y + 0.06, z - 0.03],
    [-0.5, 0.1, 0.8],
    [-0.2, 1, 0],
    0.75,
    [1, -0.5, -0.5]
  )
  place(
    out.left,
    [x - 0.09, y - 0.17 + 0.17 * tilt, z - 0.05 - 0.19 * tilt],
    [0.3, 0.15, 0.95],
    [-1, 0.2, 0.1],
    0.2,
    [-1, -0.6, -0.4]
  )
}

/** Seconds for one reach into the bin and back to the basket. */
export const GATHER_S = 2
/** 1 with the hand down in the bin, 0 with it at the basket. */
export const gatherReach = (t: number) => {
  const at = (t % GATHER_S) / GATHER_S
  return ease(0, 0.35, at) * (1 - ease(0.45, 0.85, at))
}
const gather: WorkMove = (out, input) => {
  MOVES.stand(out, input)
  const down = gatherReach(input.act)
  out.spine[0] += 0.12 + 0.34 * down
  out.spine[1] += -0.28 * (1 - down)
  out.chest[0] += 0.05 + 0.2 * down
  out.hips[2] -= 0.05 + 0.06 * down
  out.head[0] += 0.12
  place(
    out.right,
    [mix(-0.1, 0.1, down), mix(1.02, 0.74, down), mix(0.33, 0.56, down)],
    [-0.35 * (1 - down), -0.8, 0.65],
    [-1, 0, -0.1],
    0.55,
    [1, 0.2, -0.5]
  )
  // The basket is held against the hip on the other arm
  place(out.left, [-0.3, 0.98, 0.27], [0.5, -0.1, 0.8], [0.2, 1, 0.1], 0.6, [-1, -0.4, -0.5])
}

/** Long strokes along the creature's side, which runs across in front of them. */
const brush: WorkMove = (out, input) => {
  beside(out, input)
  const at = (input.act % 1.9) / 1.9
  const stroke = ease(0, 0.68, at) - ease(0.7, 1, at)
  const lift = Math.sin(Math.PI * ease(0.7, 1, at)) * 0.07
  const x = mix(0.3, -0.12, stroke)
  out.spine[1] += -0.16 * (stroke - 0.4)
  place(
    out.right,
    [x, touch(input) + 0.05 + lift, 0.52 - lift * 0.6],
    [-0.25, 0.1, 0.95],
    [-1, 0.1, -0.25],
    0.5,
    [1, -0.3, -0.4]
  )
  steady(out, input)
}

/** The other hand resting on the creature. */
function steady(out: Stance, input: WorkInput): void {
  place(
    out.left,
    [-0.24, touch(input) + 0.03, 0.46],
    [0.1, 0, 1],
    [1, 0.1, 0],
    0.12,
    [-1, -0.4, -0.3]
  )
}

/** Small strokes of an open hand. */
const pat: WorkMove = (out, input) => {
  beside(out, input)
  const s = Math.sin(input.act * 3.6)
  place(
    out.right,
    [0.1 + 0.09 * s, touch(input) + 0.045 + 0.012 * Math.cos(input.act * 7.2), 0.5],
    [-0.15, 0.05, 1],
    [-1, 0.1, -0.1],
    0.1,
    [1, -0.3, -0.4]
  )
  hang(out, -1, input)
}

/** Head tipped, holding the end of a stethoscope to the creature's ribs in one place, then on. */
const listen: WorkMove = (out, input) => {
  beside(out, input)
  const spot = Math.floor(input.act / 2.6)
  const t = input.act / 2.6 - spot
  const from = ((spot * 0.37) % 1) * 0.24
  const to = (((spot + 1) * 0.37) % 1) * 0.24
  const x = mix(from, to, ease(0.82, 1, t))
  out.head[2] += 0.16
  out.head[0] += 0.1
  place(
    out.right,
    [x, touch(input) - 0.04, 0.5 - 0.05 * Math.sin(Math.PI * ease(0.8, 1, t))],
    [-0.2, -0.05, 1],
    [-0.6, 0.9, 0],
    0.55,
    [1, -0.5, -0.4]
  )
  steady(out, input)
}

/** Arms out, palms up, every few seconds. */
const shrug: WorkMove = (out, input) => {
  MOVES.stand(out, input)
  const t = input.act % 4.5
  const up = ease(0.2, 0.6, t) * (1 - ease(2, 2.6, t))
  if (up <= 0) return
  out.head[2] += 0.16 * up
  out.chest[0] -= 0.05 * up
  for (const side of [1, -1] as const) {
    const hand = side > 0 ? out.right : out.left
    const [x, y, z] = hand.at
    place(
      hand,
      [mix(x, 0.42 * side, up), mix(y, 1.1, up), mix(z, 0.2, up)],
      [mix(-0.05, 0.75, up) * side, mix(-1, 0.12, up), mix(0.14, 0.6, up)],
      [mix(-0.35, 0.5, up) * side, 0.1, mix(1, -0.7, up)],
      mix(0.34, 0.08, up),
      [0.5 * side, -1, -0.5]
    )
  }
}

/** Over a fence: hands on the top rail and high steps. */
const climb: WorkMove = (out, input) => {
  MOVES.walk(out, input)
  out.spine[0] += 0.22
  for (const [foot, turn] of [
    [out.rightFoot, 0],
    [out.leftFoot, Math.PI],
  ] as const) {
    foot.at[1] += 0.24 * Math.max(0, Math.sin(input.stride + turn))
    foot.at[2] *= 0.7
  }
  for (const side of [1, -1] as const) {
    place(
      side > 0 ? out.right : out.left,
      [0.24 * side, 0.92, 0.36],
      [-0.1 * side, -0.3, 1],
      [-side, 0.1, 0],
      0.8,
      [side, 0, -0.6]
    )
  }
}

/** Nothing to do: standing easy, now and then with a wave or a look at the notes. */
const rest: WorkMove = (out, input) => MOVES.stand(out, input)

export const WORK_MOVES: Record<Act, WorkMove> = {
  walk: walkWith(false),
  climb,
  pour,
  gather,
  pat,
  brush,
  listen,
  rest,
  shrug,
}
/** Walking with a pail or a bag. */
export const walkLaden = walkWith(true)
/** Standing with it. */
export const restLaden: WorkMove = (out, input) => {
  MOVES.stand(out, input)
  hang(out, 1, input)
}
