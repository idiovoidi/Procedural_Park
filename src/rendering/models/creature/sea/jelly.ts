/** Jellyfish: a pulsing, see-through bell with a scalloped rim, ruffled arms and fine threads. */

import type { Blueprint } from '../blueprint'
import { mixColour } from '../head'
import { sheet, tube } from '../surface'
import { mix, scale, smoothstep, type V3 } from '../vec'
import { readBuild } from '../vertebrate'
import { addOar, bead, lightOf, stroke } from './parts'

export function growJelly(print: Blueprint): void {
  const b = readBuild(print)
  const rand = print.roll('limbs')
  const { coat, anatomy } = print
  const { genes, bodyType } = anatomy
  // Flat as a plate, round as a bowl, or tall as a lantern
  const tall = { compact: 0.72, lanky: 1.15, chubby: 0.9 }[bodyType as 'compact'] ?? 0.8
  const w = 0.46 * b.wide ** 0.5
  const h = w * tall
  const bell = print.bone(0, [0, 0, 0])
  print.rig.chest = bell
  print.rig.bell = bell
  print.rig.pulse = 2.6
  print.step = 0.046
  print.gloss = 0.7
  print.grain = 0
  print.opacity = 0.74
  print.add({
    a: [0, 0, 0],
    ra: [w * 0.94, h * 0.86],
    caps: [w * 0.94, w * 0.94],
    k: 0.04,
    bone: bell,
    tag: 'bell',
    flow: [0.5, 0.5],
  })
  print.add({
    a: [0, h * 0.28, 0],
    ra: [w * 0.66, h * 0.72],
    caps: [w * 0.66, w * 0.66],
    k: 0.14,
    bone: bell,
    tag: 'bell',
    flow: [0.7, 0.7],
  })
  // The rim: lappets in a ring, each on its own bone so the edge flicks as the bell squeezes
  const lappets = 16
  for (let i = 0; i < lappets / 2; i++) {
    const a = ((i + 0.5) / lappets) * Math.PI * 2
    const at: V3 = [Math.sin(a) * w * 0.93, -h * 0.3, Math.cos(a) * w * 0.93]
    const pair = print.pair(bell, at)
    print.add({
      a: [at[0], at[1] + 0.02, at[2]],
      b: [at[0] * 1.04, at[1] - h * 0.2, at[2] * 1.04],
      ra: [w * 0.19, 0.036],
      rb: [w * 0.13, 0.024],
      up: [Math.sin(a), 0, Math.cos(a)],
      k: 0.05,
      bone: pair[0],
      twin: pair[1],
      tag: 'bell',
      flow: [0.1, 0],
    })
    for (const side of [0, 1] as const) {
      const flick = 0.32
      addOar(
        print,
        [pair[side]],
        side === 0 ? 1 : -1,
        stroke({
          swing: [Math.cos(a) * flick, 0, -Math.sin(a) * flick],
          rate: 1.2,
          idle: 1,
          phase: 0.6,
        })
      )
    }
  }
  print.add({
    a: [0, -h * 0.72, 0],
    ra: [w * 0.83, h * 0.86],
    caps: [w * 0.83, w * 0.83],
    k: 0.03,
    carve: true,
    bone: bell,
    tag: 'bell',
  })

  const light = lightOf(print)
  const glow = 0.26 + 0.45 * genes.glow
  const petals = rand() < 0.6
  const spokes = 8 + Math.floor(rand() * 3) * 4
  print.tint = (p, n, paint) => {
    const r = Math.hypot(p[0], p[2]) / w
    const a = Math.atan2(p[0], p[2])
    let color = mixColour(mixColour(coat.body, coat.belly, 0.45), coat.accent, 0.75 * r ** 3)
    // Fine lines from the crown to the rim
    color = mixColour(
      color,
      coat.accent,
      0.5 * smoothstep(0.72, 1, Math.cos(a * spokes)) * smoothstep(0.35, 0.8, r)
    )
    let shineBy = glow
    if (petals && n[1] > 0) {
      // Four rings showing through the top, as in a moon jelly
      const k = ((a + Math.PI) / (Math.PI / 2)) % 1
      const q = Math.hypot((k - 0.5) * r * 1.57, r - 0.34)
      const ring = smoothstep(0.075, 0.02, Math.abs(q - 0.13))
      color = mixColour(color, mixColour(coat.accent, light, 0.5), ring * 0.9)
      shineBy += ring * 0.35
    }
    return { ...paint, color, gloss: 1 + shineBy, pattern: 0.35 * (paint.pattern ?? 0) }
  }

  // Ruffled arms in the middle, each on its own line of bones
  const arms = bodyType === 'lanky' ? 3 : 4
  const reach = mix(0.9, 1.7, genes.limb) * (bodyType === 'lanky' ? 1.3 : 1)
  for (let i = 0; i < arms; i++) {
    const a = ((i + 0.5) / arms) * Math.PI * 2
    const c = Math.sin(a)
    const s = Math.cos(a)
    const top = -h * 0.02
    const line = (u: number): V3 => [c * (0.08 + 0.1 * u), top - u * reach, s * (0.08 + 0.1 * u)]
    const bones: number[] = []
    let parent = bell
    for (let k = 0; k < 5; k++) {
      parent = print.bone(parent, line(k / 5))
      bones.push(parent)
    }
    addOar(
      print,
      bones,
      1,
      stroke({
        swing: [0.09, 0, 0.06],
        turn: [-0.04, 0, 0.08],
        rate: 0.8,
        phase: a,
        lag: 0.7,
        idle: 1,
      })
    )
    const twist = mix(3, 7, rand())
    print.finish((out) => {
      // Two ruffles back to back make a frilly rope
      for (const face of [0, Math.PI / 2]) {
        sheet(out, {
          rows: 44,
          columns: 6,
          at: (u, v) => {
            const k = v * 2 - 1
            const [x, y, z] = line(u)
            const wide = 0.1 * Math.sin(Math.PI * Math.min(1, 0.18 + u * 0.82)) ** 0.8 + 0.004
            const turn = a + face + u * twist
            const frill = Math.sin(u * 62 + k * 1.5 + face) * 0.035 * Math.abs(k) ** 1.5
            return [
              x + Math.cos(turn) * k * wide + Math.sin(turn) * frill,
              y,
              z - Math.sin(turn) * k * wide + Math.cos(turn) * frill,
            ]
          },
          pull: (u) => {
            const k = Math.min(3.999, u * 5)
            const j = Math.floor(k)
            return [
              [bones[j], 1 - (k - j)],
              [bones[j + 1], k - j],
            ]
          },
          paint: (u, v) => ({
            color: mixColour(
              mixColour(coat.accent, coat.belly, 0.35 + 0.4 * u),
              light,
              0.35 * Math.abs(v * 2 - 1)
            ),
            gloss: 1 + glow * 1.2,
          }),
        })
      }
    })
  }

  // Threads from the rim, each in its own gentle curve
  const threads = 20
  const fall = mix(1.1, 2, genes.tail)
  for (let i = 0; i < threads; i++) {
    const a = ((i + 0.5) / threads) * Math.PI * 2
    const size = mix(0.6, 1.1, rand())
    const root: V3 = [Math.sin(a) * w * 0.9, -h * 0.42, Math.cos(a) * w * 0.9]
    const out1 = mix(0.95, 1.2, rand())
    const points: V3[] = [
      root,
      [root[0] * out1, root[1] - 0.3 * fall * size, root[2] * out1],
      [root[0] * 0.95, root[1] - 0.65 * fall * size, root[2] * 0.95],
      [root[0] * out1 * 0.9, root[1] - fall * size, root[2] * out1 * 0.9],
    ]
    const bones: number[] = []
    let parent = bell
    for (let k = 0; k < 3; k++) {
      parent = print.bone(parent, points[k])
      bones.push(parent)
    }
    addOar(
      print,
      bones,
      1,
      stroke({
        swing: [0.1 * Math.cos(a), 0, -0.1 * Math.sin(a)],
        turn: [0.07, 0, 0.07],
        rate: 1.2,
        phase: a * 0.5,
        lag: 1,
        idle: 1,
      })
    )
    print.finish((out) => {
      tube(out, {
        points,
        radius: (t) => {
          const r = 0.0085 * (1 - 0.75 * t) * (1 + 0.35 * Math.sin(t * 70)) * (t > 0.99 ? 0.1 : 1)
          return [r, r]
        },
        rings: 24,
        sides: 4,
        chain: bones.map((bone, k) => ({ bone, from: k / 3 })),
        paint: (t) => ({ color: mixColour(coat.accent, light, t), gloss: 1 + glow * 1.5 }),
      })
      if (i % 5 === 0 || genes.glow > 0)
        bead(out, scale(root, 1.01) as V3, 0.016, bones[0], light, 0.5 + 2 * genes.glow)
    })
  }
}
