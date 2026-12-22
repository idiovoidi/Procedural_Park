/**
 * Wings, built the way real ones are: an arm with shoulder, elbow and wrist, then either long
 * fingers with skin stretched between them, or rows of overlapping feathers.
 */

import { stretch } from '@systems/creatures/genome/stretch'
import type { Blueprint } from './blueprint'
import { hsl, skinPaint } from './coat'
import { mixColour } from './head'
import { type Pull, type Surface, sheet, tube } from './surface'
import { feather } from './tail'
import { addScaled, clamp, curveAt, mix, mix3, normalize, sub, type V3 } from './vec'

export type WingPlan = {
  parent: number
  /** The front pair's shoulder, on the right. */
  root: V3
  /** Distance between pairs, front to back. */
  row: number
}

export function growWings(print: Blueprint, plan: WingPlan): void {
  const pairs = print.anatomy.wingCount / 2
  if (pairs < 1) return
  const rand = print.roll('wings')
  const flies = print.anatomy.locomotion === 'fly'
  const base =
    (flies ? 0.92 : 0.6) * stretch('wing', print.anatomy.genes.wing) * mix(0.92, 1.12, rand())
  const chord = mix(0.85, 1.15, rand())
  for (let row = 0; row < pairs; row++) {
    const span = base * 0.78 ** row
    const root: V3 = [plan.root[0], plan.root[1] - 0.03 * row, plan.root[2] - plan.row * row]
    growPair(print, plan.parent, root, span, chord, row)
  }
}

function growPair(
  print: Blueprint,
  parent: number,
  root: V3,
  span: number,
  chord: number,
  row: number
): void {
  const type = print.anatomy.wingType
  const feathered = type === 'feather'
  // The arm folds in a shallow Z: elbow back, wrist forward, hand out
  const elbow: V3 = [root[0] + 0.26 * span, root[1] + 0.13 * span, root[2] - 0.1 * span]
  const wrist: V3 = [root[0] + 0.52 * span, root[1] + 0.2 * span, root[2] + 0.1 * span]
  const tip: V3 = [
    root[0] + (feathered ? 0.7 : 0.6) * span,
    root[1] + 0.21 * span,
    root[2] + 0.04 * span,
  ]
  const upper = print.pair(parent, root)
  const lower = print.pair(upper, elbow)
  const hand = print.pair(lower, wrist)
  for (const s of [0, 1] as const) {
    print.rig.wings.push({
      bones: [upper[s], lower[s], hand[s]],
      side: s === 0 ? 1 : -1,
      row,
      beat: print.anatomy.locomotion === 'fly' ? 0.55 : 0.12,
    })
  }
  const r = 0.05 * Math.sqrt(span)
  // The shoulder is part of the body's skin, so the arm grows out of the back
  print.add({
    a: [root[0] * 0.75, root[1] - 0.02, root[2]],
    b: addScaled(root, sub(elbow, root), 0.4),
    ra: [r * 1.5, r * 1.25],
    rb: [r * 0.62, r * 0.62],
    up: [0, 0, 1],
    k: 0.08,
    bone: upper[0],
    twin: upper[1],
    tag: 'limb',
    flow: [0.8, 0.9],
  })

  print.finish((out) => {
    for (const s of [0, 1] as const) {
      const m = s === 0 ? 1 : -1
      const flip = (p: V3): V3 => [p[0] * m, p[1], p[2]]
      const bones = [upper[s], lower[s], hand[s]]
      const chain = [
        { bone: bones[0], from: 0 },
        { bone: bones[1], from: 0.4 },
        { bone: bones[2], from: 0.8 },
      ]
      tube(out, {
        points: [addScaled(root, sub(elbow, root), 0.08), elbow, wrist, tip].map(flip),
        radius: (t) => [
          r * mix(0.78, 0.26, t) * (t > 0.97 ? 0.1 : 1),
          r * mix(0.84, 0.28, t) * (t > 0.97 ? 0.1 : 1),
        ],
        rings: 14,
        sides: 7,
        chain,
        paint: (t, _a, _p, n) =>
          skinPaint(
            print.coat,
            { up: n[1], far: t * 0.5, fold: 0, face: 0, grain: print.grain, flow: 0.9 + t * span },
            print.gloss
          ),
      })
      if (feathered) finishFeathers(print, out, { root, elbow, wrist, tip }, span, chord, m, bones)
      else finishMembrane(print, out, { root, elbow, wrist, tip }, span, chord, m, bones, r)
    }
  })
}

type Arm = { root: V3; elbow: V3; wrist: V3; tip: V3 }

