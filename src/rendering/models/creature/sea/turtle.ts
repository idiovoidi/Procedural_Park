/** Four-flippered swimmers: sea turtles under a domed shell, and long-necked plesiosaurs. */

import type { Blueprint } from '../blueprint'
import { growHead, mixColour } from '../head'
import { oval, PLAIN_SHELL } from '../shell'
import { add, addScaled, curveAt, mix, normalize, smoothstep, type V3 } from '../vec'
import { readBuild } from '../vertebrate'
import { growArm, growPaddle, stroke } from './parts'

const FLIPPER = stroke({
  swing: [0, 0, 0.42],
  turn: [0.3, 0.1, 0],
  rate: 1,
  lag: 0.55,
  grow: 1.15,
  idle: 0.4,
})

export function growTurtle(print: Blueprint): void {
  const b = readBuild(print)
  const { genes } = print.anatomy
  const w = 0.33 * b.wide ** 0.5
  const h = 0.15 * b.tall ** 0.5
  const long = 0.45 * b.long ** 0.5
  print.step = 0.044
  print.gloss = 0.25
  const chest = print.bone(0, [0, 0, 0.1])
  print.rig.chest = chest
  print.add({
    a: [0, 0, 0.12 * long],
    ra: [w, h * 0.9],
    caps: [long * 0.9, long * 0.9],
    k: 0.03,
    bone: chest,
    tag: 'trunk',
    flow: [0.6, 0.6],
  })
  print.add({
    a: [0, 0.01, -0.3 * long],
    b: [0, 0, -0.62 * long],
    ra: [w * 0.82, h * 0.84],
    rb: [w * 0.4, h * 0.5],
    k: 0.12,
    bone: chest,
    tag: 'trunk',
    flow: [0.3, 0.1],
  })
  const spine: V3[] = [
    [0, -h * 0.15, -long * 1.02],
    [0, -h * 0.1, 0],
    [0, -h * 0.1, long * 0.98],
  ]
  print.spine = spine
  print.shells.push({
    ...PLAIN_SHELL,
    from: 0,
    to: long * 1.98,
    cover: oval(1.5, 0.22, 0.32),
    thick: 0.03,
    dome: 0.085,
    band: (long * 1.98) / 6,
    across: 5,
    hex: true,
    groove: 0.012,
    rings: 3,
    rim: 0.022,
    fade: 0.05,
  })
  const { coat } = print
  const cream = mixColour(coat.belly, [0.88, 0.82, 0.62], 0.6)
  print.tint = (_p, n, paint) => {
    const below = smoothstep(0, -0.5, n[1])
    return {
      ...paint,
      color: mixColour(paint.color, cream, below),
      pattern: (paint.pattern ?? 0) * (1 - below),
    }
  }
  const S = mix(0.85, 1.2, genes.limb)
  growPaddle(print, {
    parents: chest,
    root: [w * 0.66, -h * 0.25, long * 0.62],
    elbow: [w + 0.24 * S, -h * 0.2, long * 0.62],
    tip: [w + 0.52 * S, -h * 0.5, long * 0.05],
    chord: [0.085, 0.1 * S, 0.035],
    thick: [0.06, 0.03, 0.014],
    stroke: FLIPPER,
  })
  growPaddle(print, {
    parents: chest,
    root: [w * 0.45, -h * 0.25, -long * 0.72],
    elbow: [w * 0.7 + 0.08 * S, -h * 0.35, -long * 0.98],
    tip: [w * 0.75 + 0.16 * S, -h * 0.55, -long * 1.3],
    chord: [0.05, 0.075, 0.045],
    thick: [0.045, 0.024, 0.014],
    stroke: stroke({ swing: [0.12, 0, 0.16], turn: [0, 0.1, 0], rate: 1, phase: 1.5, idle: 0.5 }),
  })
  const R = 0.145 * b.head
  const neck = print.bone(chest, [0, 0, long * 0.8])
  print.rig.neck.push(neck)
  const centre: V3 = [0, 0.06, long * 1.02 + R * 1.15]
  print.add({
    a: [0, -0.01, long * 0.7],
    b: addScaled(centre, [0, 0, 1], -R * 0.3),
    ra: [R * 0.95, R * 0.8],
    rb: [R * 0.66, R * 0.62],
    k: 0.05,
    bone: neck,
    tag: 'neck',
    flow: [0.9, 1.1],
  })
  growHead(print, {
    centre,
    forward: normalize([0, -0.05, 1]),
    radius: R,
    parent: neck,
    style: 'blunt',
    flow: 1.1,
  })
  growArm(print, {
    parents: chest,
    single: true,
    points: [
      [0, -0.02, -long * 0.8],
      [0, -0.03, -long * 1.05],
      [0, -0.04, -long * 1.22],
    ],
    radius: (t) => [0.05 * (1 - t) ** 0.8 + 0.002, 0.04 * (1 - t) ** 0.8 + 0.002],
    joints: 2,
    melt: 0.5,
    rings: 8,
    stroke: stroke({ swing: [0, 0.15, 0] }),
  })
}

