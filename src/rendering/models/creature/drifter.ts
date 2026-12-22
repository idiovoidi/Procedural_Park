/** Creatures that hang in the air: soft bells trailing tendrils, and living geodes. */

import type { Blueprint } from './blueprint'
import { skinPaint } from './coat'
import { growHead, mixColour } from './head'
import { crystal, sheet, tube } from './surface'
import { growTails } from './tail'
import { add, addScaled, mix, normalize, scale, type V3 } from './vec'
import { readBuild } from './vertebrate'
import { growWings } from './wings'

export function growFloater(print: Blueprint): void {
  const b = readBuild(print)
  const rand = print.roll('limbs')
  const { anatomy, coat } = print
  const { genes, torsoShape, limbSets, hasHead } = anatomy
  const w = 0.42 * b.wide ** 0.6
  const h = 0.4 * b.tall ** 0.8
  const long = 0.42 * b.long ** 0.5
  const bell = print.bone(0, [0, 0, 0])
  print.rig.chest = bell
  print.rig.bell = bell
  const flow = (a: number) => [a, a] as const
  print.gloss = Math.max(print.gloss, 0.25)
  print.step = 0.055

  const puffy = torsoShape === 'cloud'
  print.add({
    a: [0, 0.02, 0],
    ra: [w, h],
    caps: [long, long],
    k: 0.05,
    bone: bell,
    tag: 'bell',
    flow: flow(0.5),
  })
  if (puffy) {
    // Swollen lobes melted into the dome, no two alike
    const lobes = 5
    for (let i = 0; i < lobes; i++) {
      const a = (i / (lobes - 1)) * Math.PI + 0.2
      const r = mix(0.42, 0.62, rand())
      print.add({
        a: [
          Math.max(0, Math.sin(a)) * w * 0.62,
          h * mix(0.05, 0.42, rand()),
          Math.cos(a) * long * 0.68,
        ],
        ra: [w * r, h * r * 1.05],
        caps: [long * r, long * r],
        k: 0.09,
        bone: bell,
        tag: 'bell',
        flow: flow(mix(0.3, 0.8, i / lobes)),
      })
    }
    print.add({
      a: [0, h * 0.62, -0.05],
      ra: [w * 0.55, h * 0.5],
      caps: [long * 0.55, long * 0.55],
      k: 0.1,
      bone: bell,
      tag: 'bell',
      flow: flow(0.4),
    })
  }
  // A lip around the rim, and the hollow underneath
  print.add({
    a: [0, -h * 0.4, 0],
    ra: [w * 1.05, h * 0.2],
    caps: [long * 1.05, long * 1.05],
    k: 0.1,
    bone: bell,
    tag: 'bell',
    flow: flow(0.1),
  })
  print.add({
    a: [0, -h * 0.98, 0],
    ra: [w * 0.82, h * 0.62],
    caps: [long * 0.82, long * 0.82],
    k: 0.05,
    carve: true,
    bone: bell,
    tag: 'bell',
  })

  if (hasHead) {
    growHead(print, {
      centre: [0, h * 0.02, long * 0.32],
      forward: [0, 0, 1],
      radius: w * 0.62 * mix(0.92, 1.1, genes.head),
      parent: bell,
      style: 'none',
      flow: 0.9,
    })
  }

  // Ruffled skirt hanging from the rim
  const waves = 9 + Math.floor(rand() * 5)
  const skirt = mix(0.1, 0.2, rand())
  print.finish((out) => {
    const at = (u: number, v: number): V3 => {
      const a = v * Math.PI * 2
      const ripple = Math.sin(a * waves) * 0.045 * u
      const r = 0.98 + 0.1 * Math.sin(u * 2) + ripple
      return [
        Math.sin(a) * w * r,
        -h * 0.5 - u * skirt + Math.cos(a * waves) * 0.018 * u,
        Math.cos(a) * long * r,
      ]
    }
    sheet(out, {
      rows: 5,
      columns: waves * 6,
      at,
      pull: () => [[bell, 1]],
      paint: (u, v) => ({
        color: mixColour(
          mixColour(coat.body, coat.accent, u),
          coat.belly,
          0.35 + 0.35 * Math.sin(v * Math.PI * 2 * waves)
        ),
        gloss: 0.3,
        pattern: 0.2,
        flow: 0.1,
      }),
    })
  })

  // Tendrils in a ring, and frilled arms in the middle
  const count = limbSets[0]?.count ?? 4
  const reach = 0.95 * mix(0.8, 1.3, genes.limb)
  for (let i = 0; i < count; i++) {
    const a = Math.PI / 2 + (i / count) * Math.PI * 2
    const c = Math.cos(a)
    const s = Math.sin(a)
    const size = mix(0.8, 1.12, rand())
    const root: V3 = [c * w * 0.62, -h * 0.42, s * long * 0.62]
    const curl = mix(-0.12, 0.2, rand())
    const points: V3[] = [
      root,
      add(root, [c * 0.12, -0.24 * reach * size, s * 0.12]),
      add(root, [c * 0.17, -0.52 * reach * size, s * 0.17]),
      add(root, [c * 0.1 - s * curl * 0.5, -0.8 * reach * size, s * 0.1 + c * curl * 0.5]),
      add(root, [c * 0.2 - s * curl, -1.0 * reach * size, s * 0.2 + c * curl]),
    ]
    const bones: number[] = []
    let parent = bell
    for (let k = 0; k < 4; k++) {
      parent = print.bone(parent, points[k])
      bones.push(parent)
    }
    print.rig.tendrils.push({ bones, angle: a })
    print.finish((out) => {
      tube(out, {
        points: [addScaled(root, [0, 1, 0], 0.06), ...points],
        radius: (t) => {
          const r =
            0.052 * (1 - t) ** 0.8 * (1 + 0.5 * Math.exp(-((t / 0.12) ** 2))) +
            0.0045 * (t < 0.985 ? 1 : 0.1)
          return [r, r]
        },
        rings: 22,
        sides: 8,
        chain: [
          { bone: bell, from: 0 },
          ...bones.map((bone, k) => ({ bone, from: 0.05 + k * 0.23 })),
        ],
        paint: (t, angle, _p, n) => {
          const paint = skinPaint(
            coat,
            { up: n[1] * 0.4 + 0.3, far: t, fold: 0.25 * (1 - t), face: 0, grain: 0.3, flow: t },
            0.3
          )
          // Pale suckers down the inside
          const inner = Math.max(0, -Math.cos(angle)) * (0.5 + 0.5 * Math.sin(t * 90))
          return { ...paint, color: mixColour(paint.color, coat.belly, inner * 0.7), pattern: 0.4 }
        },
      })
    })
  }
  print.finish((out) => {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5
      const c = Math.cos(a) * 0.09
      const s = Math.sin(a) * 0.09
      const length = 0.55 * reach
      sheet(out, {
        rows: 14,
        columns: 4,
        at: (u, v) => {
          const wide = 0.075 * Math.sin(Math.PI * Math.min(1, 0.25 + u * 0.75))
          const k = v * 2 - 1
          const frill = Math.sin(u * 30 + k * 2) * 0.03 * Math.abs(k)
          return [
            c * (1 + u) + Math.cos(a + 1.57) * k * wide + Math.cos(a) * frill,
            -h * 0.35 - u * length,
            s * (1 + u) + Math.sin(a + 1.57) * k * wide + Math.sin(a) * frill,
          ]
        },
        pull: () => [[bell, 1]],
        paint: (u) => ({ color: mixColour(coat.accent, coat.belly, 0.3 + 0.5 * u), gloss: 0.3 }),
      })
    }
  })

  growTails(print, {
    parent: bell,
    root: [0, -h * 0.25, -long * 0.9],
    direction: [0, -0.2, -1],
    length: mix(0.4, 0.8, genes.tail),
    girth: [0.06, 0.06],
    lift: 0.8,
    flow: -0.1,
    floor: -9,
  })
  growWings(print, { parent: bell, root: [w * 0.8, h * 0.25, -0.05], row: 0.24 })
}

