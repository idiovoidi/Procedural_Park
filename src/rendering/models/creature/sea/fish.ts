/** Long fish and strange ones: eels and ribbonfish, and the toothy glowers of the deep. */

import type { Blueprint } from '../blueprint'
import { growHead, mixColour } from '../head'
import { fin } from '../ornaments'
import { type Pull, tube } from '../surface'
import { add, addScaled, clamp, mix, normalize, rampAt, scale, smoothstep, type V3 } from '../vec'
import { readBuild } from '../vertebrate'
import { addOar, bead, lightOf, mirror, stroke } from './parts'

export function growEel(print: Blueprint): void {
  const b = readBuild(print)
  const rand = print.roll('limbs')
  const { coat, anatomy } = print
  const { genes, bodyType } = anatomy
  // Ribbonfish with a crest, thick-necked morays, and slim ribbon eels
  const ribbon = bodyType === 'lanky'
  const moray = bodyType === 'muscular'
  const long = (ribbon ? 3 : moray ? 2.1 : 2.6) * b.long ** 0.5
  const high = (ribbon ? 0.15 : moray ? 0.145 : 0.095) * mix(0.88, 1.15, genes.girth)
  const wide = high * (ribbon ? 0.46 : moray ? 0.78 : 0.86)
  print.step = 0.042
  print.gloss = 0.5
  print.grain = 0.35
  const profile = moray
    ? [0.86, 1.18, 1.05, 0.98, 0.9, 0.76, 0.5, 0.14]
    : [0.8, 1, 1, 0.96, 0.88, 0.72, 0.46, 0.12]
  const count = 15
  const front = long * 0.42
  const z = (t: number) => front - t * long
  const size = (t: number): [number, number] => {
    const r = rampAt(profile, t)
    return [wide * mix(r, 1, 0.1) * (1 - 0.6 * t ** 3), high * r]
  }
  const bones: number[] = []
  let parent = 0
  for (let i = 0; i < count; i++) {
    parent = print.bone(parent, [0, 0, z((i / count) * 0.97 + 0.06)])
    bones.push(parent)
  }
  print.rig.chest = bones[0]
  print.rig.wave = { bones: bones.slice(1), amount: 0.42, lengths: 1.35, upright: false }
  for (let i = 0; i < count; i++) {
    const t0 = i / count
    const t1 = (i + 1) / count
    print.add({
      a: [0, 0, z(t0)],
      b: [0, 0, z(t1)],
      ra: size(t0),
      rb: size(t1),
      caps: [0.03, 0.03],
      k: 0.016,
      bone: bones[i],
      tag: 'trunk',
      flow: [1.2 - t0 * long, 1.2 - t1 * long],
    })
  }
  const R = high * (moray ? 1.02 : 0.98)
  const centre: V3 = [0, R * 0.06, front + R * 0.45]
  const face = growHead(print, {
    centre,
    forward: [0, 0, 1],
    radius: R,
    parent: bones[0],
    style: 'fish',
    flow: 1.3,
  })
  const at = (x: number, y: number, d: number): V3 => [x * R, centre[1] + y * R, centre[2] + d * R]
  const snout = ribbon ? 0.45 : moray ? 1 : 0.8
  const thin = wide / high
  print.add({
    a: at(0, 0.05, -0.3),
    b: at(0, 0.02, 0.25),
    ra: [R * thin * 1.05, R * 0.95],
    rb: [R * thin * 0.95, R * 0.74],
    k: 0.05,
    bone: face.bone,
    tag: 'head',
    flow: [1.3, 1.4],
  })
  print.add({
    a: at(0, 0.02, 0.2),
    b: at(0, 0.0, 0.3 + snout),
    ra: [R * thin * 0.9, R * 0.62],
    rb: [R * thin * 0.42, R * 0.24],
    k: 0.05,
    bone: face.bone,
    tag: 'muzzle',
    flow: [1.4, 1.5],
  })
  print.add({
    a: at(0, -0.4, -0.1),
    b: at(0, -0.36, 0.22 + snout),
    ra: [R * thin * 0.85, R * 0.32],
    rb: [R * thin * 0.38, R * 0.13],
    k: 0.012,
    bone: print.rig.jaw,
    tag: 'jaw',
    flow: [1.4, 1.5],
  })
  face.reach = 0.3 + snout + 0.2
  print.rig.gape = 0.42
  if (moray) teeth(print, at, face.bone, snout, thin, 6, 0.2)

  const crest = ribbon ? mix(1, 1.5, genes.tail) : mix(0.34, 0.58, genes.tail)
  // The fin ripples from side to side along its edge
  const ripple = (v: number) => Math.sin(v * (ribbon ? 34 : 24) + genes.tail * 9) * high * 0.24
  const boneAt = (t: number): Pull => {
    const k = clamp((t / 0.97) * count - 0.06, 0, count - 1.001)
    const i = Math.floor(k)
    return [
      [bones[i], 1 - (k - i)],
      [bones[i + 1], k - i],
    ]
  }
  print.finish((out) => {
    // One long fin down the back, round the tail and up the belly
    for (const side of ribbon ? [1] : [1, -1]) {
      const start = side > 0 ? (ribbon ? 0.0 : 0.14) : 0.45
      const span = (v: number) => mix(start, 1, v)
      fin(print, out, {
        root: (v) => [0, side * (size(span(v))[1] - 0.008), z(span(v))],
        tip: (v) => {
          const t = span(v)
          const tall = high * crest * Math.min(1, v * 9 + (ribbon ? 0.6 : 0)) * (1 - 0.25 * t)
          return [
            ripple(v),
            side * (size(t)[1] + tall),
            z(t) - 0.05 - (t > 0.9 ? (t - 0.9) * 1.2 : 0),
          ]
        },
        rays: ribbon ? 40 : 26,
        pull: (_u, v) => boneAt(span(v)),
      })
    }
  })
  if (ribbon) {
    // Streamers from the brow and long oars under the chin, as an oarfish has
    for (let i = 0; i < 4; i++) {
      const from = at(0, 0.8, 0.1 - i * 0.28)
      const tall = 0.42 * mix(0.8, 1.2, rand()) * (1 - i * 0.12)
      growStreamer(print, face.bone, from, [0, 1, -0.35 - i * 0.12], tall, i)
    }
    for (const side of [1, -1]) {
      const from = mirror([wide * 0.5, -high * 0.8, front - 0.14], side)
      growStreamer(print, bones[1], from, [side * 0.35, -1, -0.6], 0.62, side)
    }
  } else {
    for (const side of [1, -1]) {
      const root: V3 = [side * wide * 0.85, -high * 0.1, front - 0.12]
      const bone = print.bone(bones[1], root)
      addOar(print, [bone], side, stroke({ swing: [0, 0.3, 0.15], rate: 2, idle: 1 }))
      print.finish((out) =>
        fin(print, out, {
          root: (v) => add(root, [0, 0.03 - 0.06 * v, 0]),
          tip: (v) => add(root, [side * 0.08, 0.06 - 0.12 * v, -0.13]),
          rays: 5,
          pull: [[bone, 1]],
        })
      )
    }
  }
  const light = lightOf(print)
  const silver = mixColour(coat.belly, [0.82, 0.88, 0.95], 0.75)
  print.tint = (p, n, paint) => {
    // Dark along the back, pale underneath, and shaded where the sides turn under
    const under = smoothstep(0.25, -0.75, n[1])
    const over = smoothstep(0.1, 0.9, n[1])
    let next = {
      ...paint,
      color: mixColour(scale(paint.color, 1 - 0.42 * over), coat.belly, 0.6 * under),
    }
    if (ribbon)
      next = { ...next, color: mixColour(next.color, silver, 0.72 * (1 - Math.abs(n[1]))) }
    if (genes.glow <= 0) return next
    const k = p[2] / (long / 34)
    const dot = smoothstep(0.34, 0.18, Math.hypot(k - Math.round(k), (p[1] / high + 0.1) * 2.6))
    return dot > 0
      ? { ...next, color: mixColour(next.color, light, dot), gloss: 1 + 2.2 * dot * genes.glow }
      : next
  }
}

