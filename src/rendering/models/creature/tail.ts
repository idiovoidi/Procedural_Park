/** Tails: a base that belongs to the body's own skin, then a tapering tube of bones to the tip. */

import type { Blueprint } from './blueprint'
import { skinPaint } from './coat'
import { mixColour } from './head'
import { type Chain, crystal, sheet, tube } from './surface'
import {
  addScaled,
  cross,
  curveAt,
  mix,
  normalize,
  rampAt,
  rotate,
  scale,
  smoothstep,
  sub,
  type V3,
} from './vec'

export type TailPlan = {
  parent: number
  root: V3
  /** Which way the root points, in the fore-and-aft plane. */
  direction: V3
  length: number
  /** Half width and half height at the root. */
  girth: readonly [number, number]
  /** How the tip curls: positive sweeps it up. */
  lift: number
  flow: number
  /** Lowest the tail may hang. */
  floor: number
}

export function growTails(print: Blueprint, plan: TailPlan): void {
  const { anatomy } = print
  const twin = anatomy.tailCount === 2
  if (anatomy.tailCount === 0) return
  const { root, direction, length, girth, lift, floor } = plan
  const d = normalize(direction)
  // An S: out along the root, sagging, then lifting at the tip
  const raw: V3[] = [
    addScaled(root, d, -girth[0] * 0.6),
    addScaled(root, d, length * 0.2),
    [0, root[1] + (d[1] * 0.42 - 0.1) * length, root[2] + d[2] * 0.48 * length],
    [0, root[1] + (d[1] * 0.45 - 0.14 + lift * 0.12) * length, root[2] + d[2] * 0.76 * length],
    [0, root[1] + (d[1] * 0.4 - 0.08 + lift * 0.42) * length, root[2] + d[2] * 0.95 * length],
  ]
  const points = raw.map((p): V3 => [0, Math.max(floor, p[1]), p[2]])
  const type = anatomy.tailType
  const bushy = type === 'fur' && anatomy.furTufts
  const profile = {
    fur: bushy ? [1, 0.8, 1.05, 1.1, 0.7, 0] : [1, 0.62, 0.48, 0.42, 0.36, 0],
    scale: [1, 0.78, 0.55, 0.36, 0.2, 0],
    energy: [1, 0.72, 0.55, 0.42, 0.24, 0],
    crystal: [1, 0.76, 0.58, 0.44, 0.34, 0.1],
    feather: [1, 0.72, 0.5, 0.36, 0.28, 0.2],
  }[type]
  const radius = (t: number): readonly [number, number] => {
    // Rounds off over the last stretch instead of ending in a needle
    const k = rampAt(profile, t) + 0.12 * Math.sqrt(Math.max(0, 1 - t))
    return [Math.max(0.0008, girth[0] * k), Math.max(0.0008, girth[1] * k)]
  }

  // The base melts into the rump; the tube rises out of it at a slant too shallow to see
  const reach = curveAt(points, 0.36)
  const [w0, h0] = radius(0.05)
  const [w1, h1] = radius(0.36)
  const sway = twin ? 0.16 : 0
  print.add({
    a: [twin ? girth[0] * 0.7 : 0, points[0][1], points[0][2]],
    b: [twin ? sway * length * 0.36 + girth[0] * 0.7 : 0, reach[1], reach[2]],
    ra: [w0 * 1.02, h0 * 1.02],
    rb: [w1 * 0.55, h1 * 0.55],
    k: 0.13,
    bone: plan.parent,
    tag: 'tail',
    flow: [plan.flow, plan.flow + length * 0.3],
  })

  const count = 6
  for (const side of twin ? [1, -1] : [0]) {
    const at = (t: number): V3 => {
      const p = curveAt(points, t)
      return [side * (girth[0] * 0.7 + sway * t * length), p[1], p[2]]
    }
    const bones: number[] = []
    const chain: Array<{ bone: number; from: number }> = []
    let parent = plan.parent
    for (let i = 0; i < count; i++) {
      const from = 0.04 + (i / count) * 0.94
      parent = print.bone(parent, at(from))
      bones.push(parent)
      chain.push({ bone: parent, from })
    }
    print.rig.tails.push(bones)
    chain.unshift({ bone: plan.parent, from: 0 })
    const curve = Array.from({ length: 9 }, (_, i) => at(i / 8))
    const scaly = anatomy.hasScales && anatomy.bodyPlan !== 'hexapod'
    print.finish((out) => {
      tube(out, {
        points: curve,
        radius,
        rings: scaly ? 30 : 22,
        sides: scaly ? 14 : 10,
        relief: scaly
          ? (p, t) => (print.relief?.scale(p) ?? 0) * smoothstep(0, 0.3, t) * (1 - t) ** 0.5
          : undefined,
        chain,
        paint: (t, _a, _p, n) =>
          skinPaint(
            print.coat,
            {
              up: n[1],
              far: mix(0, 1, t ** 1.4),
              fold: 0.25 * Math.max(0, 1 - t * 5),
              face: 0,
              grain: print.grain,
              flow: plan.flow + t * length,
            },
            print.gloss
          ),
      })
      if (type === 'feather') finishFan(print, out, at, chain, length)
      if (type === 'crystal') {
        for (const t of [0.35, 0.55, 0.75, 0.93]) {
          const p = at(t)
          const along = normalize(sub(at(Math.min(1, t + 0.05)), at(t - 0.05)))
          const up = normalize(addScaled([0, 1, 0], along, 0.8))
          crystal(
            out,
            addScaled(p, up, -0.01),
            t > 0.9 ? along : up,
            { length: (0.1 + 0.12 * t) * mix(0.8, 1.2, anatomy.genes.tail), radius: 0.026 },
            [[bones[Math.min(count - 1, Math.floor(t * count))], 1]],
            print.coat.crystal,
            t * 9
          )
        }
      }
    })
  }
}