function finishFeathers(
  print: Blueprint,
  out: Surface,
  arm: Arm,
  span: number,
  chord: number,
  m: number,
  bones: readonly number[]
): void {
  const flip = (p: V3): V3 => [p[0] * m, p[1], p[2]]
  const line = [arm.root, arm.elbow, arm.wrist, arm.tip]
  const up: V3 = normalize([-0.25 * m, 1, 0])
  // Two layers: long flight feathers, then shorter ones covering their roots
  const layers = [
    { count: 17, long: 0.62, wide: 0.05, shade: 1, lift: 0 },
    { count: 13, long: 0.34, wide: 0.05, shade: 0.86, lift: 0.012 },
    { count: 11, long: 0.18, wide: 0.045, shade: 0.76, lift: 0.022 },
  ]
  for (const [index, layer] of layers.entries()) {
    for (let i = 0; i < layer.count; i++) {
      const t = i / (layer.count - 1)
      const at = curveAt(line, mix(0.06, 1, t))
      // Fanned from straight back at the body to nearly straight out at the tip
      const fan = clamp((t - 0.45) / 0.55)
      const angle = mix(0.12, 1.28, fan ** 1.3)
      const direction = normalize([m * Math.sin(angle), 0.1 * fan - 0.05, -Math.cos(angle)])
      const long =
        layer.long *
        span *
        chord *
        (index === 0 ? mix(0.72, 1.12, Math.sin(Math.min(1, t * 1.15) * 1.57)) : 1)
      const bone = t < 0.4 ? bones[0] : t < 0.72 ? bones[1] : bones[2]
      feather(
        print,
        out,
        flip(at),
        direction,
        up,
        long,
        layer.wide * span * mix(1.15, 0.8, t),
        bone,
        layer.shade * (0.93 + 0.1 * (i % 2)),
        layer.lift * span + 0.0025 * i * (index === 0 ? 1 : 0),
        0.1
      )
    }
  }
}

function finishMembrane(
  print: Blueprint,
  out: Surface,
  arm: Arm,
  span: number,
  chord: number,
  m: number,
  bones: readonly number[],
  r: number
): void {
  const { coat, anatomy } = print
  const energy = anatomy.wingType === 'energy'
  const glassy = anatomy.wingType === 'crystal'
  const { root, wrist } = arm
  // Fingers fan from the wrist: the first reaches out, the last runs back toward the body
  const count = 4
  const tips: V3[] = []
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1)
    const angle = mix(1.42, 0.12, t ** 0.9)
    const reach = span * mix(0.92, 0.7 * chord, t ** 0.8)
    tips.push([
      wrist[0] + Math.sin(angle) * reach,
      wrist[1] + mix(0.02, -0.12, t) * span,
      wrist[2] - Math.cos(angle) * reach,
    ])
  }
  const hip: V3 = [root[0] * 0.8, root[1] - 0.05 * span, root[2] - 0.52 * span * chord]
  const flip = (p: V3): V3 => [p[0] * m, p[1], p[2]]
  const finger = (i: number, u: number): V3 => {
    // Fingers bow like drawn canes
    const p = mix3(wrist, tips[i], u)
    return [p[0], p[1] + 0.075 * span * Math.sin(u * Math.PI) * (1 - 0.2 * i), p[2]]
  }
  for (let i = 0; i < count; i++) {
    tube(out, {
      points: [0, 0.33, 0.66, 1].map((u) => flip(finger(i, u))),
      radius: (t) => [r * 0.27 * (1 - t) ** 0.6 + 0.001, r * 0.27 * (1 - t) ** 0.6 + 0.001],
      rings: 8,
      sides: 5,
      chain: [{ bone: bones[2], from: 0 }],
      paint: (t, _a, _p, n) =>
        skinPaint(
          coat,
          { up: n[1], far: 0.5 + 0.4 * t, fold: 0, face: 0, grain: 0.3, flow: 0 },
          print.gloss
        ),
    })
  }

  // Skin between neighbours: each panel sags and its trailing edge is a scoop
  const colour = energy
    ? coat.accent
    : glassy
      ? coat.crystal.tip
      : mixColour(coat.accent, coat.bare, 0.35)
  const edge = energy
    ? hsl(anatomy.baseHue + 0.05, 0.6, 0.85)
    : glassy
      ? coat.crystal.root
      : coat.points
  const panel = (
    a: (u: number) => V3,
    b: (u: number) => V3,
    pull: (u: number, v: number) => Pull,
    scoop: number
  ) => {
    sheet(out, {
      rows: 7,
      columns: 5,
      at: (u, v) => {
        const bow = Math.sin(v * Math.PI)
        const reach = u * (1 - scoop * bow * u)
        const p = mix3(a(reach), b(reach), v)
        return flip([p[0], p[1] - 0.05 * span * bow * Math.sin(u * 2.4), p[2]])
      },
      pull,
      paint: (u, v) => {
        const vein = Math.max(0, Math.cos(v * Math.PI * 2)) * 0.25 + 0.5 * u * u
        const color = mixColour(colour, edge, clamp(vein * (energy ? 1.1 : 0.8)))
        return {
          color,
          gloss: glassy ? 0.8 : 0.25,
          grain: 0.35,
          pattern: energy || glassy ? 0 : 0.25,
          flow: u,
        }
      },
    })
  }
  for (let i = 0; i < count - 1; i++) {
    panel(
      (u) => finger(i, u),
      (u) => finger(i + 1, u),
      () => [[bones[2], 1]],
      0.2
    )
  }
  // From the last finger to the body, behind the arm
  const armLine = [root, arm.elbow, wrist]
  sheet(out, {
    rows: 7,
    columns: 6,
    at: (u, v) => {
      // v runs from the body to the wrist
      const lead = curveAt(armLine, v)
      const trail = mix3(hip, tips[count - 1], v)
      const bow = Math.sin(v * Math.PI)
      const p = mix3(lead, trail, u * (1 - 0.16 * bow * u))
      return flip([p[0], p[1] - 0.045 * span * bow * Math.sin(u * 2.4), p[2]])
    },
    pull: (_u, v) => {
      if (v < 0.5)
        return [
          [bones[0], 1 - v],
          [bones[1], v],
        ]
      return [
        [bones[1], 1.5 - v],
        [bones[2], v - 0.5],
      ]
    },
    paint: (u, v) => ({
      color: mixColour(mixColour(colour, coat.body, 0.6 * (1 - v)), edge, 0.5 * u * u),
      gloss: glassy ? 0.8 : 0.25,
      grain: 0.35,
      pattern: energy || glassy ? 0 : 0.25,
      flow: u,
    }),
  })
}