function growStreamer(
  print: Blueprint,
  parent: number,
  from: V3,
  way: V3,
  long: number,
  phase: number
): void {
  const d = normalize(way)
  const points: V3[] = [
    addScaled(from, d, -0.02),
    addScaled(from, d, long * 0.4),
    add(addScaled(from, d, long * 0.75), [0, 0, -long * 0.18]),
    add(addScaled(from, d, long * 0.95), [0, 0, -long * 0.45]),
  ]
  const a = print.bone(parent, points[0])
  const b = print.bone(a, points[1])
  const c = print.bone(b, points[2])
  addOar(
    print,
    [a, b, c],
    1,
    stroke({ swing: [0.12, 0.05, 0], turn: [0, 0, 0.06], rate: 1, phase, idle: 1 })
  )
  const { coat } = print
  print.finish((out) =>
    tube(out, {
      points,
      radius: (t) => {
        const tip = smoothstep(0.72, 0.86, t) * smoothstep(1.01, 0.92, t)
        return [0.007 + 0.003 * tip, 0.008 + 0.034 * tip]
      },
      rings: 22,
      sides: 6,
      up: [0, 0, 1],
      chain: [
        { bone: a, from: 0 },
        { bone: b, from: 0.35 },
        { bone: c, from: 0.7 },
      ],
      paint: (t) => ({ color: mixColour(coat.accent, coat.points, t), gloss: 0.4 }),
    })
  )
}

