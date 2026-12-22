/**
 * Legs. Real legs are never straight pipes: a heavy thigh or shoulder narrows to a knee, swells
 * for the calf, narrows again to the ankle and ends in a foot that spreads on the ground, and the
 * whole leg stands in a gentle zigzag. Each leg is three bones and a foot, bending fore and aft.
 */

import type { Blueprint } from './blueprint'
import { skinPaint } from './coat'
import { mixColour } from './head'
import { ball, tube } from './surface'
import { addScaled, mix, normalize, sub, type V3 } from './vec'

export type FootStyle = 'paw' | 'hoof' | 'pad' | 'claw' | 'bird'

export type LegPlan = {
  parent: number | readonly [number, number]
  /** Top joint, on the right side. */
  root: V3
  /** Where the ball of the foot rests. */
  ground: V3
  end: 'front' | 'hind'
  /** Multiplies every radius. */
  heavy: number
  foot: FootStyle
  phase: number
  tucked?: boolean
  flow: number
  /** How strongly the leg zigzags; 1 is a dog's hind leg. */
  bend?: number
  /** Fillet where the thigh meets the body. */
  blend?: number
}

/** Radii down the leg: [across, fore-and-aft] at the top, knee, calf, ankle and foot. */
const SHAPE = {
  hind: {
    top: [0.088, 0.135],
    knee: [0.06, 0.072],
    calf: [0.054, 0.066],
    ankle: [0.036, 0.046],
    foot: [0.042, 0.042],
  },
  front: {
    top: [0.08, 0.115],
    knee: [0.053, 0.06],
    calf: [0.047, 0.054],
    ankle: [0.034, 0.038],
    foot: [0.042, 0.042],
  },
} as const