export function growCluster(print: Blueprint): void {
  const b = readBuild(print)
  const rand = print.roll('limbs')
  const { anatomy, coat } = print
  const { genes, torsoShape, limbSets, hasHead } = anatomy
  const w = 0.3 * b.wide ** 0.6
  const h = 0.36 * b.tall ** 0.8
  const long = 0.3 * b.long ** 0.5
  const core = print.bone(0, [0, 0, 0])
  print.rig.chest = core
  const flow = (a: number) => [a, a] as const
  const boxy = torsoShape === 'box'

  // A stone body with a heavy brow, narrowing below, as if broken out of rock
  print.faceted = true
  print.grain = 0.6
  print.step = 0.085
  print.add({
    a: [0, 0, 0],
    ra: [w * 0.92, h * 0.66],
    caps: [long * 0.92, long * 0.92],
    k: 0.05,
    bone: core,
    tag: 'bell',
    flow: flow(0.5),
  })
  print.add({
    a: [0, -h * 0.3, -0.02],
    b: [0, -h * 0.85, -0.05],
    ra: [w * 0.66, long * 0.66],
    rb: [w * 0.2, long * 0.2],
    up: [0, 0, 1],
    k: 0.12,
    bone: core,
    tag: 'bell',
    flow: [0.4, 0],
  })
  const lumps = boxy ? 6 : 4
  for (let i = 0; i < lumps; i++) {
    const a = (i / (lumps - 1)) * Math.PI
    const r = mix(0.4, 0.62, rand())
    print.add({
      a: [Math.sin(a) * w * 0.7, h * mix(0.1, 0.5, rand()), Math.cos(a) * long * 0.55 - 0.05],
      ra: [w * r, h * r * 0.8],
      caps: [long * r, long * r],
      k: boxy ? 0.05 : 0.08,
      bone: core,
      tag: 'bell',
      flow: flow(mix(0.4, 0.9, rand())),
    })
  }
  if (hasHead) {
    growHead(print, {
      centre: [0, -0.02 * h, long * 0.25],
      forward: [0, 0, 1],
      radius: w * 0.78 * mix(0.92, 1.1, genes.head),
      parent: core,
      style: 'none',
      flow: 0.9,
    })
  }

  // Crystals breaking out all over it, a tall crown on top and a fringe below, leaving the face
  const crowns = 30
  print.finish((out, skin) => {
    for (let i = 0; i < crowns; i++) {
      // Even cover from the top down
      const y = 1 - (1.85 * (i + 0.3)) / crowns
      const ring = Math.sqrt(Math.max(0, 1 - y * y))
      const a = i * 2.39996 + 0.6
      const direction = normalize([Math.sin(a) * ring, y, Math.cos(a) * ring - 0.12])
      if (hasHead && direction[2] > 0.38 && y < 0.75) continue
      const spot = skin.cast([0, 0, -0.02], direction)
      if (!spot) continue
      const top = Math.max(0, y)
      const size = mix(0.17, 0.5, top ** 1.4) * mix(0.75, 1.25, rand()) * mix(0.85, 1.2, genes.limb)
      const lean = normalize(
        add(add(scale(direction, 1.4), scale(spot.n, 0.6)), [0, 0.45 * Math.sign(y + 0.2), -0.1])
      )
      const root = addScaled(spot.p, lean, -0.25 * size)
      crystal(
        out,
        root,
        lean,
        { length: size * 1.2, radius: size * mix(0.15, 0.24, rand()) },
        [[core, 1]],
        coat.crystal,
        rand() * 6
      )
      // A smaller one leaning off its side
      if (i % 2 === 0) {
        const off = normalize(
          add(lean, [mix(-0.8, 0.8, rand()), mix(-0.2, 0.5, rand()), mix(-0.6, 0.6, rand())])
        )
        crystal(
          out,
          root,
          off,
          { length: size * 0.85, radius: size * 0.13 },
          [[core, 1]],
          coat.crystal,
          rand() * 6
        )
      }
    }
  })

  // Loose shards that circle the body: its limbs
  const count = limbSets[0]?.count ?? 6
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + 0.4
    const up = Math.sin(i * 2.3) * 0.32
    const r = mix(0.56, 0.74, rand())
    const at: V3 = [Math.sin(a) * r, up * h - 0.04, Math.cos(a) * r * 0.95]
    const size = 0.17 * mix(0.8, 1.35, rand()) * mix(0.8, 1.25, genes.limb)
    const bone = print.bone(0, at)
    print.rig.orbit.push({ bone, phase: a })
    const turn = rand() * 6
    print.finish((out) => {
      const axis = normalize([Math.sin(a) * 0.35, 1, Math.cos(a) * 0.35])
      // Pointed at both ends
      crystal(
        out,
        addScaled(at, axis, -0.1 * size),
        axis,
        { length: size, radius: size * 0.2 },
        [[bone, 1]],
        coat.crystal,
        turn
      )
      crystal(
        out,
        addScaled(at, axis, 0.1 * size),
        scale(axis, -1),
        { length: size * 0.72, radius: size * 0.2 },
        [[bone, 1]],
        coat.crystal,
        turn
      )
    })
  }

  growTails(print, {
    parent: core,
    root: [0, -h * 0.35, -long * 0.75],
    direction: [0, -0.1, -1],
    length: mix(0.35, 0.65, genes.tail),
    girth: [0.05, 0.05],
    lift: 0.8,
    flow: -0.1,
    floor: -9,
  })
  growWings(print, { parent: core, root: [w * 0.8, h * 0.3, -0.06], row: 0.2 })
}