/** Needle teeth round both jaws. */
function teeth(
  print: Blueprint,
  at: (x: number, y: number, z: number) => V3,
  skull: number,
  snout: number,
  thin: number,
  count: number,
  size: number
): void {
  const rand = print.roll('decor')
  const { jaw } = print.rig
  const R = print.head?.radius ?? 0.1
  print.finish((out) => {
    for (const lower of [false, true]) {
      for (let i = 0; i < count; i++) {
        for (const side of [1, -1]) {
          // Round the curve of the jaw, from the corner to the front
          const t = (i + mix(0.25, 0.75, rand())) / count
          const x = side * thin * (0.7 - 0.12 * t) * Math.sqrt(1 - 0.94 * t ** 3)
          const d = 0.28 + (snout + 0.04) * Math.sin(t * 1.5)
          const long = size * R * mix(0.4, 1.6, rand() ** 1.3) * (lower ? 1.15 : 1)
          const root = at(x, lower ? -0.3 : -0.12, d)
          const way = lower ? 1 : -1
          tube(out, {
            points: [
              root,
              add(root, [side * 0.03 * R, way * long * 0.6, 0.04 * R]),
              add(root, [0, way * long, -0.04 * R]),
            ],
            radius: (v) => {
              const r = 0.045 * R * (1 - v) + 0.0005
              return [r, r]
            },
            rings: 4,
            sides: 5,
            chain: [{ bone: lower ? jaw : skull, from: 0 }],
            paint: () => ({ color: [0.78, 0.8, 0.72], gloss: 0.8 }),
          })
        }
      }
    }
  })
}

