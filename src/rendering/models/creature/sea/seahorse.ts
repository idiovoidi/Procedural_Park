/** Seahorses and leafy seadragons: ringed armour, a tube of a snout, and a tail that curls. */

import type { Blueprint } from '../blueprint'
import { growHead, mixColour } from '../head'
import { fin } from '../ornaments'
import { PLAIN_SHELL } from '../shell'
import { sheet, tube } from '../surface'
import { add, addScaled, curveAt, mix, normalize, rampAt, smoothstep, sub, type V3 } from '../vec'
import { readBuild } from '../vertebrate'
import { addOar, mirror, stroke } from './parts'

export function growSeahorse(print: Blueprint): void {
  const b = readBuild(print)
  const rand = print.roll('limbs')
  const { coat, anatomy } = print
  const { genes, bodyType } = anatomy
  const dragon = bodyType === 'lanky'
  const thick = 0.115 * mix(0.85, 1.2, genes.girth)
  print.step = 0.036
  print.gloss = 0.3
  print.grain = 0.4
  // From under the head, down the neck and belly to the root of the tail
  const line: V3[] = dragon
    ? [
        [0, 0.56, 0.12],
        [0, 0.42, 0.02],
        [0, 0.2, 0.03],
        [0, 0.02, -0.12],
        [0, -0.1, -0.36],
        [0, -0.16, -0.58],
      ]
    : [
        [0, 0.6, -0.02],
        [0, 0.48, -0.09],
        [0, 0.28, 0.02],
        [0, 0.08, 0.05],
        [0, -0.14, 0],
        [0, -0.32, -0.06],
      ]
  const profile = dragon ? [0.62, 0.6, 0.95, 1.05, 0.75, 0.5] : [0.66, 0.68, 1.12, 1.25, 0.95, 0.62]
  const radius = (t: number): [number, number] => {
    const r = thick * rampAt(profile, t)
    return [r * 0.8 * b.wide ** 0.3, r]
  }
  const chest = print.bone(0, curveAt(line, 0.5))
  print.rig.chest = chest
  const hips = print.bone(chest, curveAt(line, 0.8))
  const neck1 = print.bone(chest, curveAt(line, 0.32))
  const neck2 = print.bone(neck1, curveAt(line, 0.1))
  print.rig.neck.push(neck1, neck2)
  const steps = 9
  for (let i = 0; i < steps; i++) {
    const t0 = i / steps
    const t1 = (i + 1) / steps
    print.add({
      a: curveAt(line, t0),
      b: curveAt(line, t1),
      ra: radius(t0),
      rb: radius(t1),
      up: [0, 0.2, 1],
      k: 0.03,
      bone: t1 < 0.24 ? neck2 : t1 < 0.42 ? neck1 : t1 < 0.75 ? chest : hips,
      tag: 'trunk',
      flow: [1 - t0, 1 - t1],
    })
  }
  // Bony rings all the way down, each with a ridge on every plate
  print.spine = Array.from({ length: 12 }, (_, i) => curveAt(line, 1 - i / 11))
  let total = 0
  for (let i = 1; i < 12; i++) {
    const d = sub(print.spine[i], print.spine[i - 1])
    total += Math.hypot(...d)
  }
  print.shells.push({
    ...PLAIN_SHELL,
    from: -0.05,
    to: total * 0.98,
    cover: () => Math.PI * 0.999,
    thick: 0.004,
    band: total / 15,
    across: 7,
    keel: 0.02,
    lap: 0.012,
    groove: 0.004,
    fade: 1,
  })
  const pale = mixColour(coat.belly, [0.95, 0.9, 0.75], 0.4)
  print.tint = (p, n, paint) => {
    const front = smoothstep(0.1, 0.7, n[2]) * smoothstep(0.62, 0.4, p[1])
    return { ...paint, color: mixColour(paint.color, pale, front * 0.35) }
  }

  const R = 0.135 * mix(0.9, 1.15, genes.head)
  const centre: V3 = add(line[0], [0, R * 0.55, R * 0.42])
  const forward = normalize([0, dragon ? -0.12 : -0.34, 1])
  print.add({
    a: centre,
    ra: [R * 0.66, R * 0.82],
    caps: [R * 0.92, R * 0.92],
    axis: forward,
    k: 0.06,
    bone: neck2,
    tag: 'head',
    flow: [1.1, 1.1],
  })
  const head = growHead(print, {
    centre,
    forward,
    radius: R,
    parent: neck2,
    style: 'soft',
    flow: 1.1,
  })
  const snout = mix(1.5, dragon ? 2.8 : 2, rand())
  const at = (d: number, y = 0): V3 => add(addScaled(centre, forward, d * R), [0, y * R, 0])
  print.add({
    a: at(0.5, -0.12),
    b: at(0.5 + snout, -0.2),
    ra: [R * 0.4, R * 0.42],
    rb: [R * 0.19, R * 0.2],
    k: 0.05,
    bone: head.bone,
    tag: 'head',
    flow: [1.2, 1.4],
  })
  print.add({
    a: at(0.55 + snout, -0.2),
    ra: [R * 0.24, R * 0.27],
    caps: [R * 0.1, R * 0.1],
    axis: forward,
    k: 0.02,
    bone: head.bone,
    tag: 'head',
    flow: [1.4, 1.4],
  })
  // Coronet
  const spikes = 3 + Math.floor(rand() * 3)
  const crown = mix(0.5, 1, rand())
  print.finish((out, skin) => {
    for (let i = 0; i < spikes; i++) {
      const lean = (i / (spikes - 1)) * 2 - 1
      const spot = skin.cast(centre, [0, 1, -0.35 + lean * 0.4])
      if (!spot) continue
      for (const side of [1, -1]) {
        const top = add(spot.p, [
          side * 0.03,
          R * crown * (1.1 - Math.abs(lean) * 0.4),
          lean * 0.05 - 0.02,
        ])
        tube(out, {
          points: [addScaled(spot.p, spot.n, -0.015), add(spot.p, [side * 0.008, R * 0.4, 0]), top],
          radius: (t) => {
            const r = R * 0.15 * (1 - t) ** 0.6 + 0.004
            return [r, r]
          },
          rings: 8,
          sides: 6,
          chain: [{ bone: head.bone, from: 0 }],
          paint: (t) => ({ color: mixColour(coat.body, coat.accent, t), gloss: 0.3 }),
        })
      }
    }
  })

  // The tail: down, then curling forward into a spiral
  const joints = 12
  const reach = mix(0.85, 1.2, genes.tail) * (dragon ? 0.95 : 0.9)
  const points: V3[] = [line[5]]
  let heading = Math.atan2(line[5][2] - line[4][2], -(line[5][1] - line[4][1]))
  const step = (0.98 * reach) / 24
  for (let i = 0; i < 24; i++) {
    // Tighter and tighter toward the tip
    const curl = dragon ? 0.02 + 0.1 * (i / 23) ** 2 : 0.05 + 0.34 * (i / 23) ** 1.4
    heading += curl
    const last = points[points.length - 1]
    points.push([0, last[1] - Math.cos(heading) * step, last[2] + Math.sin(heading) * step])
  }
  points.unshift(line[4])
  const bones: number[] = []
  let parent = hips
  for (let i = 0; i < joints; i++) {
    parent = print.bone(parent, curveAt(points, (i / joints) * 0.96 + 0.03))
    bones.push(parent)
  }
  addOar(
    print,
    bones,
    1,
    stroke({ swing: [0.05, 0.02, 0], rate: 0.6, lag: 0.35, idle: 1, grow: 1.6 })
  )
  const [w0] = radius(0.86)
  print.finish((out) => {
    tube(out, {
      points,
      radius: (t) => {
        const ring = 1 + 0.13 * Math.abs(Math.sin(t * 28 * Math.PI)) * (1 - t * 0.5)
        const r = w0 * 1.02 * (1 - t) ** 0.72 * ring + 0.006
        return [r, r]
      },
      rings: 84,
      sides: 8,
      up: [0, 0, 1],
      chain: [
        { bone: hips, from: 0 },
        ...bones.map((bone, i) => ({ bone, from: (i / joints) * 0.96 + 0.03 })),
      ],
      paint: (t) => ({
        color: mixColour(
          mixColour(coat.body, coat.back, 0.3 + 0.3 * Math.sin(t * 56 * Math.PI)),
          coat.accent,
          0.5 * t
        ),
        gloss: 0.3,
        pattern: 0.6 * (1 - t),
        flow: -t,
      }),
    })
  })

  // Fins like little fans, beating fast: one on the back and one by each cheek
  const flutter = [0.44, 0.54, 0.64].map((t) => print.bone(chest, curveAt(line, t)))
  for (const [i, bone] of flutter.entries()) {
    addOar(print, [bone], 1, stroke({ swing: [0, 0.3, 0], rate: 7, phase: -i * 1.2, idle: 1 }))
  }
  print.finish((out, skin) => {
    const root = Array.from({ length: 7 }, (_, i) => {
      const from = curveAt(line, mix(0.42, 0.66, i / 6))
      return skin.cast(from, [0, 0.1, -1])?.p ?? from
    })
    const high = 0.2 * mix(0.85, 1.2, genes.wing)
    fin(print, out, {
      root: (v) => add(curveAt(root, v), [0, 0, 0.012]),
      tip: (v) =>
        add(curveAt(root, v), [0, 0.05 - 0.09 * v, -high * Math.sin(Math.PI * (0.15 + 0.7 * v))]),
      rays: 9,
      pull: (_u, v) => {
        const k = Math.min(1.999, v * 2)
        const i = Math.floor(k)
        return [
          [flutter[i], 1 - (k - i)],
          [flutter[i + 1], k - i],
        ]
      },
    })
    for (const side of [1, -1]) {
      const spot = skin.cast(addScaled(centre, forward, -R * 0.5), [side, -0.35, -0.1])
      if (!spot) continue
      const bone = print.bone(head.bone, spot.p)
      addOar(print, [bone], side, stroke({ swing: [0, 0.4, 0], rate: 7.5, idle: 1 }))
      fin(print, out, {
        root: (v) => add(spot.p, [-side * 0.01, 0.03 - 0.06 * v, 0]),
        tip: (v) => add(spot.p, [side * 0.05, 0.07 - 0.13 * v, -0.1]),
        rays: 4,
        pull: [[bone, 1]],
      })
    }
  })

  if (!dragon) return
  // Leaves growing from back, belly and tail, so it passes for weed
  const spots: Array<{ t: number; way: V3; size: number }> = [
    { t: 0.12, way: [0, 0.75, -0.7], size: 0.9 },
    { t: 0.38, way: [0, 0.2, -1], size: 1.15 },
    { t: 0.62, way: [0, 0.9, -0.5], size: 1.3 },
    { t: 0.85, way: [0, 1, -0.2], size: 1.2 },
    { t: 0.45, way: [0, -0.5, 1], size: 0.8 },
    { t: 0.72, way: [0, -1, 0.3], size: 1.15 },
    { t: 0.95, way: [0, -1, 0], size: 1 },
  ]
  for (const [i, { t, way, size }] of spots.entries()) {
    const root = curveAt(line, t)
    const long = 0.3 * size * mix(0.8, 1.2, rand())
    const bone = print.bone(t < 0.25 ? neck2 : t < 0.7 ? chest : hips, root)
    const end = print.bone(bone, addScaled(root, normalize(way), long * 0.6))
    addOar(
      print,
      [bone, end],
      1,
      stroke({ swing: [0.14, 0.12, 0], rate: 0.9, phase: i * 1.3, idle: 1 })
    )
    const d = normalize(way)
    const across = normalize([0, d[2], -d[1]])
    print.finish((out) => {
      for (const side of [1, -1]) {
        const splay = side * 0.45
        sheet(out, {
          rows: 14,
          columns: 6,
          at: (u, v) => {
            const k = v * 2 - 1
            // Stalk, then a ragged leaf
            const leaf = smoothstep(0.25, 0.5, u) * Math.sin(Math.PI * Math.min(1, 0.2 + u * 0.8))
            const wide = long * (0.03 + 0.24 * leaf * (1 + 0.35 * Math.sin(u * 24)))
            const p = addScaled(root, d, 0.05 + u * long)
            return mirror(
              add(addScaled(p, across, k * wide + 0.12 * long * u * u), [
                Math.abs(splay) * long * u * 0.9 + 0.012 * Math.sin(u * 9 + k * 2),
                0,
                0,
              ]),
              side
            )
          },
          pull: (u) => (u < 0.5 ? [[bone, 1]] : [[end, 1]]),
          paint: (u, v) => ({
            color: mixColour(
              mixColour(coat.body, coat.accent, smoothstep(0.2, 0.9, u)),
              coat.back,
              0.6 * smoothstep(0.12, 0, Math.abs(v - 0.5))
            ),
            gloss: 0.25,
            pattern: 0.4,
          }),
        })
      }
    })
  }
}
