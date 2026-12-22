/** Arms: shoulder, bent elbow and a hand with fingers, held in front of the chest. */

import type { Blueprint } from './blueprint'
import { skinPaint } from './coat'
import { mixColour } from './head'
import { tube } from './surface'
import { addScaled, normalize, type V3 } from './vec'

export type ArmPlan = { parent: number; root: V3; length: number; heavy: number; flow: number }

export function growArms(print: Blueprint, plan: ArmPlan): void {
  const { root, length: L, heavy: T, flow } = plan
  const elbow: V3 = [root[0] + 0.07 * L, root[1] - 0.46 * L, root[2] - 0.12 * L]
  const wrist: V3 = [root[0] - 0.02 * L, root[1] - 0.72 * L, root[2] + 0.28 * L]
  const palm: V3 = [root[0] - 0.05 * L, root[1] - 0.8 * L, root[2] + 0.42 * L]
  const upper = print.pair(plan.parent, root)
  const lower = print.pair(upper, elbow)
  const hand = print.pair(lower, wrist)
  for (const s of [0, 1] as const) {
    print.rig.arms.push({ bones: [upper[s], lower[s], hand[s]], side: s === 0 ? 1 : -1 })
  }
  const r = (v: number): readonly [number, number] => [v * T, v * T * 1.12]
  const z: V3 = [0, 0, 1]
  print.add({
    a: root,
    b: elbow,
    ra: r(0.068),
    rb: r(0.041),
    up: z,
    k: 0.09,
    bone: upper[0],
    twin: upper[1],
    tag: 'limb',
    flow: [flow, flow + 0.3 * L],
  })
  print.add({
    a: elbow,
    b: wrist,
    ra: r(0.043),
    rb: r(0.028),
    up: z,
    k: 0.035,
    bone: lower[0],
    twin: lower[1],
    tag: 'limb',
    flow: [flow + 0.3 * L, flow + 0.7 * L],
  })
  print.add({
    a: wrist,
    b: palm,
    ra: [0.03 * T, 0.026 * T],
    rb: [0.036 * T, 0.026 * T],
    k: 0.03,
    bone: hand[0],
    twin: hand[1],
    tag: 'foot',
    flow: [flow + 0.7 * L, flow + 0.8 * L],
  })
  print.focus.push({
    min: [wrist[0] - 0.04, palm[1] - 0.04, wrist[2] - 0.02],
    max: [wrist[0] + 0.05, wrist[1] + 0.04, palm[2] + 0.03],
    step: 0.03,
  })
  print.finish((out) => {
    const { hornTip, horn } = print.coat
    const claw = print.anatomy.archetype !== 'ethereal'
    for (const s of [0, 1] as const) {
      const m = s === 0 ? 1 : -1
      for (let i = 0; i < 3; i++) {
        const v = i - 1
        const d = normalize([m * v * 0.42, -0.45, 0.9])
        const from: V3 = [m * (palm[0] + v * 0.024 * T), palm[1] - 0.004, palm[2] + 0.012 * T]
        const long = 0.088 * T * (i === 1 ? 1.12 : 1)
        tube(out, {
          points: [
            addScaled(from, d, -0.02),
            addScaled(addScaled(from, d, long * 0.5), [0, 1, 0], 0.012 * T),
            addScaled(addScaled(from, d, long), [0, 1, 0], -0.008 * T),
            addScaled(addScaled(from, d, long * 1.35), [0, 1, 0], -0.036 * T),
          ],
          radius: (t) => {
            const v2 = t < 0.7 ? 0.0145 : 0.0125 * (1 - (t - 0.7) / 0.3)
            return [v2 * T + 0.0004, v2 * T + 0.0004]
          },
          rings: 8,
          sides: 6,
          chain: [{ bone: hand[s], from: 0 }],
          paint: (t, _a, _p, n) =>
            claw && t > 0.74
              ? { color: mixColour(horn, hornTip, t), gloss: 0.6 }
              : skinPaint(
                  print.coat,
                  { up: n[1], far: 1, fold: 0.05, face: 0, grain: print.grain * 0.6, flow },
                  print.gloss
                ),
        })
      }
    }
  })
}