export function growAngler(print: Blueprint): void {
  const b = readBuild(print)
  const rand = print.roll('limbs')
  const { coat, anatomy } = print
  const { genes, bodyType } = anatomy
  // A ball of a body, or a long dragonfish
  const round = bodyType !== 'sleek'
  const half = (round ? 0.42 : 0.72) * b.long ** 0.4
  const w = (round ? 0.27 : 0.125) * b.wide ** 0.4
  const h = (round ? 0.33 : 0.155) * b.tall ** 0.4
  print.step = 0.042
  print.gloss = 0.4
  print.grain = 0.8
  const chest = print.bone(0, [0, 0, 0.3 * half])
  print.rig.chest = chest
  const bones = [chest]
  for (const z of [-0.1, -0.5, -0.8, -1])
    bones.push(print.bone(bones[bones.length - 1], [0, 0.02, z * half]))
  print.rig.wave = { bones: bones.slice(1), amount: 0.24, lengths: 0.6, upright: false }
  const stations: Array<[number, number, number]> = round
    ? [
        [0.62, 0.86, 0.9],
        [0.2, 1, 1],
        [-0.25, 0.8, 0.8],
        [-0.65, 0.34, 0.4],
        [-1, 0.13, 0.24],
      ]
    : [
        [0.72, 0.95, 1],
        [0.3, 1, 1],
        [-0.2, 0.85, 0.82],
        [-0.65, 0.5, 0.5],
        [-1, 0.2, 0.26],
      ]
  for (let i = 0; i < 4; i++) {
    const [za, wa, ha] = stations[i]
    const [zb, wb, hb] = stations[i + 1]
    print.add({
      a: [0, 0, za * half],
      b: [0, 0.01, zb * half],
      ra: [w * wa, h * ha],
      rb: [w * wb, h * hb],
      caps: [i === 0 ? 0.12 : 0.05, 0.05],
      k: 0.03,
      bone: bones[i],
      tag: 'trunk',
      flow: [0.9 - i * 0.3, 0.6 - i * 0.3],
    })
  }
  const R = Math.min(w * 1.1, h * 0.92)
  const centre: V3 = [0, h * 0.08, stations[0][0] * half + 0.02]
  const face = growHead(print, {
    centre,
    forward: [0, 0, 1],
    radius: R,
    parent: chest,
    style: 'fish',
    flow: 1,
  })
  const at = (x: number, y: number, d: number): V3 => [x * R, centre[1] + y * R, centre[2] + d * R]
  const snout = round ? 0.42 : 1
  const thin = w / R
  print.add({
    a: at(0, 0.28, 0),
    b: at(0, 0.12, 0.3 + snout),
    ra: [R * thin * 0.86, R * 0.6],
    rb: [R * thin * 0.52, R * 0.2],
    k: 0.07,
    bone: face.bone,
    tag: 'muzzle',
    flow: [1, 1.2],
  })
  // The jaw is as wide as the fish, and juts out past the top one
  print.add({
    a: at(0, -0.5, -0.25),
    b: at(0, -0.42, 0.42 + snout),
    ra: [R * thin * 0.92, R * 0.36],
    rb: [R * thin * 0.56, R * 0.17],
    k: 0.02,
    bone: print.rig.jaw,
    tag: 'jaw',
    flow: [1, 1.2],
  })
  // Agape, always
  print.add({
    a: at(0, -0.14, 0.2),
    b: at(0, -0.12, 0.8 + snout),
    ra: [R * thin * 0.72, R * 0.13],
    rb: [R * thin * 0.72, R * 0.22],
    k: 0.02,
    carve: true,
    bone: face.bone,
    tag: 'head',
  })
  face.reach = 0.6 + snout
  print.rig.gape = 0.4
  teeth(print, at, face.bone, snout + 0.05, thin * 0.95, round ? 9 : 8, round ? 0.4 : 0.34)

  const light = lightOf(print)
  const power = 0.75 + 0.9 * genes.glow
  // The lure: a bent rod from the brow with a light at its end, or a barbel under the chin
  const rod = mix(0.42, 0.72, rand())
  const from = round ? at(0, 0.72, 0.1) : at(0, -0.62, 0.1 + snout * 0.5)
  const points: V3[] = round
    ? [
        from,
        add(from, [0, rod * 0.55, 0.02]),
        add(from, [0, rod * 0.78, rod * 0.42]),
        add(from, [0, rod * 0.5, rod * 0.8]),
      ]
    : [
        from,
        add(from, [0, -rod * 0.3, 0]),
        add(from, [0, -rod * 0.6, -0.08]),
        add(from, [0, -rod * 0.8, 0.02]),
      ]
  const line: number[] = []
  let parent = round ? face.bone : print.rig.jaw
  for (let i = 0; i < 3; i++) {
    parent = print.bone(parent, points[i])
    line.push(parent)
  }
  addOar(
    print,
    line,
    1,
    stroke({ swing: [0.09, 0, 0.06], turn: [0, 0, 0.08], rate: 0.9, idle: 1, grow: 1.5 })
  )
  print.finish((out) => {
    tube(out, {
      points,
      radius: (t) => [mix(0.02, 0.008, t), mix(0.02, 0.008, t)],
      rings: 18,
      sides: 6,
      chain: line.map((bone, i) => ({ bone, from: i / 3 })),
      paint: (t) => ({
        color: mixColour(coat.back, light, smoothstep(0.7, 1, t)),
        gloss: 0.4 + smoothstep(0.75, 1, t),
      }),
    })
    bead(out, points[3], 0.052 * mix(0.85, 1.25, genes.eye), line[2], light, power)
    for (let i = 0; i < 5; i++) {
      // Threads hanging from the light
      const a = (i / 5) * Math.PI * 2
      tube(out, {
        points: [
          points[3],
          add(points[3], [Math.sin(a) * 0.05, -0.05, Math.cos(a) * 0.05]),
          add(points[3], [Math.sin(a) * 0.055, -0.13, Math.cos(a) * 0.055]),
        ],
        radius: (t) => [0.005 * (1 - t) + 0.0008, 0.005 * (1 - t) + 0.0008],
        rings: 6,
        sides: 4,
        chain: [{ bone: line[2], from: 0 }],
        paint: () => ({ color: light, gloss: 1 + power * 0.6 }),
      })
    }
  })
  print.tint = (p, _n, paint) => {
    // Lamps in rows along the flank and belly
    let dot = 0
    for (const [level, gap] of [
      [-0.42, 0.085],
      [-0.75, 0.065],
    ]) {
      const k = p[2] / gap
      const y = p[1] / h - level * rampAt([1, 1, 0.9, 0.6, 0.35], clamp((0.62 - p[2] / half) / 1.6))
      dot = Math.max(dot, smoothstep(0.32, 0.2, Math.hypot(k - Math.round(k), y * h * (1 / gap))))
    }
    return dot > 0
      ? {
          ...paint,
          color: mixColour(paint.color, light, dot),
          gloss: 1 + power * 0.7 * dot,
          pattern: 0,
        }
      : paint
  }

  // Ragged fins
  const pair = print.pair(chest, [w * 0.86, -h * 0.25, 0.05 * half])
  for (const side of [0, 1] as const) {
    addOar(
      print,
      [pair[side]],
      side ? -1 : 1,
      stroke({ swing: [0.1, 0.35, 0.15], rate: 1.6, phase: side, idle: 1 })
    )
  }
  print.finish((out, skin) => {
    for (const side of [0, 1] as const) {
      const m = side ? -1 : 1
      const spot = skin.cast([0, -h * 0.25, 0.02 * half], [m, -0.1, 0])
      if (!spot) continue
      const reach = 0.24 * mix(0.8, 1.25, genes.limb)
      fin(print, out, {
        root: (v) => add(spot.p, [-m * 0.02, 0.05 - 0.1 * v, 0]),
        tip: (v) => add(spot.p, [m * reach * 0.75, 0.13 - 0.26 * v, -reach]),
        rays: 7,
        pull: [[pair[side], 1]],
      })
    }
    const last = bones[4]
    const tail = 0.3 * mix(0.8, 1.2, genes.tail)
    fin(print, out, {
      root: (v) => [0, 0.02 + (0.5 - v) * h * 0.4, -0.98 * half],
      tip: (v) => [
        0,
        0.02 + (0.5 - v) * tail * 1.5,
        -0.98 * half - tail * (0.9 - 0.25 * Math.abs(v * 2 - 1)),
      ],
      rays: 9,
      pull: [[last, 1]],
    })
    for (const up of [1, -1]) {
      const edge = (v: number): V3 => {
        const z = mix(-0.35, -0.85, v) * half
        return skin.cast([0, 0.01, z], [0, up, 0])?.p ?? [0, up * h * 0.3, z]
      }
      const pulls = Array.from({ length: 7 }, (_, i) => skin.pullAt(edge(i / 6)))
      fin(print, out, {
        root: (v) => add(edge(v), [0, -up * 0.012, 0]),
        tip: (v) => add(edge(v), [0, up * 0.17 * (0.7 + 0.5 * Math.sin(v * 3)), -0.13]),
        rays: 7,
        pull: (_u, v) => pulls[Math.round(v * 6)],
      })
    }
  })
}
