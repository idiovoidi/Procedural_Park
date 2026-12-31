/** Octopuses, squid and shelled nautiluses: soft bodies with a crown of arms. */

import type { Blueprint } from '../blueprint'
import { growHead, mixColour } from '../head'
import { fin } from '../ornaments'
import type { Paint } from '../surface'
import { tube } from '../surface'
import { add, mix, normalize, scale, smoothstep, type V3 } from '../vec'
import { readBuild } from '../vertebrate'
import { addOar, growArm, lightOf, stroke } from './parts'

/** Pale discs in two rows down the inner side of an arm. */
const suckers =
  (print: Blueprint, count: number) =>
  (t: number, angle: number, paint: Paint): Paint => {
    const inner = smoothstep(-0.35, -0.75, Math.cos(angle))
    if (inner <= 0) return paint
    const row = Math.sin(angle) > 0 ? 0 : Math.PI
    const disc = smoothstep(-0.1, 0.5, Math.sin(t ** 0.8 * count * 6.28 + row))
    const pale = mixColour(print.coat.belly, [0.9, 0.82, 0.78], 0.5)
    return {
      ...paint,
      color: mixColour(paint.color, scale(pale, 0.55 + 0.45 * disc), inner),
      pattern: 0,
    }
  }

export function growOctopus(print: Blueprint): void {
  const b = readBuild(print)
  const rand = print.roll('limbs')
  const { genes, bodyType } = print.anatomy
  const lanky = bodyType === 'lanky'
  const w = 0.2 * b.wide ** 0.5
  const sac = 0.3 * b.tall ** 0.5 * (lanky ? 1.25 : 1)
  print.step = 0.04
  print.gloss = 0.4
  print.grain = 0.5
  const chest = print.bone(0, [0, 0, 0])
  print.rig.chest = chest
  const mantle = print.bone(chest, [0, 0.16, -0.1])
  print.rig.bell = mantle
  print.rig.pulse = 1.1
  // Head between the arms and the sac, which leans back and up
  print.add({
    a: [0, 0.03, 0.02],
    b: [0, 0.17, -0.04],
    ra: [w * 0.82, w * 0.78],
    rb: [w * 0.72, w * 0.72],
    up: [0, 0, 1],
    k: 0.05,
    bone: chest,
    tag: 'trunk',
    flow: [0.5, 0.7],
  })
  const lean = mix(0.7, 1.5, rand())
  const back = normalize([0, 1, -lean])
  const at = (d: number): V3 => [0, 0.22 + back[1] * d, -0.08 + back[2] * d]
  print.add({
    a: at(0),
    b: at(sac * 0.55),
    ra: [w * 0.82, w * 0.8],
    rb: [w * 1.18, w * 1.08],
    caps: [0.1, sac * 0.72],
    up: [0, 0, 1],
    k: 0.1,
    bone: mantle,
    tag: 'trunk',
    flow: [0.8, 1.3],
  })
  growHead(print, {
    centre: [0, 0.155, 0.0],
    forward: [0, 0, 1],
    radius: w * 0.92,
    parent: chest,
    style: 'soft',
    flow: 0.8,
  })
  // Raised eye turrets
  print.add({
    a: [w * 0.62, 0.205, 0.05],
    ra: [w * 0.34, w * 0.34],
    caps: [w * 0.36, w * 0.36],
    k: 0.06,
    bone: print.rig.head,
    twin: print.rig.head,
    tag: 'head',
    flow: [0.8, 0.8],
  })
  // Skin stretched between the roots of the arms
  print.add({
    a: [0, -0.07, 0.02],
    ra: [w * 1.65, 0.05],
    caps: [w * 1.65, w * 1.65],
    k: 0.12,
    bone: chest,
    tag: 'trunk',
    flow: [0.4, 0.4],
  })
  const reach = mix(0.95, 1.45, genes.limb) * (lanky ? 1.2 : 1)
  const thick = 0.062 * mix(0.85, 1.2, genes.girth) * (bodyType === 'muscular' ? 1.2 : 1)
  for (let i = 0; i < 4; i++) {
    const a = ((i + 0.5) / 4) * Math.PI
    const [s, c] = [Math.sin(a), Math.cos(a)]
    const r = reach * mix(0.85, 1.12, rand())
    const drop = mix(0.25, 0.5, rand())
    const curl = mix(-1, 1, rand())
    const along = (d: number, y: number, side: number): V3 => [
      Math.max(0.01, s * d * r + c * side * r),
      y * r - 0.06,
      c * d * r - s * side * r + 0.02,
    ]
    growArm(print, {
      parents: chest,
      points: [
        along(0.08, 0, 0),
        along(0.26, 0.02, 0),
        along(0.46, -drop * 0.6, curl * 0.06),
        along(0.62, -drop, curl * 0.14),
        along(0.76, -drop * 0.86, curl * 0.26),
        along(0.78, -drop * 0.52, curl * 0.34),
        along(0.68, -drop * 0.4, curl * 0.33),
      ],
      radius: (t) => {
        const v = thick * (1.25 - 0.35 * t) * (1 - t) ** 0.62 + 0.003
        return [v, v * 0.92]
      },
      joints: 7,
      melt: 0.3,
      k: 0.09,
      rings: 40,
      sides: 11,
      flow: 0.4,
      far: 0.45,
      stroke: stroke({
        swing: [0.1 * c, 0.1, -0.1 * s],
        turn: [0.06 * c, 0, -0.06 * s],
        rate: 0.9,
        phase: i * 1.7 + rand() * 2,
        lag: 0.65,
        grow: 1.9,
        idle: 0.75,
      }),
      paint: suckers(print, 24),
    })
  }
}

