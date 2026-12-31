/** Creatures with no legs: serpents, and swimmers from slim fish to whales. */

import type { Anatomy } from '@systems/creatures/types'
import type { Blueprint } from './blueprint'
import { skinPaint } from './coat'
import { growHead } from './head'
import { fin } from './ornaments'
import { type Pull, tube } from './surface'
import { add, addScaled, curveAt, mix, normalize, rampAt, scale, type V3 } from './vec'
import { readBuild } from './vertebrate'
import { growWings } from './wings'

export function growSerpent(print: Blueprint): void {
  const b = readBuild(print)
  const rand = print.roll('limbs')
  const { archetype, genes } = print.anatomy
  const wet = archetype === 'aquatic'
  const thick = 0.108 * b.wide ** 0.6 * mix(0.9, 1.15, genes.girth)
  const long = 3.5 * b.long ** 0.8
  const raise = mix(0.3, 0.52, rand()) * mix(1, b.neck, 0.4)
  const hood = archetype === 'terrestrial' && rand() < 0.5 ? mix(0.6, 1, rand()) : 0
  const lie = thick * 0.86
  // Reared neck, then a long body resting on the ground, straight here: the ripple curls it
  const line: V3[] = [
    [0, lie + raise, 0.3],
    [0, lie + raise * 0.82, 0.16],
    [0, lie + raise * 0.34, 0.12],
    [0, lie + 0.01, -0.06],
    [0, lie * 0.98, -0.3],
    ...[0.25, 0.45, 0.65, 0.83, 1].map(
      (t): V3 => [0, mix(lie, 0.014, t ** 1.5), -0.3 - t * (long - 0.5)]
    ),
  ]
  const profile = [0.66, 0.74, 0.86, 1, 1.1, 1.14, 1.08, 0.88, 0.56, 0.02]
  const count = 13
  const bones: number[] = []
  const chain: Array<{ bone: number; from: number }> = []
  // Bones run from the middle of the reared part to the tail; the neck hangs off the first
  const first = 0.3
  const base = print.bone(0, curveAt(line, first))
  let parent = base
  bones.push(base)
  for (let i = 1; i < count; i++) {
    parent = print.bone(parent, curveAt(line, mix(first, 0.98, i / count)))
    bones.push(parent)
  }
  for (const bone of bones.slice(0, 8)) print.solids.push({ bone, radius: thick * 1.1 })
  const neck1 = print.bone(base, curveAt(line, 0.22))
  const neck2 = print.bone(neck1, curveAt(line, 0.1))
  print.rig.neck.push(neck1, neck2)
  print.rig.chest = base
  print.rig.wave = { bones, amount: 1.35, lengths: 1.6, upright: false }
  chain.push({ bone: neck2, from: 0 }, { bone: neck1, from: 0.12 })
  bones.forEach((bone, i) => {
    chain.push({ bone, from: mix(first, 0.98, i / count) })
  })

  const R = 0.165 * b.head * mix(1, 1.15, genes.girth)
  const radius = (t: number): readonly [number, number] => {
    const r = thick * rampAt(profile, t)
    const flare = hood * Math.exp(-(((t - 0.13) / 0.06) ** 2))
    return [Math.max(0.001, r * (1 + 1.5 * flare)), Math.max(0.001, r * 0.94 * (1 - 0.42 * flare))]
  }
  const forward = normalize([0, -0.16, 1])
  const centre: V3 = addScaled(addScaled(curveAt(line, 0), forward, R * 0.45), [0, 1, 0], R * 0.18)
  const [w0, h0] = radius(0.03)
  const top = curveAt(line, 0.07)
  print.add({
    a: addScaled(centre, forward, -0.25 * R),
    b: top,
    ra: [Math.max(w0, R * 0.42), Math.max(h0, R * 0.4)],
    rb: [w0 * 0.8, h0 * 0.8],
    up: [0, 0, -1],
    k: 0.06,
    bone: neck2,
    tag: 'neck',
    flow: [1.5, 1.45],
  })
  growHead(print, { centre, forward, radius: R, parent: neck2, style: 'reptile', flow: 1.5 })
  print.step = 0.036

  print.finish((out) => {
    const { coat } = print
    const scaly = archetype !== 'ethereal' && archetype !== 'crystalline'
    tube(out, {
      points: line,
      radius,
      rings: scaly ? 108 : 72,
      sides: scaly ? 18 : 14,
      relief: scaly
        ? (p, t) => (print.relief?.scale(p) ?? 0) * Math.min(1, t * 20) * (1 - t) ** 0.5
        : undefined,
      up: [0, 0, -1],
      chain,
      paint: (t, angle, _p, n) => {
        // Belly plates: broad pale bands across the underside
        const below = Math.max(0, -Math.cos(angle))
        const plate = 0.88 + 0.12 * Math.sin(t * 260)
        const paint = skinPaint(
          coat,
          {
            up: Math.cos(angle) * 0.9 + n[1] * 0.1,
            far: t > 0.8 ? (t - 0.8) * 4.5 : 0,
            fold: 0,
            face: 0,
            grain: 1,
            flow: 1.4 - t * 1.6,
          },
          print.gloss
        )
        return { ...paint, color: scale(paint.color, mix(1, plate, below)), grain: 1 - below }
      },
    })
    if (wet) {
      // Sea serpents carry a ribbon of fin down the back and a paddle at the tail
      const at = (t: number): V3 => {
        const p = curveAt(line, t)
        return [0, p[1] + radius(t)[1] * 0.8, p[2]]
      }
      const pull = (_u: number, v: number): Pull => {
        const t = mix(0.4, 0.985, v)
        const k = Math.min(count - 1, Math.max(0, ((t - first) / (0.98 - first)) * count))
        const i = Math.floor(k)
        return i + 1 < count
          ? [
              [bones[i], 1 - (k - i)],
              [bones[i + 1], k - i],
            ]
          : [[bones[i], 1]]
      }
      const height = mix(0.11, 0.2, rand())
      fin(print, out, {
        root: (v) => at(mix(0.4, 0.985, v)),
        tip: (v) =>
          add(at(mix(0.4, 0.985, v)), [
            0,
            height * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, v * 0.8 + 0.12))) +
              (v > 0.85 ? 0.05 : 0),
            -0.09,
          ]),
        rays: 13,
        pull,
      })
    }
  })
  growWings(print, { parent: base, root: [thick * 0.6, lie + raise * 0.5, 0.06], row: 0.3 })
}

