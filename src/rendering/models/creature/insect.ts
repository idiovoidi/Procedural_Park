/**
 * Six-legged creatures: a head, a narrow-waisted chest that carries the legs, and a ringed
 * abdomen, with jointed legs that arch up and out before coming down, as beetles' and ants' do.
 */

import type { Blueprint } from './blueprint'
import { growHead, mixColour } from './head'
import { oval, PLAIN_SHELL } from './shell'
import { tube } from './surface'
import { growTails } from './tail'
import { addScaled, mix, scale, type V3 } from './vec'
import { readBuild } from './vertebrate'
import { growWings } from './wings'

export function growHexapod(print: Blueprint): void {
  const b = readBuild(print)
  const rand = print.roll('limbs')
  print.gloss = print.anatomy.hasScales ? 0.1 : 0.45
  const w = 0.17 * b.wide
  const h = 0.15 * b.tall
  const long = 0.3 * b.long
  const y = 0.36 * mix(1, b.leg, 0.7)

  const thorax = print.bone(0, [0, y, 0.02])
  const waist = print.bone(thorax, [0, y + h * 0.1, -long * 0.42])
  const tip = print.bone(waist, [0, y + h * 0.15, -long * 1.35])
  print.rig.chest = thorax
  print.step = 0.036
  const flow = (a: number) => [a, a] as const

  // Chest: a shield over the legs
  print.add({
    a: [0, y, 0.03],
    ra: [w * 0.95 * b.chest, h * 0.92],
    caps: [long * 0.6, long * 0.62],
    k: 0.05,
    bone: thorax,
    tag: 'trunk',
    flow: flow(0.7),
  })
  print.add({
    a: [0, y + h * 0.42, 0.06],
    ra: [w * 0.82 * b.chest, h * 0.6],
    caps: [long * 0.5, long * 0.5],
    k: 0.06,
    bone: thorax,
    tag: 'trunk',
    flow: flow(0.75),
  })
  // Abdomen: rings that shrink to the tail, each overlapping the next
  // Beetles carry wing cases over a smooth abdomen; the rest have theirs in overlapping rings
  const beetle = isBeetle(print)
  const rings = 5
  for (let i = 0; i < rings; i++) {
    const t = i / (rings - 1)
    const swell = Math.sin(Math.PI * mix(0.3, 0.93, t)) * mix(1.08, 1.3, b.sag) * b.hips
    print.add({
      a: [0, y + h * mix(0.18, 0.05, t), -long * mix(0.55, 2.15, t)],
      ra: [w * 1.02 * swell, h * 1.12 * swell],
      caps: [long * 0.34, long * 0.24],
      k: beetle ? 0.09 : 0.03,
      bone: t < 0.5 ? waist : tip,
      tag: 'trunk',
      flow: flow(mix(0.45, -0.1, t)),
    })
  }
  growShell(print, { y, h, long, rings, beetle })

  const R = 0.165 * b.head
  const neck = print.bone(thorax, [0, y + h * 0.1, long * 0.6])
  print.rig.neck.push(neck)
  print.add({
    a: [0, y + h * 0.1, long * 0.4],
    b: [0, y + h * 0.12, long * 0.62 + R * 0.5],
    ra: [w * 0.55, h * 0.6],
    rb: [R * 0.45, R * 0.42],
    k: 0.05,
    bone: neck,
    tag: 'neck',
    flow: flow(0.9),
  })
  growHead(print, {
    centre: [0, y + h * 0.14, long * 0.62 + R * 0.95],
    forward: [0, -0.18, 0.984],
    radius: R,
    parent: neck,
    style: 'insect',
    flow: 1,
  })

  // Legs: the front pair reaches ahead, the last pair behind
  const reach = 0.5 * mix(0.9, 1.12, rand()) * mix(1, b.leg, 0.7)
  const T = b.heavy
  for (let row = 0; row < 3; row++) {
    const out = [0.62, 1, 0.72][row]
    const along = [0.62, -0.08, -0.78][row]
    const root: V3 = [w * 0.62, y - h * 0.35, long * [0.42, 0, -0.38][row]]
    const knee: V3 = [
      root[0] + reach * 0.42 * out,
      y + reach * 0.42,
      root[2] + reach * 0.36 * along,
    ]
    const ankle: V3 = [root[0] + reach * 0.86 * out, 0.1, root[2] + reach * 0.86 * along]
    const foot: V3 = [root[0] + reach * 1.02 * out, 0.012, root[2] + reach * 1.05 * along]
    archLeg(print, thorax, [root, knee, ankle, foot], T, (row % 2) * 0.5, 0.6 - row * 0.1)
  }

  growTails(print, {
    parent: tip,
    root: [0, y + h * 0.05, -long * 2.2],
    direction: [0, 0.25, -1],
    length: mix(0.3, 0.6, print.anatomy.genes.tail),
    girth: [0.045 * T, 0.045 * T],
    lift: 1.2,
    flow: -0.2,
    floor: 0.05,
  })
  growWings(print, {
    parent: thorax,
    root: [w * 0.45, y + h * 0.95, -long * 0.05],
    row: long * 0.5,
  })
}

const isBeetle = ({ anatomy }: Blueprint): boolean =>
  anatomy.hasScales || ['compact', 'bulky', 'chubby'].includes(anatomy.bodyType)

type InsectBody = { y: number; h: number; long: number; rings: number; beetle: boolean }