export function growSquid(print: Blueprint): void {
  const b = readBuild(print)
  const rand = print.roll('limbs')
  const { anatomy } = print
  const { genes } = anatomy
  const long = 0.72 * b.long ** 0.7
  const w = 0.17 * b.wide ** 0.5
  print.step = 0.042
  print.gloss = 0.55
  print.grain = 0.2
  const chest = print.bone(0, [0, 0, 0.1])
  print.rig.chest = chest
  const rear = print.bone(chest, [0, 0, -long * 0.55])
  // A torpedo that comes to a point behind
  print.add({
    a: [0, 0, 0.12],
    b: [0, 0, -long * 0.4],
    ra: [w * 0.92, w * 0.88],
    rb: [w, w * 0.94],
    caps: [0.05, 0.05],
    k: 0.03,
    bone: chest,
    tag: 'trunk',
    flow: [0.7, 0.3],
  })
  print.add({
    a: [0, 0, -long * 0.4],
    b: [0, 0, -long * 0.98],
    ra: [w, w * 0.94],
    rb: [w * 0.12, w * 0.12],
    caps: [0.05, 0.05],
    k: 0.05,
    bone: rear,
    tag: 'trunk',
    flow: [0.3, -0.2],
  })
  const R = w * 0.88
  growHead(print, {
    centre: [0, 0, 0.27],
    forward: [0, 0, 1],
    radius: R,
    parent: chest,
    style: 'soft',
    flow: 0.9,
  })
  print.add({
    a: [0, 0, 0.17],
    b: [0, 0, 0.4],
    ra: [R * 0.8, R * 0.78],
    rb: [R * 0.72, R * 0.66],
    k: 0.022,
    bone: print.rig.head,
    tag: 'trunk',
    flow: [0.9, 1],
  })
  const reach = mix(0.55, 0.9, genes.limb)
  const from = 0.42
  for (let i = 0; i < 4; i++) {
    const a = ((i + 0.5) / 4) * Math.PI
    const [s, c] = [Math.sin(a), Math.cos(a)]
    const r = reach * mix(0.85, 1.1, rand())
    const p = (z: number, out: number): V3 => [Math.max(0.008, s * out), c * out, from + z * r]
    growArm(print, {
      parents: print.rig.head,
      points: [
        p(-0.05, R * 0.38),
        p(0.25, R * 0.62),
        p(0.6, R * 1),
        p(0.85, R * 1.1),
        p(1, R * 0.75),
      ],
      radius: (t) => {
        const v = 0.036 * (1 - t) ** 0.7 + 0.002
        return [v, v]
      },
      joints: 5,
      melt: 0.14,
      k: 0.035,
      rings: 24,
      sides: 8,
      up: [s, c, 0],
      flow: 1,
      far: 0.5,
      stroke: stroke({
        swing: [0.07 * c, -0.07 * s, 0],
        turn: [0.05, 0.05, 0],
        rate: 1,
        phase: i * 0.9,
        lag: 0.7,
        idle: 0.8,
      }),
      paint: suckers(print, 18),
    })
  }
  // Two long feeding tentacles that end in clubs
  const far = reach * mix(1.5, 2.1, genes.tail)
  growArm(print, {
    parents: print.rig.head,
    points: [
      [R * 0.3, -R * 0.2, from - 0.04],
      [R * 0.8, -R * 0.45, from + far * 0.35],
      [R * 1.7, -R * 0.75, from + far * 0.7],
      [R * 1.5, -R * 0.35, from + far],
    ],
    radius: (t) => {
      const club = smoothstep(0.76, 0.86, t) * smoothstep(1.01, 0.9, t)
      return [0.012 + club * 0.034, 0.012 + club * 0.012]
    },
    joints: 6,
    melt: 0.06,
    k: 0.02,
    rings: 34,
    sides: 7,
    flow: 1,
    stroke: stroke({ swing: [0.06, 0.08, 0], turn: [0.05, 0, 0], rate: 0.8, lag: 0.7, idle: 0.8 }),
  })
  const light = lightOf(print)
  print.tint = (p, _n, paint) => {
    // Rows of little lights along the sides of rare ones
    if (genes.glow <= 0) return paint
    const z = p[2] * 16
    const side = Math.abs(p[1] / w + 0.25)
    const dot = smoothstep(0.32, 0.16, Math.hypot(z - Math.round(z), side * 2.2))
    return dot > 0
      ? { ...paint, color: mixColour(paint.color, light, dot), gloss: 1 + 2 * dot * genes.glow }
      : paint
  }
  // Fins like a paper dart, rippling front to back
  const span = mix(0.26, 0.42, genes.wing)
  const start = -long * 0.42
  const end = -long * 1.02
  for (const side of [1, -1]) {
    const bones = [0.15, 0.5, 0.85].map((v) =>
      print.bone(rear, [side * w * 0.4, 0, mix(start, end, v)])
    )
    for (const [k, bone] of bones.entries()) {
      addOar(
        print,
        [bone],
        side,
        stroke({ swing: [0, 0, 0.32], rate: 1.6, phase: -k * 1.1, idle: 0.8 })
      )
    }
    print.finish((out, skin) => {
      const edge = Array.from({ length: 9 }, (_, i) => {
        const z = mix(start, end * 0.97, i / 8)
        return skin.cast([0, 0, z], [side, 0.05, 0])?.p ?? ([0, 0, z] as V3)
      })
      const on = (v: number): V3 => {
        const k = Math.min(7.999, v * 8)
        const i = Math.floor(k)
        return edge[i].map((x, a) => mix(x, edge[i + 1][a], k - i)) as V3
      }
      fin(print, out, {
        root: (v) => add(on(v), [-side * 0.02, 0, 0]),
        tip: (v) =>
          add(on(v), [side * span * Math.sin(Math.PI * v ** 0.8) ** 0.8, 0, -0.1 * v + 0.02]),
        rays: 1,
        pull: (_u, v) => {
          const k = Math.min(1.999, v * 2)
          const i = Math.floor(k)
          return [
            [bones[i], 1 - (k - i)],
            [bones[i + 1], k - i],
          ]
        },
      })
    })
  }
}

