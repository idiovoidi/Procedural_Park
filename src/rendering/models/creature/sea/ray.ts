/** Rays: mantas with long wings and horn-like lobes, and round stingrays with a whip of a tail. */

import type { Blueprint } from '../blueprint'
import { growHead, mixColour } from '../head'
import { fin } from '../ornaments'
import { add, mix, scale, smoothstep, type V3 } from '../vec'
import { readBuild } from '../vertebrate'
import { growArm, growPaddle, stroke } from './parts'

export function growRay(print: Blueprint): void {
  const b = readBuild(print)
  const rand = print.roll('limbs')
  const { genes, bodyType } = print.anatomy
  const manta = bodyType === 'sleek'
  const span = (manta ? 1.12 : 0.74) * mix(0.88, 1.16, genes.limb)
  const long = (manta ? 0.5 : 0.62) * b.long ** 0.5
  const wide = 0.2 * b.wide ** 0.5
  const deep = (manta ? 0.12 : 0.1) * b.tall ** 0.5
  print.step = 0.035
  print.pad = 0.12
  print.gloss = 0.35
  print.grain = 0.35
  // Thin all over: closer grid lines through its thickness, not along or across it
  print.focus.push({ min: [99, -0.05, 99], max: [99, 0.06, 99], step: 0.017 })

  const chest = print.bone(0, [0, 0, 0.12 * long])
  print.rig.chest = chest
  const rear = print.bone(chest, [0, 0, -0.5 * long])
  const body: Array<[V3, V3, number, number, number]> = [
    [[0, 0.01, 0.7 * long], [0, 0.02, 0.2 * long], 0.75, 1, 0.7],
    [[0, 0.02, 0.2 * long], [0, 0.01, -0.45 * long], 1, 0.7, 1],
    [[0, 0.01, -0.45 * long], [0, 0.01, -0.95 * long], 0.7, 0.22, 0.6],
  ]
  for (const [i, [a, c, wa, wb, h]] of body.entries()) {
    print.add({
      a,
      b: c,
      ra: [wide * wa, deep * h],
      rb: [wide * wb, deep * (i === 2 ? 0.3 : 1)],
      k: 0.08,
      bone: i === 2 ? rear : chest,
      tag: 'trunk',
      flow: [0.8 - i * 0.3, 0.5 - i * 0.3],
    })
  }
  growPaddle(print, {
    parents: chest,
    root: [wide * 0.4, 0, manta ? 0.08 * long : -0.02],
    elbow: manta ? [span * 0.52, 0.02, 0.1 * long] : [span * 0.5, 0, -0.02 * long],
    tip: manta ? [span, 0.03, -0.42 * long] : [span * 0.9, 0, -0.12 * long],
    chord: manta ? [0.62 * long, 0.4 * long, 0.05] : [0.86 * long, 0.78 * long, 0.3 * long],
    thick: [deep * 0.72, deep * 0.36, 0.02],
    k: 0.13,
    rim: 0.019,
    stroke: stroke({
      swing: [0, 0, manta ? 0.3 : 0.24],
      turn: [manta ? 0.08 : 0.12, 0, 0],
      rate: manta ? 1 : 1.5,
      lag: 0.75,
      grow: 1.35,
      idle: 0.65,
    }),
  })

  const R = wide * 0.62 * mix(0.9, 1.1, genes.head)
  growHead(print, {
    centre: [0, 0.02, 0.62 * long],
    forward: [0, 0, 1],
    radius: R,
    parent: chest,
    style: 'soft',
    flow: 0.9,
    look: manta ? { spread: 1.25, height: 0.12 } : { spread: 1.45, height: 1.5 },
  })
  if (!manta) {
    // Eyes on two bumps on top, since the rest of it lies on the sand
    print.add({
      a: [R * 0.62, deep * 0.6, 0.6 * long],
      ra: [R * 0.4, R * 0.42],
      caps: [R * 0.62, R * 0.62],
      k: 0.045,
      bone: print.rig.head,
      twin: print.rig.head,
      tag: 'head',
      flow: [0.9, 0.9],
    })
  }
  print.rig.jaw = -1
  if (manta) {
    // Two rolled lobes that funnel food, and the wide mouth between them
    const lobe = mix(0.16, 0.3, rand())
    growArm(print, {
      parents: print.rig.head,
      points: [
        [wide * 0.72, 0, 0.72 * long],
        [wide * 0.86, 0.005, 0.72 * long + lobe * 0.5],
        [wide * 0.72, -0.03, 0.72 * long + lobe],
      ],
      radius: (t) => [0.028 * (1 - 0.45 * t), 0.062 * (1 - 0.6 * t)],
      joints: 2,
      melt: 0.9,
      rings: 6,
      sides: 8,
      stroke: stroke({ swing: [0, 0.12, 0], rate: 0.7, idle: 1 }),
      far: 0.5,
    })
  }
  const { coat } = print
  const pale = mixColour(coat.belly, [0.85, 0.88, 0.9], 0.6)
  print.tint = (p, n, paint) => {
    const below = smoothstep(0.1, -0.45, n[1])
    if (below > 0) {
      // White beneath, with five gill slits a side
      let color = mixColour(paint.color, pale, below)
      const slit = Math.abs(((p[2] / long + 0.32) * 13) % 1) - 0.5
      const x = Math.abs(p[0]) / wide
      if (p[2] / long > -0.05 && p[2] / long < 0.35 && x > 0.45 && x < 0.95)
        color = scale(color, 1 - 0.6 * smoothstep(0.2, 0.05, Math.abs(slit)))
      return { ...paint, color, pattern: (paint.pattern ?? 0) * (1 - below) }
    }
    if (manta) {
      // Pale shoulder patches, as a manta's
      const x = Math.abs(p[0]) / wide
      const z = p[2] / long
      const patch = smoothstep(0.5, 0.15, Math.hypot(x - 1.35 - z * 0.6, (z - 0.34) * 3.2))
      return { ...paint, color: mixColour(paint.color, pale, patch * 0.8) }
    }
    return paint
  }

  const tail = (manta ? 0.85 : 1.35) * mix(0.8, 1.2, genes.tail)
  const root = -0.9 * long
  growArm(print, {
    parents: rear,
    single: true,
    points: [
      [0, 0.01, root + 0.12],
      [0, 0.02, root - tail * 0.3],
      [0, 0, root - tail * 0.65],
      [0, 0.02, root - tail],
    ],
    radius: (t) => {
      const r = 0.036 * (1 - t) ** 0.8 + 0.004
      return [r, r]
    },
    joints: 6,
    melt: 0.12,
    rings: 24,
    sides: 7,
    stroke: stroke({ swing: [0, 0.09, 0], turn: [0.05, 0, 0], rate: 1, lag: 0.6 }),
  })
  print.finish((out, skin) => {
    // A little back fin at the root of the tail
    const at = (v: number): V3 => {
      const z = mix(-0.7, -0.95, v) * long
      return skin.cast([0, 0, z], [0, 1, 0])?.p ?? [0, 0.03, z]
    }
    fin(print, out, {
      root: (v) => add(at(v), [0, -0.01, 0]),
      tip: (v) => add(at(v), [0, 0.09 * (1 - 0.6 * v), -0.07 - 0.05 * v]),
      rays: 3,
      pull: [[rear, 1]],
    })
  })
}