export function growLeg(print: Blueprint, plan: LegPlan): void {
  const { root, ground, end, foot, flow } = plan
  const T = plan.heavy
  const bend = plan.bend ?? 1
  const L = Math.hypot(root[1] - ground[1], root[2] - ground[2])
  const hind = end === 'hind'
  // Knee and ankle as points beside the line from hip to foot
  const down = sub(ground, root)
  const on = (t: number, off: number): V3 => {
    const p = addScaled(root, down, t)
    return [p[0], p[1], p[2] + off * L * bend]
  }
  const knee = hind ? on(0.42, 0.17) : on(0.4, -0.13)
  const ankle = hind ? on(0.74, -0.12) : on(0.74, 0.035)
  // The body hangs the top wider than the feet stand
  const shape = SHAPE[end]
  const thin = foot === 'bird'
  const rr = (r: readonly [number, number], s = 1): readonly [number, number] => [
    r[0] * T * s,
    r[1] * T * s,
  ]
  const upper = print.pair(plan.parent, root)
  const lower = print.pair(upper, knee)
  const shank = print.pair(lower, ankle)
  const toes = print.pair(shank, ground)
  for (const s of [0, 1] as const) {
    const m = s === 0 ? 1 : -1
    const flip = (p: V3): V3 => [p[0] * m, p[1], p[2]]
    print.rig.legs.push({
      bones: [upper[s], lower[s], shank[s], toes[s]],
      joints: [flip(root), flip(knee), flip(ankle), flip(ground)],
      phase: plan.phase + s * 0.5,
      tucked: plan.tucked ?? false,
    })
  }
  const z: V3 = [0, 0, 1]
  const blend = plan.blend ?? 0.1
  const flows = (a: number, b: number) => [flow + a * L * 0.8, flow + b * L * 0.8] as const
  print.add({
    a: addScaled(root, down, 0.02),
    b: knee,
    ra: rr(shape.top),
    rb: rr(shape.knee),
    up: z,
    k: blend,
    bone: upper[0],
    twin: upper[1],
    tag: 'limb',
    flow: flows(0, 0.42),
  })
  const calfTop = addScaled(knee, sub(ankle, knee), 0.22)
  if (!thin) {
    print.add({
      a: knee,
      b: calfTop,
      ra: rr(shape.knee, 0.93),
      rb: rr(shape.calf),
      up: z,
      k: 0.04 * T,
      bone: lower[0],
      twin: lower[1],
      tag: 'limb',
      flow: flows(0.42, 0.5),
    })
    print.add({
      a: calfTop,
      b: ankle,
      ra: rr(shape.calf),
      rb: rr(shape.ankle),
      up: z,
      k: 0.03 * T,
      bone: lower[0],
      twin: lower[1],
      tag: 'limb',
      flow: flows(0.5, 0.74),
    })
    print.add({
      a: ankle,
      b: ground,
      ra: rr(shape.ankle),
      rb: rr(shape.foot),
      up: z,
      k: 0.03 * T,
      bone: shank[0],
      twin: shank[1],
      tag: 'limb',
      flow: flows(0.74, 1),
    })
  } else {
    // Birds: the feathered thigh ends below the knee, and the shank is bare and scaly
    print.add({
      a: knee,
      b: addScaled(knee, sub(ankle, knee), 0.62),
      ra: rr(shape.knee, 0.9),
      rb: rr(shape.ankle, 0.72),
      up: z,
      k: 0.04 * T,
      bone: lower[0],
      twin: lower[1],
      tag: 'limb',
      flow: flows(0.42, 0.5),
    })
  }

  const focusFeet = () =>
    print.focus.push({
      min: [Math.max(0, ground[0] - 0.09 * T), ground[1] - 0.07, ground[2] - 0.08 * T],
      max: [ground[0] + 0.09 * T, ground[1] + 0.09, ground[2] + 0.13 * T],
      step: 0.03,
    })

  switch (foot) {
    case 'paw':
    case 'claw': {
      print.add({
        a: [ground[0], ground[1] - 0.012, ground[2] + 0.015 * T],
        b: [ground[0], ground[1] - 0.02, ground[2] + 0.06 * T],
        ra: [0.05 * T, 0.036 * T],
        rb: [0.06 * T, 0.028 * T],
        k: 0.03,
        bone: toes[0],
        twin: toes[1],
        tag: 'foot',
        flow: flows(1, 1.05),
      })
      focusFeet()
      growToes(print, ground, T, foot === 'claw' ? 3 : 4, foot === 'claw' ? 1.35 : 0.9, toes)
      break
    }
    case 'pad': {
      // A column that spreads into a round sole, with blunt nails
      print.add({
        a: [ground[0], ground[1] + 0.03, ground[2]],
        b: [ground[0], ground[1] - 0.028, ground[2] + 0.02],
        ra: [0.056 * T, 0.058 * T],
        rb: [0.075 * T, 0.082 * T],
        up: z,
        caps: [0.03, 0.022],
        k: 0.04,
        bone: toes[0],
        twin: toes[1],
        tag: 'foot',
        flow: flows(1, 1.05),
      })
      focusFeet()
      print.finish((out) => {
        for (const s of [0, 1] as const) {
          const m = s === 0 ? 1 : -1
          for (let i = 0; i < 3; i++) {
            const a = (i - 1) * 0.62
            ball(
              out,
              [
                m * (ground[0] + Math.sin(a) * 0.066 * T),
                ground[1] - 0.026,
                ground[2] + 0.02 + Math.cos(a) * 0.078 * T,
              ],
              [0.021 * T, 0.022 * T, 0.016 * T],
              [m * Math.sin(a), 0, Math.cos(a)],
              [0, 1, 0],
              [[toes[s], 1]],
              () => ({ color: print.coat.horn, gloss: 0.5 }),
              4
            )
          }
        }
      })
      break
    }
    case 'hoof': {
      print.finish((out) => {
        const { horn, hornTip } = print.coat
        for (const s of [0, 1] as const) {
          const m = s === 0 ? 1 : -1
          // Two toes side by side, each a hard wedge
          for (const half of [-1, 1]) {
            const x = m * ground[0] + half * 0.021 * T
            tube(out, {
              points: [
                [m * ground[0] + half * 0.013 * T, ground[1] + 0.045, ground[2] - 0.004],
                [x, ground[1] + 0.004, ground[2] + 0.018 * T],
                [x, ground[1] - 0.05, ground[2] + 0.04 * T],
              ],
              radius: (t) =>
                t > 0.97 ? [0.0005, 0.0005] : [mix(0.023, 0.028, t) * T, mix(0.034, 0.052, t) * T],
              rings: 6,
              sides: 8,
              up: [0, 0, 1],
              chain: [{ bone: toes[s], from: 0 }],
              paint: (t) => ({ color: mixColour(hornTip, horn, t * 0.6), gloss: 0.55 }),
            })
          }
        }
      })
      break
    }
    case 'bird':
      finishBirdFoot(print, plan, knee, ankle, [lower, shank, toes], T)
      break
  }
}