/** The hard outside of an insect: a shield over the chest, and wing cases or rings behind it. */
function growShell(print: Blueprint, body: InsectBody): void {
  const { y, h, long, rings, beetle } = body
  const spine: V3[] = [
    [0, y + h * 0.05, -long * 2.4],
    [0, y + h * 0.15, -long * 0.5],
    [0, y + h * 0.15, long * 0.7],
  ]
  print.spine = spine
  const waist = Math.hypot(h * 0.1, long * 1.9)
  const front = waist + long * 1.2
  print.shells.push({
    ...PLAIN_SHELL,
    from: waist - long * 0.02,
    to: front,
    cover: oval(1.5, 0.25, 0.2),
    thick: 0.02,
    dome: 0.012,
    rim: 0.01,
  })
  if (beetle) {
    print.shells.push({
      ...PLAIN_SHELL,
      from: long * 0.02,
      to: waist,
      cover: oval(1.65, 0.12, 0.45),
      thick: 0.024,
      dome: 0.02,
      ribs: 9,
      seam: true,
      rim: 0.007,
    })
  } else {
    print.shells.push({
      ...PLAIN_SHELL,
      from: long * 0.02,
      to: waist,
      cover: oval(1.9, 0.12, 0.3),
      thick: 0.012,
      band: waist / (rings + 1),
      lap: 0.022,
    })
  }
}

export function archLeg(
  print: Blueprint,
  parent: number,
  joints: [V3, V3, V3, V3],
  T: number,
  phase: number,
  flow: number
): void {
  const [root, knee, ankle, foot] = joints
  const upper = print.pair(parent, root)
  const lower = print.pair(upper, knee)
  const toes = print.pair(lower, ankle)
  // The hip is part of the body's skin
  print.add({
    a: [root[0] * 0.7, root[1] + 0.02, root[2]],
    b: addScaled(root, [knee[0] - root[0], knee[1] - root[1], knee[2] - root[2]], 0.12),
    ra: [0.055 * T, 0.055 * T],
    rb: [0.036 * T, 0.036 * T],
    k: 0.035,
    bone: upper[0],
    twin: upper[1],
    tag: 'limb',
    flow: [flow, flow],
  })
  for (const s of [0, 1] as const) {
    const m = s === 0 ? 1 : -1
    print.rig.arches.push({ bones: [upper[s], lower[s], toes[s]], side: m, phase: phase + s * 0.5 })
  }
  print.finish((out) => {
    const { coat } = print
    const flip = (p: V3, m: number): V3 => [p[0] * m, p[1], p[2]]
    for (const s of [0, 1] as const) {
      const m = s === 0 ? 1 : -1
      const segment = (
        a: V3,
        b: V3,
        bow: number,
        r: (t: number) => number,
        bones: Array<{ bone: number; from: number }>,
        dark: number
      ) => {
        const mid: V3 = [mix(a[0], b[0], 0.5), mix(a[1], b[1], 0.5) + bow, mix(a[2], b[2], 0.5)]
        tube(out, {
          points: [flip(a, m), flip(mid, m), flip(b, m)],
          // Closed at both ends, so no joint shows a hollow
          radius: (t) => (t === 0 || t === 1 ? [0.0005, 0.0005] : [r(t) * T, r(t) * T * 1.15]),
          rings: 9,
          sides: 7,
          chain: bones,
          paint: (t, _a, _p, n) => ({
            color: scale(mixColour(coat.body, coat.points, dark + 0.35 * t), 0.82 + 0.25 * n[1]),
            gloss: print.gloss,
            pattern: 0.6 * (1 - dark),
            grain: 0.4,
            flow: flow + t * 0.5,
          }),
        })
      }
      // Thigh swells in the middle; shin starts as a knob at the knee and thins to the foot
      segment(
        root,
        knee,
        0.03,
        (t) => 0.021 + 0.021 * Math.sin(Math.PI * t ** 0.8),
        [
          { bone: parent, from: 0 },
          { bone: upper[s], from: 0.05 },
        ],
        0
      )
      segment(
        knee,
        ankle,
        0.045,
        (t) => 0.017 * (1 - t) ** 0.7 + 0.01 + 0.012 * Math.exp(-((t / 0.08) ** 2)),
        [{ bone: lower[s], from: 0 }],
        0.25
      )
      segment(
        ankle,
        foot,
        -0.012,
        (t) => 0.011 * (1 - t * 0.5) + 0.004 * Math.exp(-((t / 0.15) ** 2)),
        [{ bone: toes[s], from: 0 }],
        0.6
      )
      for (const k of [1, -1]) {
        const p = flip(foot, m)
        tube(out, {
          points: [
            p,
            [p[0] + m * 0.022, p[1] + 0.006, p[2] + k * 0.014],
            [p[0] + m * 0.04, 0.002, p[2] + k * 0.026],
          ],
          radius: (t) => [0.0075 * (1 - t) + 0.0004, 0.0075 * (1 - t) + 0.0004],
          rings: 4,
          sides: 5,
          chain: [{ bone: toes[s], from: 0 }],
          paint: () => ({ color: coat.hornTip, gloss: 0.6 }),
        })
      }
      // Spurs along the shin
      for (const t of [0.35, 0.55, 0.75]) {
        const p: V3 = [
          mix(knee[0], ankle[0], t),
          mix(knee[1], ankle[1], t) + 0.045 * 4 * t * (1 - t),
          mix(knee[2], ankle[2], t),
        ]
        tube(out, {
          points: [
            flip(p, m),
            flip([p[0] - 0.02, p[1] - 0.02, p[2] + 0.004], m),
            flip([p[0] - 0.03, p[1] - 0.045, p[2] + 0.004], m),
          ],
          radius: (v) => [0.009 * T * (1 - v) + 0.0004, 0.009 * T * (1 - v) + 0.0004],
          rings: 3,
          sides: 5,
          chain: [{ bone: lower[s], from: 0 }],
          paint: () => ({ color: coat.points, gloss: 0.5 }),
        })
      }
    }
  })
}