/** A bird's wings folded against its sides: layers of feathers lying back along the flank. */
export function growFoldedWings(
  print: Blueprint,
  plan: { parent: number; root: V3; length: number; back: V3 }
): void {
  const { root, length: L } = plan
  const back = normalize(plan.back)
  const pair = print.pair(plan.parent, root)
  for (const s of [0, 1] as const) {
    print.rig.wings.push({
      bones: [pair[s], pair[s], pair[s]],
      side: s === 0 ? 1 : -1,
      row: 0,
      beat: 0.05,
    })
  }
  // The folded arm swells the shoulder
  print.add({
    a: root,
    b: addScaled(root, back, L * 0.42),
    ra: [L * 0.1, L * 0.17],
    rb: [L * 0.05, L * 0.12],
    k: 0.09,
    bone: pair[0],
    twin: pair[1],
    tag: 'trunk',
    flow: [0.8, 0.5],
  })
  print.finish((out, skin) => {
    const down: V3 = normalize([0, -Math.abs(back[2]), back[1]])
    // Rows run from the shoulder back: small feathers the colour of the body first, each row
    // longer and nearer the wing's own colour, and every row lies over the one behind it
    const rows = 7
    for (const s of [0, 1] as const) {
      const m = s === 0 ? 1 : -1
      for (let r = rows - 1; r >= 0; r--) {
        const t = r / (rows - 1)
        const count = r === rows - 1 ? 7 : 6
        for (let i = 0; i < count; i++) {
          const v = (i + (r % 2) * 0.5) / (count - 0.5)
          // The wing's front edge is round, so its first rows curve
          const at = mix(-0.08, 0.42, t) - 0.12 * Math.cos((v - 0.4) * 2.6) * (1 - t)
          const across = mix(-0.17, 0.26, v) * mix(0.72, 1, Math.sin(Math.min(1, t + 0.35) * 1.57))
          const inside = addScaled(addScaled([0, root[1], root[2]], back, at * L), down, across * L)
          const spot = skin.cast(inside, [m, 0, 0])
          if (!spot) continue
          const flat = back[0] * spot.n[0] + back[1] * spot.n[1] + back[2] * spot.n[2]
          const lie = normalize(
            addScaled(addScaled(back, down, mix(0.16, -0.12, v)), spot.n, -flat * 0.85)
          )
          const long = L * (r === rows - 1 ? mix(0.82, 0.55, v) : mix(0.17, 0.42, t ** 1.2))
          feather(
            print,
            out,
            addScaled(spot.p, spot.n, -0.003),
            lie,
            spot.n,
            long,
            L * mix(0.052, 0.062, t),
            pair[s],
            mix(1.02, 0.9, (i % 2) * 0.6 + 0.4 * v),
            0.003 + 0.0045 * (rows - r) + 0.0012 * (count - i),
            0.05,
            mix(0.1, 1, t)
          )
        }
      }
    }
  })
}