/** A fan of long feathers at the end of a bird's tail. */
function finishFan(
  print: Blueprint,
  out: Parameters<typeof tube>[0],
  at: (t: number) => V3,
  chain: Chain,
  length: number
): void {
  const root = at(0.72)
  const back = normalize(sub(at(1), at(0.7)))
  const up: V3 = [0, back[2] === 0 ? 1 : Math.abs(back[2]), back[1]]
  const bone = chain[chain.length - 2].bone
  const count = 9
  for (let i = 0; i < count; i++) {
    const v = (i / (count - 1)) * 2 - 1
    const direction = rotate(back, normalize(up), v * 0.62)
    const long =
      length * mix(0.62, 0.86, 1 - Math.abs(v)) * mix(0.8, 1.25, print.anatomy.genes.tail)
    feather(
      print,
      out,
      root,
      direction,
      normalize(up),
      long,
      length * 0.075,
      bone,
      0.6 + 0.4 * Math.abs(v),
      -Math.abs(v) * 0.012
    )
  }
}

/** One feather: a long blade folded along its shaft, rounded at the end, darker toward the tip. */
export function feather(
  print: Blueprint,
  out: Parameters<typeof tube>[0],
  root: V3,
  direction: V3,
  up: V3,
  long: number,
  wide: number,
  bone: number,
  shade: number,
  lift: number,
  droop = 0.12,
  /** 0 the body's colour, 1 the wing's own. */
  dressed = 1
): void {
  const side = normalize(cross(up, direction))
  const { accent, back, body, points, pattern } = print.coat
  const barred = print.anatomy.pattern !== 'solid' && print.anatomy.pattern !== 'gradient'
  sheet(out, {
    rows: 4,
    columns: 2,
    at: (e, v) => {
      // Closer steps toward the rounded end
      const u = 1 - (1 - e) ** 1.5
      const across = v * 2 - 1
      const breadth =
        wide *
        (0.35 + 0.65 * Math.sin(Math.min(1, u * 1.7) * 1.57)) *
        (u > 0.82 ? Math.sqrt(Math.max(0.02, 1 - ((u - 0.82) / 0.18) ** 2)) : 1)
      let p = addScaled(root, direction, u * long)
      p = addScaled(p, side, across * breadth)
      return addScaled(p, up, lift + 0.18 * wide * (1 - Math.abs(across)) - droop * long * u * u)
    },
    pull: () => [[bone, 1]],
    paint: (e, v) => {
      const u = 1 - (1 - e) ** 1.5
      const worn = mixColour(mixColour(body, accent, 0.65), points, u > 0.85 ? 0.6 : 0.1 + 0.2 * u)
      let color = mixColour(mixColour(body, back, 0.4 * u), worn, dressed)
      if (barred && e > 0.4 && e < 0.6) color = mixColour(color, pattern, 0.55 * dressed)
      return { color: scale(color, shade * (v === 0.5 ? 0.8 : 1)), grain: 0.25, gloss: 0.05 }
    },
  })
}
