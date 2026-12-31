/** Building blocks the sea creatures share: tapering arms, paddles, and colour that glows. */

import type { Blueprint, OarRig } from '../blueprint'
import { skinPaint } from '../coat'
import type { FleshTag } from '../field'
import { mixColour } from '../head'
import { ball, type Paint, type Surface, tube } from '../surface'
import { clamp, curveAt, mix, scale, smoothstep, sub, type V3 } from '../vec'

export const mirror = (p: V3, side: number): V3 => (side < 0 ? [-p[0], p[1], p[2]] : p)

export type Stroke = Omit<OarRig, 'bones'>
const STILL: Stroke = {
  swing: [0, 0, 0],
  turn: [0, 0, 0],
  hold: [0, 0, 0],
  rate: 1,
  phase: 0,
  lag: 0.7,
  grow: 1.6,
  idle: 0.6,
}
export const stroke = (some: Partial<Stroke>): Stroke => ({ ...STILL, ...some })

/** Have a line of bones swing, its mirror image the other way round. */
export function addOar(print: Blueprint, bones: readonly number[], side: number, how: Stroke) {
  const flip = (v: V3): V3 => (side < 0 ? [v[0], -v[1], -v[2]] : v)
  print.rig.oars.push({
    ...how,
    bones,
    swing: flip(how.swing),
    turn: flip(how.turn),
    hold: flip(how.hold),
  })
}

export type ArmPlan = {
  /** The bones it hangs from: right and left, or one in the middle. */
  parents: number | readonly [number, number]
  /** Centre line on the right side, root first. */
  points: readonly V3[]
  /** Half width and half height along it. */
  radius: (t: number) => readonly [number, number]
  joints: number
  /** This far along it is one skin with the body; past that it is swept, thin enough to curl. */
  melt: number
  k?: number
  /** On the middle line of the body: one arm instead of a pair. */
  single?: boolean
  stroke: Stroke
  up?: V3
  tag?: FleshTag
  rings?: number
  sides?: number
  flow?: number
  /** Colour changes along it, `angle` running round from its upper side. */
  paint?: (t: number, angle: number, paint: Paint) => Paint
  /** How much of the usual darkening toward the tip it gets. */
  far?: number
}

/** A limb with no hard joints: an octopus arm, a squid's tentacle, a whip of a tail. */
export function growArm(print: Blueprint, plan: ArmPlan): Array<readonly number[]> {
  const { points, radius, joints, melt, single = false, up = [0, 1, 0], flow = 0.5 } = plan
  const lines: number[][] = [[], []]
  let parent = plan.parents
  for (let i = 0; i < joints; i++) {
    const at = curveAt(points, (i / joints) * 0.96)
    if (single) {
      const bone = print.bone(parent as number, at)
      lines[0].push(bone)
      parent = bone
    } else {
      const pair = print.pair(parent, at)
      lines[0].push(pair[0])
      lines[1].push(pair[1])
      parent = pair
    }
  }
  const steps = Math.max(2, Math.ceil(melt * joints * 1.5))
  for (let i = 0; i < steps; i++) {
    const t0 = (i / steps) * melt
    const t1 = ((i + 1) / steps) * melt
    const joint = Math.min(joints - 1, Math.floor(((t0 + t1) / 2 / 0.96) * joints))
    const thin = (t: number): [number, number] => {
      // Draws in at the end of the melted part, so the swept part comes out of it cleanly
      const [w, h] = radius(t)
      const ease = 1 - 0.16 * smoothstep(melt * 0.6, melt, t)
      return [w * ease, h * ease]
    }
    print.add({
      a: curveAt(points, t0),
      b: curveAt(points, t1),
      ra: thin(t0),
      rb: thin(t1),
      up,
      k: i === 0 ? (plan.k ?? 0.08) : 0.02,
      bone: lines[0][joint],
      twin: single ? undefined : lines[1][joint],
      tag: plan.tag ?? 'trunk',
      flow: [flow + t0, flow + t1],
    })
  }
  const from = melt * 0.45
  const rest = Array.from({ length: 13 }, (_, i) => curveAt(points, mix(from, 1, i / 12)))
  const sides = single ? [1] : [1, -1]
  const far = plan.far ?? 0.8
  for (const [index, side] of sides.entries()) {
    const bones = lines[index]
    addOar(print, bones, side, plan.stroke)
    print.finish((out) => {
      tube(out, {
        points: rest.map((p) => mirror(p, side)),
        radius: (u) => {
          const [w, h] = radius(mix(from, 1, u))
          // Hidden inside the skin at first
          const ease = u < 0.02 ? 0.6 : 1
          return [Math.max(0.0006, w * ease), Math.max(0.0006, h * ease)]
        },
        rings: plan.rings ?? 26,
        sides: plan.sides ?? 9,
        up,
        chain: bones.map((bone, i) => ({
          bone,
          from: clamp(((i / joints) * 0.96 - from) / (1 - from)),
        })),
        paint: (u, angle, _p, n) => {
          const t = mix(from, 1, u)
          const paint = skinPaint(
            print.coat,
            {
              up: n[1],
              far: far * smoothstep(0.3, 1, t),
              fold: 0,
              face: 0,
              grain: print.grain * (1 - t),
              flow: flow + t,
            },
            print.gloss
          )
          return plan.paint?.(t, angle, paint) ?? paint
        },
      })
    })
  }
  return single ? [lines[0]] : lines
}