export function growNautilus(print: Blueprint): void {
  const b = readBuild(print)
  const rand = print.roll('limbs')
  const { coat, anatomy } = print
  const { genes, torsoShape, bodyType } = anatomy
  // Smooth and flamed like a nautilus, or ribbed like an ammonite
  const ribbed = torsoShape === 'capsule'
  const R = 0.42 * mix(0.9, 1.12, genes.girth)
  const fat = (ribbed ? 0.62 : 0.85) * b.wide ** 0.3 * (bodyType === 'bulky' ? 1.15 : 1)
  print.step = 0.04
  print.gloss = 0.35
  print.grain = 0.3
  const chest = print.bone(0, [0, 0, 0])
  print.rig.chest = chest
  // The mouth of the shell faces forward and a little down; the coil sits above and behind
  const centre: V3 = [0, R * 0.52, -R * 0.62]
  const turns = ribbed ? 3 : 2.3
  const grow = ribbed ? 0.17 : 0.24
  const span = turns * Math.PI * 2
  const start = -0.2
  const coil = (t: number): { p: V3; r: number } => {
    const back = (1 - t) * span
    const r = R * Math.exp(-grow * back)
    const a = start + back
    return { p: [0, centre[1] - Math.cos(a) * r * 0.62, centre[2] - Math.sin(a) * r * 0.62], r }
  }
  const rib = ribbed ? 0.06 : 0.008
  print.finish((out) => {
    const rings = 120
    const points = Array.from({ length: rings + 1 }, (_, i) => coil(i / rings).p)
    tube(out, {
      points,
      radius: (t) => {
        const { r } = coil(t)
        const wave = 1 + rib * Math.sin((1 - t) * span * (ribbed ? 9 : 14))
        const lip = 1 + 0.05 * smoothstep(0.985, 1, t)
        return [r * 0.62 * fat * wave * lip, r * 0.56 * wave * lip]
      },
      rings,
      sides: 26,
      up: [0, -1, 0],
      chain: [{ bone: chest, from: 0 }],
      paint: (t, angle) => {
        const cream = mixColour(coat.belly, [0.86, 0.78, 0.66], 0.65)
        const outer = 0.5 + 0.5 * Math.cos(angle)
        const beat = Math.sin((1 - t) * span * 4.6 + Math.sin(angle * 3 + t * 40) * 0.5)
        const flame =
          smoothstep(-0.05, 0.25, beat - 0.9 * (1 - outer) + 0.35) * smoothstep(1, 0.86, t)
        const dark = mixColour(coat.accent, coat.back, 0.35)
        const base = ribbed
          ? mixColour(mixColour(cream, coat.body, 0.6), dark, 0.5 - 0.5 * beat * 0.4)
          : mixColour(cream, dark, flame)
        const groove = Math.sin((1 - t) * span * (ribbed ? 9 : 14))
        return { color: scale(base, 0.9 + (ribbed ? 0.16 : 0.03) * groove), gloss: 0.55 }
      },
    })
  })
  // The animal fills the opening: a hood, a face and a beard of arms
  const mouth = coil(1).p
  const m = R * 0.56
  print.add({
    a: [0, mouth[1] + 0.005, mouth[2] - 0.05],
    b: [0, mouth[1] - 0.01, mouth[2] + 0.12],
    ra: [m * fat * 1.02, m * 0.9],
    rb: [m * fat * 0.76, m * 0.66],
    caps: [0.05, 0.06],
    k: 0.03,
    bone: chest,
    tag: 'trunk',
    flow: [0.6, 0.8],
  })
  print.add({
    a: [0, mouth[1] + m * 0.6, mouth[2] + 0.02],
    b: [0, mouth[1] + m * 0.42, mouth[2] + 0.17],
    ra: [m * fat * 0.66, m * 0.3],
    rb: [m * fat * 0.5, m * 0.18],
    k: 0.05,
    bone: chest,
    tag: 'trunk',
    flow: [0.9, 1],
  })
  growHead(print, {
    centre: [0, mouth[1] - 0.01, mouth[2] + 0.06],
    forward: [0, 0, 1],
    radius: m * 0.98,
    parent: chest,
    style: 'soft',
    flow: 0.9,
  })
  const reach = mix(0.28, 0.5, genes.limb) * (ribbed ? 1.35 : 1)
  for (let i = 0; i < 9; i++) {
    const row = i % 3
    const x = (0.12 + 0.26 * (i % 3) + 0.08 * rand()) * m * fat
    const y = mouth[1] - m * (0.02 + 0.26 * Math.floor(i / 3))
    const z = mouth[2] + 0.13
    const r = reach * mix(0.7, 1.1, rand())
    growArm(print, {
      parents: print.rig.head,
      points: [
        [x, y, z - 0.06],
        [x * 1.2, y - 0.02, z + r * 0.4],
        [x * 1.5, y - r * 0.3, z + r * 0.75],
        [x * 1.6, y - r * 0.55 + 0.03 * row, z + r * 0.8],
      ],
      radius: (t) => {
        const v = 0.021 * (1 - t) ** 0.6 + 0.002
        return [v, v]
      },
      joints: 3,
      melt: 0.12,
      k: 0.02,
      rings: 14,
      sides: 6,
      far: 0.3,
      stroke: stroke({
        swing: [0.14, 0.06, 0],
        turn: [0, 0.08, 0],
        rate: 1,
        phase: rand() * 6,
        lag: 0.8,
        idle: 1,
      }),
      paint: (t, _a, paint) => ({
        ...paint,
        color: mixColour(paint.color, coat.belly, 0.35 * (0.5 + 0.5 * Math.sin(t * 60))),
      }),
    })
  }
}