/** Rounded toes with a claw on each, spreading from the ball of the foot. */
function growToes(
  print: Blueprint,
  ground: V3,
  T: number,
  count: number,
  claw: number,
  bones: readonly [number, number]
): void {
  print.finish((out, skin) => {
    const { horn, hornTip } = print.coat
    for (const s of [0, 1] as const) {
      const m = s === 0 ? 1 : -1
      const pull = [[bones[s], 1]] as const
      const spread = 0.34
      for (let i = 0; i < count; i++) {
        const a = (i - (count - 1) / 2) * spread
        const middle = 1 - Math.abs(a) * 0.35
        const direction = normalize([m * Math.sin(a), -0.1, Math.cos(a)])
        const base: V3 = [
          m * (ground[0] + Math.sin(a) * 0.058 * T),
          ground[1] - 0.026,
          ground[2] + 0.02 * T + Math.cos(a) * 0.066 * T * middle,
        ]
        const read = skin.read(base)
        ball(
          out,
          base,
          [0.0215 * T, 0.0235 * T, 0.042 * T * middle],
          direction,
          [0, 1, 0],
          [...pull],
          (_p, n) =>
            skinPaint(
              print.coat,
              {
                up: n[1],
                far: 1,
                fold: n[1] < -0.3 ? 0.5 : 0.05,
                face: 0,
                grain: print.grain * 0.7,
                flow: read.flow,
              },
              print.gloss
            ),
          5
        )
        const from = addScaled(base, direction, 0.03 * T)
        const length = 0.034 * T * claw
        tube(out, {
          points: [
            addScaled(from, [0, 1, 0], 0.004),
            addScaled(addScaled(from, direction, length * 0.6), [0, 1, 0], 0.004),
            addScaled(addScaled(from, direction, length), [0, 1, 0], -0.014 * claw),
          ],
          radius: (t) => [0.009 * T * (1 - t) + 0.0004, 0.011 * T * (1 - t) + 0.0004],
          rings: 3,
          sides: 5,
          chain: [{ bone: bones[s], from: 0 }],
          paint: (t) => ({ color: mixColour(horn, hornTip, t), gloss: 0.65 }),
        })
      }
    }
  })
}

/** Bare shank and long gripping toes: three ahead, one behind. */
function finishBirdFoot(
  print: Blueprint,
  plan: LegPlan,
  knee: V3,
  ankle: V3,
  bones: ReadonlyArray<readonly [number, number]>,
  T: number
): void {
  const { ground } = plan
  print.finish((out) => {
    const { accent, points, hornTip } = print.coat
    const leg = mixColour(accent, points, 0.35)
    const bare = (t: number, a: number) => ({
      // Rings of small scales down the front
      color: mixColour(leg, points, 0.25 + 0.2 * Math.sin(t * 60) * Math.max(0, Math.cos(a))),
      gloss: 0.3,
    })
    for (const s of [0, 1] as const) {
      const m = s === 0 ? 1 : -1
      const flip = (p: V3): V3 => [p[0] * m, p[1], p[2]]
      const [lower, shank, toes] = bones.map((b) => b[s])
      const mid = addScaled(knee, sub(ankle, knee), 0.45)
      const sole: V3 = [ground[0], ground[1] - 0.012, ground[2]]
      tube(out, {
        points: [flip(mid), flip(ankle), flip(sole)],
        radius: (t) => {
          const joint = Math.exp(-(((t - 0.5) / 0.09) ** 2))
          return [(0.021 + 0.008 * joint) * T, (0.022 + 0.011 * joint) * T]
        },
        rings: 14,
        sides: 8,
        up: [0, 0, 1],
        chain: [
          { bone: lower, from: 0 },
          { bone: shank, from: 0.5 },
          { bone: toes, from: 0.96 },
        ],
        paint: bare,
      })
      const spread = [-0.55, 0, 0.55, Math.PI]
      for (const [i, a] of spread.entries()) {
        const reach = (i === 3 ? 0.075 : i === 1 ? 0.15 : 0.125) * T
        const d: V3 = [m * Math.sin(a), 0, Math.cos(a)]
        const from = flip(sole)
        const lift = (p: V3, y: number): V3 => [p[0], ground[1] - 0.024 + y, p[2]]
        tube(out, {
          points: [
            addScaled(from, [0, 1, 0], 0.005),
            lift(addScaled(from, d, reach * 0.4), 0.02 * T),
            lift(addScaled(from, d, reach * 0.8), 0.004),
            lift(addScaled(from, d, reach * 1.05), 0.012 * T),
            lift(addScaled(from, d, reach * 1.3), -0.012),
          ],
          radius: (t) => {
            const r = t < 0.72 ? 0.0175 - 0.006 * t : 0.012 * (1 - (t - 0.72) / 0.28)
            return [r * T + 0.0004, r * T + 0.0004]
          },
          rings: 10,
          sides: 6,
          chain: [{ bone: toes, from: 0 }],
          paint: (t, angle) => (t > 0.74 ? { color: hornTip, gloss: 0.65 } : bare(t * 0.6, angle)),
        })
      }
    }
  })
}