export function growPlesiosaur(print: Blueprint): void {
  const b = readBuild(print)
  const rand = print.roll('limbs')
  const { genes, bodyType } = print.anatomy
  const w = 0.21 * b.wide ** 0.6
  const h = 0.19 * b.tall ** 0.5
  const half = 0.42 * b.long ** 0.6
  print.step = 0.046
  print.gloss = 0.35
  print.grain = 0.6
  const hips = print.bone(0, [0, 0, -half * 0.6])
  const chest = print.bone(hips, [0, 0, half * 0.35])
  print.rig.chest = chest
  for (const [a, c, wa, ha, wb, hb, bone] of [
    [half * 0.75, half * 0.1, 0.72, 0.8, 1, 1, chest],
    [half * 0.1, -half * 0.6, 1, 1, 0.8, 0.8, hips],
    [-half * 0.6, -half * 1.2, 0.8, 0.8, 0.34, 0.36, hips],
  ]) {
    print.add({
      a: [0, 0, a],
      b: [0, 0.01, c],
      ra: [w * wa, h * ha],
      rb: [w * wb, h * hb],
      k: 0.06,
      bone,
      tag: 'trunk',
      flow: [0.5 + a, 0.5 + c],
    })
  }
  // A neck like a swan's, or a short one with a great head
  const short = bodyType === 'muscular'
  const long = (short ? 0.42 : 1.15) * mix(0.85, 1.2, rand())
  const lift = short ? 0.08 : mix(0.3, 0.75, rand())
  const from: V3 = [0, 0.02, half * 0.66]
  const line: V3[] = [
    from,
    add(from, [0, 0.03, long * 0.3]),
    add(from, [0, lift * 0.3 * long, long * 0.6]),
    add(from, [0, lift * 0.75 * long, long * 0.82]),
    add(from, [0, lift * long, long]),
  ]
  const joints = short ? 2 : 6
  const thick = 0.115 * b.wide ** 0.5
  let parent = chest
  const R = (short ? 0.19 : 0.12) * b.head
  for (let i = 0; i < joints; i++) {
    const t0 = i / joints
    const t1 = (i + 1) / joints
    parent = print.bone(parent, curveAt(line, t0))
    print.rig.neck.push(parent)
    const r = (t: number) => mix(thick * 1.1, R * 0.66, smoothstep(0, 1, t ** 0.6))
    print.add({
      a: curveAt(line, t0),
      b: curveAt(line, t1),
      ra: [r(t0), r(t0) * 1.02],
      rb: [r(t1), r(t1) * 1.02],
      k: i === 0 ? 0.14 : 0.03,
      bone: parent,
      tag: 'neck',
      flow: [0.9 + t0 * long, 0.9 + t1 * long],
    })
  }
  growHead(print, {
    centre: add(line[4], [0, 0.015, R * 0.5]),
    forward: normalize([0, short ? -0.02 : -0.12, 1]),
    radius: R,
    parent,
    style: 'reptile',
    flow: 1.6,
  })
  const S = mix(0.85, 1.2, genes.limb)
  for (const [row, z] of [half * 0.42, -half * 0.68].entries()) {
    const k = row === 0 ? 1 : 0.92
    growPaddle(print, {
      parents: row === 0 ? chest : hips,
      root: [w * 0.6, -h * 0.45, z],
      elbow: [w + 0.22 * S * k, -h * 0.75, z - 0.04],
      tip: [w + 0.5 * S * k, -h * 1.05, z - 0.26 * S],
      chord: [0.075, 0.085 * S, 0.028],
      thick: [0.055, 0.028, 0.014],
      stroke: { ...FLIPPER, phase: row * 1.3 },
    })
  }
  growArm(print, {
    parents: hips,
    single: true,
    points: [
      [0, 0.01, -half * 0.95],
      [0, 0.01, -half * 1.4],
      [0, 0, -half * 1.85],
      [0, 0.02, -half * 2.2],
    ],
    radius: (t) => {
      // A small upright blade at the end
      const blade = 1 + 2.2 * smoothstep(0.6, 0.85, t) * smoothstep(1, 0.88, t)
      const r = w * 0.42 * (1 - t) ** 0.9 + 0.006
      return [r, r * blade]
    },
    joints: 5,
    melt: 0.45,
    rings: 20,
    sides: 10,
    flow: -0.2,
    stroke: stroke({ swing: [0, 0.13, 0], rate: 1, lag: 0.7, idle: 0.5 }),
  })
}