const finPairs = (sets: Anatomy['limbSets']): number =>
  Math.max(1, Math.floor((sets[0]?.count ?? 2) / 2))

export function growSwimmer(print: Blueprint): void {
  const b = readBuild(print)
  const rand = print.roll('limbs')
  const { bodyType, genes, limbSets, tailType } = print.anatomy
  // Whales beat their flukes up and down; fish sweep their tails side to side
  const whale = bodyType === 'bulky' || (bodyType === 'muscular' && rand() < 0.3)
  const deep = whale ? 1 : ({ sleek: 0.92, muscular: 1.3 }[bodyType as 'sleek' | 'muscular'] ?? 1.1)
  const slim = whale
    ? 1.05
    : ({ sleek: 0.72, muscular: 0.7 }[bodyType as 'sleek' | 'muscular'] ?? 0.8)
  const half = 0.72 * b.long ** 0.8
  const w = 0.2 * b.wide ** 0.7 * slim
  const h = 0.2 * b.tall ** 0.8 * deep
  // Where the body is widest: whales carry their weight forward
  const stations: Array<[z: number, wide: number, high: number, y: number]> = [
    [0.62, 0.78, 0.76, 0],
    [0.34, 1, 1, -0.02],
    [0.02, 0.98, 1, -0.02],
    [-0.32, 0.72, 0.78, 0.01],
    [-0.62, 0.38, 0.44, 0.03],
    [-0.9, whale ? 0.22 : 0.13, whale ? 0.16 : 0.24, 0.04],
  ]
  const spot = (i: number): V3 => [0, stations[i][3] * half, stations[i][0] * half]
  const chest = print.bone(0, spot(1))
  print.rig.chest = chest
  const bones = [chest]
  for (let i = 2; i < stations.length; i++) bones.push(print.bone(bones[bones.length - 1], spot(i)))
  const fluke = print.bone(bones[bones.length - 1], [0, stations[5][3] * half, -0.98 * half])
  print.rig.wave = { bones: [...bones.slice(1), fluke], amount: 0.2, lengths: 0.62, upright: whale }
  for (let i = 0; i < stations.length - 1; i++) {
    const [, wa, ha] = stations[i]
    const [, wb, hb] = stations[i + 1]
    print.add({
      a: spot(i),
      b: spot(i + 1),
      ra: [w * wa * (i < 2 ? b.chest : 1), h * ha * (i < 2 ? b.chest : 1)],
      rb: [w * wb, h * hb],
      caps: [i === 0 ? half * 0.24 : 0.05, 0.05],
      k: 0.016,
      bone: bones[Math.max(0, i - 1)],
      tag: 'trunk',
      flow: [0.9 - i * 0.28, 0.9 - (i + 1) * 0.28],
    })
  }
  if (b.sag > 0.2) {
    print.add({
      a: [0, -h * 0.35, 0.2 * half],
      ra: [w * 0.8, h * 0.72],
      caps: [half * 0.42, half * 0.42],
      k: 0.14,
      bone: chest,
      tag: 'trunk',
      flow: [0.6, 0.6],
    })
  }

  // The head is the front of the body: brow, lips and gill covers, no neck
  const R = Math.min(w * 1.12, h) * mix(0.9, 1.05, genes.head) * 0.95
  const headBone = print.bone(chest, [0, 0, 0.55 * half])
  print.rig.neck.push(headBone)
  const long = mix(0.35, whale ? 0.7 : 1.05, rand() ** 1.4)
  const centre: V3 = [0, 0.02, 0.72 * half]
  const at = (x: number, y: number, z: number): V3 => [x * R, centre[1] + y * R, centre[2] + z * R]
  print.add({
    a: at(0, 0.1, 0.05),
    b: at(0, -0.06, 0.5 + long),
    ra: [0.66 * R, 0.62 * R],
    rb: [0.26 * R, 0.2 * R],
    k: 0.3 * R,
    bone: headBone,
    tag: 'muzzle',
    flow: [1, 1.2],
  })
  const face = growHead(print, {
    centre,
    forward: [0, 0, 1],
    radius: R,
    parent: headBone,
    style: 'fish',
    flow: 1,
  })
  face.reach = 0.5 + long + 0.22
  print.add({
    a: at(0, -0.3, 0.05),
    b: at(0, -0.32, 0.44 + long),
    ra: [0.52 * R, 0.24 * R],
    rb: [0.22 * R, 0.1 * R],
    k: 0.07 * R,
    bone: print.rig.jaw,
    tag: 'jaw',
    flow: [1, 1.2],
  })
  if (!whale) {
    // Gill cover: a plate with a lip behind the cheek
    print.add({
      a: [0.72 * w, centre[1] - 0.05 * R, 0.46 * half],
      ra: [0.32 * w, 0.62 * h],
      caps: [0.12 * half, 0.17 * half],
      k: 0.03,
      bone: headBone,
      twin: headBone,
      tag: 'head',
      flow: [0.95, 0.95],
    })
  }

  // Flesh gathers where the side fins leave the body
  for (let i = 0; i < finPairs(limbSets); i++) {
    print.add({
      a: [0.74 * w * (1 - 0.3 * i), -0.36 * h, (0.36 - 0.58 * i) * half],
      b: [(0.98 * w + 0.03) * (1 - 0.3 * i), -0.5 * h, (0.22 - 0.58 * i) * half],
      ra: [0.07 * (1 - 0.35 * i), 0.055 * (1 - 0.3 * i)],
      rb: [0.075 * (1 - 0.35 * i), 0.018],
      k: 0.09,
      bone: bones[i === 0 ? 0 : 2],
      tag: 'trunk',
      flow: [0.6, 0.6],
    })
  }

  const S = mix(0.85, 1.25, genes.limb)
  const pairs = finPairs(limbSets)
  const finBones = Array.from({ length: pairs }, (_, i) =>
    print.pair(i === 0 ? chest : bones[2], [0.72 * w, -0.3 * h, (0.3 - 0.58 * i) * half])
  )
  const lobes = print.anatomy.tailCount === 2 || tailType === 'fur' ? 0.55 : mix(0.2, 0.45, rand())
  const sail = mix(0.75, 1.3, rand())
  const tailSize = mix(0.75, 1.25, genes.tail)
  print.finish((out, skin) => {
    // Side fins sweep out and back from the skin itself
    for (const [i, pair] of finBones.entries()) {
      for (const s of [0, 1] as const) {
        const m = s === 0 ? 1 : -1
        const bone = pair[s]
        const from: V3 = [0, -0.3 * h, (0.32 - 0.58 * i) * half]
        const hit = skin.cast(from, [m, -0.25, 0])
        if (!hit) continue
        if (print.bones[bone]) print.bones[bone].at = hit.p
        const reach = 0.42 * half * S * (whale ? 1.15 : 0.95) * (i === 0 ? 1 : 0.62)
        const root = addScaled(hit.p, hit.n, -0.045)
        fin(print, out, {
          root: (v) =>
            add(root, [0, 0.02 * (1 - v), mix(0.09, -0.12, v) * half * (i === 0 ? 1 : 0.7)]),
          tip: (v) =>
            add(root, [
              m * reach * mix(1, 0.4, v),
              -reach * mix(0.3, 0.42, v),
              -reach * mix(0.5, 0.95, v),
            ]),
          rays: whale ? 1 : 6,
          pull: [[bone, 1]],
          sag: 0.02 * half,
        })
        print.rig.fins.push({ bone, side: m, row: i })
      }
    }
    if (print.anatomy.spineCount === 0 || whale) {
      // Back fin
      const back = (z: number): V3 =>
        skin.cast([0, 0.02, z * half], [0, 1, 0])?.p ?? [0, h, z * half]
      const start = whale ? -0.2 : 0.3
      const end = whale ? -0.42 : -0.42
      const boneAt = (v: number): Pull => {
        const z = mix(start, end, v)
        return skin.pullAt(back(z))
      }
      const dorsal = Array.from({ length: 9 }, (_, i) => back(mix(start, end, i / 8)))
      const pulls = Array.from({ length: 9 }, (_, i) => boneAt(i / 8))
      const height = (whale ? 0.16 : 0.27) * half * sail
      fin(print, out, {
        root: (v) => add(curveAt(dorsal, v), [0, -0.012, 0]),
        tip: (v) =>
          add(curveAt(dorsal, v), [
            0,
            height *
              (whale
                ? 1 - 0.8 * v
                : 0.45 + 0.75 * Math.sin(Math.PI * Math.min(1, v * 0.7 + 0.18)) - 0.3 * v),
            -height * mix(0.75, 0.55, v),
          ]),
        rays: whale ? 1 : 9,
        pull: (_u, v) => pulls[Math.round(v * 8)],
      })
    }
    // Tail fin: two lobes, upright for fish, level for whales
    const end5 = spot(5)
    const span = 0.4 * half * tailSize
    const lobe = (v: number): V3 => {
      const k = v * 2 - 1
      const spread = Math.sin(k * 1.5) * span
      const swept = -span * (0.35 + lobes * Math.abs(k) ** 1.3 * 1.5)
      return whale ? [spread * 1.15, 0.01, swept] : [0, spread, swept]
    }
    fin(print, out, {
      root: (v) => {
        const k = (v * 2 - 1) * 0.02
        return add(
          end5,
          whale ? [k * half * 3, 0, -0.03 * half] : [0, k * half * 3.4, -0.03 * half]
        )
      },
      tip: (v) => add(end5, lobe(v)),
      rays: whale ? 2 : 10,
      pull: [[fluke, 1]],
    })
  })
  growWings(print, { parent: chest, root: [w * 0.6, h * 0.6, 0.2 * half], row: 0.3 * half })
}