export type PaddlePlan = {
  parents: number | readonly [number, number]
  root: V3
  /** Where the leading edge bends, and where it ends. */
  elbow: V3
  tip: V3
  /** Half the depth front to back, at the root, the elbow and the tip, and half the thickness. */
  chord: readonly [number, number, number]
  thick: readonly [number, number, number]
  stroke: Stroke
  k?: number
  flow?: number
  /** Radius of a rounded edge, for the widest and thinnest ones. */
  rim?: number
}

/** A flipper or a ray's wing: flat, thick at the root, part of the body's own skin. */
export function growPaddle(print: Blueprint, plan: PaddlePlan): void {
  const { root, elbow, tip, chord, thick, flow = 0.6 } = plan
  const upper = print.pair(plan.parents, root)
  const middle = print.pair(upper, elbow.map((v, i) => mix(root[i], v, 0.75)) as V3)
  const end = print.pair(middle, elbow.map((v, i) => mix(v, tip[i], 0.45)) as V3)
  const joints = [upper, middle, end]
  const line = [root, elbow, tip]
  const steps = 7
  // Rounded in front, trailing away behind
  const depth = (t: number) => Math.max(0.018, soft(chord, t) * (1 - 0.35 * t ** 6))
  for (let i = 0; i < steps; i++) {
    const t0 = i / steps
    const t1 = (i + 1) / steps
    const [bone, twin] = joints[Math.min(2, Math.floor(((t0 + t1) / 2) * 3))]
    print.add({
      a: curveAt(line, t0),
      b: curveAt(line, t1),
      ra: [depth(t0), soft(thick, t0)],
      rb: [depth(t1), soft(thick, t1)],
      caps: [0.02, i === steps - 1 ? 0.045 : 0.02],
      k: i === 0 ? (plan.k ?? 0.09) : 0.03,
      bone,
      twin,
      tag: 'trunk',
      flow: [flow - t0 * 0.3, flow - t1 * 0.3],
    })
    const { rim } = plan
    if (!rim) continue
    // A thin round bead along both edges, or the skin frays where it runs out to nothing
    for (const way of [1, -1]) {
      const edge = (t: number): V3 => {
        const p = curveAt(line, t)
        return [p[0], p[1], p[2] + way * (depth(t) - rim * 0.6)]
      }
      print.add({
        a: edge(t0),
        b: edge(t1),
        ra: [rim, rim],
        k: 0.03,
        bone,
        twin,
        tag: 'trunk',
        flow: [flow - t0 * 0.3, flow - t1 * 0.3],
      })
    }
  }
  for (const side of [0, 1] as const) {
    addOar(
      print,
      joints.map((pair) => pair[side]),
      side === 0 ? 1 : -1,
      plan.stroke
    )
  }
}

/** Three values at 0, a half and 1, joined by a smooth curve. */
export function soft([a, b, c]: readonly [number, number, number], t: number): number {
  return t < 0.5
    ? mix(a, b, smoothstep(0, 1, t * 2) * 0.5 + t)
    : mix(b, c, smoothstep(0, 1, t * 2 - 1) * 0.5 + t - 0.5)
}

/** Colour that shines by itself in the dark. */
export const shine = (color: V3, strength: number): Paint => ({ color, gloss: 1 + strength })

/** A round bead of light. */
export function bead(out: Surface, at: V3, radius: number, bone: number, color: V3, light: number) {
  ball(
    out,
    at,
    [radius, radius, radius],
    [0, 0, 1],
    [0, 1, 0],
    [[bone, 1]],
    () => shine(color, light),
    6
  )
}

/** The colour of a creature's own light: its accent, pushed bright. */
export function lightOf(print: Blueprint): V3 {
  const { accent, eye } = print.coat
  const c = mixColour(accent, eye.iris, 0.2)
  const top = Math.max(c[0], c[1], c[2], 0.05)
  return mixColour(scale(c, 0.8 / top), [0.2, 0.75, 0.8], 0.35)
}

export const between = (a: V3, b: V3, t: number): V3 => {
  const d = sub(b, a)
  return [a[0] + d[0] * t, a[1] + d[1] * t, a[2] + d[2] * t]
}
