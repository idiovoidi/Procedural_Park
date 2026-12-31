/** Hair, beards, hats and glasses: everything that sits on the head. */

import { type Surface, sheet, tube } from '../creature/surface'
import { mix, mix3, type V3 } from '../creature/vec'
import { hairColour, linear, shade } from './colors'
import { onHead } from './head'
import { Layer, STUFF } from './layer'
import type { HairStyle, PersonLook } from './look'
import { BONE, HEAD } from './skeleton'

const onHeadBone = { bone: BONE.head }

/** A lock of hair: flesh laid along a line of points, thickest in the middle. */
function lock(layer: Layer, points: V3[], thick: number, k = 0.006): void {
  for (let i = 0; i + 1 < points.length; i++) {
    const t0 = i / (points.length - 1)
    const t1 = (i + 1) / (points.length - 1)
    const w = (t: number) => thick * (0.45 + 0.75 * Math.sin(Math.PI * (0.12 + 0.76 * t)))
    layer.add({
      ...onHeadBone,
      a: points[i],
      b: points[i + 1],
      ra: [w(t0), w(t0) * 0.7],
      rb: [w(t1), w(t1) * 0.7],
      k,
    })
  }
}

/** Over the skull: `lift` clear of it, `side` radians from the middle, `back` from the brow. */
function onScalp(side: number, back: number, lift: number, wide: number): V3 {
  const x = Math.sin(side)
  const c = Math.cos(side)
  return onHead(
    x * (0.077 * wide + lift),
    0.03 + c * Math.cos(back) * (0.087 + lift),
    -0.016 - c * Math.sin(back) * (0.094 + lift)
  )
}

function growHair(out: Surface, look: PersonLook, detail: number, hatted: boolean): void {
  const { style } = look.hair
  if (style === 'bald') return
  const colour = hairColour(look)
  const wide = mix(0.94, 1.07, look.face.width) * (1 + 0.03 * look.build)
  const layer = new Layer(0.0078 / detail)
  const h = onHead
  const long = style === 'bob' || style === 'ponytail' || style === 'bun'
  const volume = {
    short: 0.004,
    side: 0.007,
    curly: 0.012,
    bob: 0.009,
    bun: 0.005,
    ponytail: 0.005,
  }[style as Exclude<HairStyle, 'bald'>]
  const lift = hatted ? Math.min(volume, 0.003) : volume
  layer.add({
    ...onHeadBone,
    a: h(0, 0.033, -0.022),
    ra: [0.078 * wide + lift, 0.085 + lift],
    caps: [0.095 + lift, 0.095 + lift],
    k: 0.02,
  })
  // Nape
  layer.add({
    ...onHeadBone,
    a: h(0, -0.01, -0.06),
    b: h(0, long ? -0.075 : -0.058, -0.058),
    ra: [0.066 * wide + lift * 0.6, 0.044 + lift * 0.5],
    rb: [0.05, 0.026],
    up: [0, 0, 1],
    k: 0.02,
  })
  // Sideburns
  layer.add({
    ...onHeadBone,
    a: h(0.0725 * wide, 0.02, 0.018),
    b: h(0.0705 * wide, long ? -0.01 : -0.022, 0.014),
    ra: [0.007, 0.018],
    rb: [0.0045, 0.009],
    up: [0, 0, 1],
    k: 0.01,
  })
  if (!hatted) {
    const rows = style === 'curly' ? 9 : 7
    for (let i = 0; i < rows; i++) {
      const s = (i + 0.5) / rows
      if (style === 'curly') {
        // Close curls all over
        for (let j = 0; j < 7; j++) {
          const side = -0.02 + s * 1.42
          const back = -0.75 + j * 0.42 + (i % 2) * 0.2
          const c = onScalp(side, back, 0.011, wide)
          layer.add({ ...onHeadBone, a: c, ra: [0.015, 0.014], caps: [0.015, 0.015], k: 0.005 })
        }
      } else if (long) {
        // Combed back from the brow
        const side = s * 1.12
        lock(
          layer,
          [-0.85, -0.45, 0.1, 0.7, 1.3].map((b, n) =>
            onScalp(side * (1 - 0.06 * n), b, lift * 0.8 + 0.002, wide)
          ),
          0.014 * (1 - 0.45 * s)
        )
      } else {
        // Swept up off the brow and over
        const side = s * 1.02
        const top = style === 'side' ? 0.011 * Math.cos(side) : 0.004
        lock(
          layer,
          [-0.86, -0.55, -0.1, 0.45, 1.05].map((b, n) =>
            onScalp(side, b, lift + top * [0.7, 1.35, 1, 0.5, 0][n], wide)
          ),
          0.0135 * (1 - 0.45 * s)
        )
      }
    }
  }
  if (style === 'bob') {
    for (let i = 0; i < 6; i++) {
      const turn = 0.62 + i * 0.42
      const x = Math.sin(turn)
      const z = Math.cos(turn)
      const r = 0.08 * wide + lift
      lock(
        layer,
        [
          h(x * r * 0.98, 0.03, -0.02 + z * 0.09),
          h(x * (r + 0.007), -0.025, -0.022 + z * 0.092),
          h(x * (r + 0.007), -0.075, -0.024 + z * 0.09),
          h(x * (r - 0.012), -0.108, -0.022 + z * 0.078),
        ],
        0.0165,
        0.009
      )
    }
  }
  if (style === 'bun') {
    layer.add({
      ...onHeadBone,
      a: h(0, 0.052, -0.13),
      ra: [0.036, 0.033],
      caps: [0.03, 0.03],
      k: 0.01,
    })
  }
  if (style === 'ponytail') {
    layer.add({
      ...onHeadBone,
      a: h(0, 0.03, -0.122),
      ra: [0.018, 0.016],
      caps: [0.02, 0.02],
      k: 0.012,
    })
    lock(
      layer,
      [h(0, 0.028, -0.135), h(0, -0.02, -0.16), h(0, -0.09, -0.152), h(0, -0.15, -0.135)],
      0.024
    )
  }
  // Clear of the face and ears
  layer.add({
    ...onHeadBone,
    a: h(0, -0.03, 0.098),
    ra: [0.066 * wide, 0.078],
    caps: [0.062, 0.062],
    k: 0.008,
    carve: true,
  })
  if (style !== 'bob') {
    layer.add({
      ...onHeadBone,
      a: h(0.092 * wide, -0.012, -0.012),
      ra: [0.022, 0.032],
      caps: [0.021, 0.021],
      k: 0.006,
      carve: true,
    })
  }
  layer.grow(out, ({ fold }) => ({
    color: shade(colour, 1.05 - 0.75 * fold),
    pattern: STUFF.hair,
    grain: 1,
  }))
}

function growBeard(out: Surface, look: PersonLook, skin: Layer, detail: number): void {
  if (look.beard === 'none' || look.beard === 'stubble') return
  const colour = mix3(hairColour(look), [0.55, 0.53, 0.5], 0.25 * look.age)
  const h = onHead
  const layer = new Layer(0.006 / detail)
  const jaw = { bone: BONE.jaw }
  if (look.beard === 'full') {
    const wide = mix(0.94, 1.07, look.face.width) * (1 + 0.03 * look.build)
    layer.add({
      ...jaw,
      a: h(0.0685 * wide, -0.008, 0.01),
      b: h(0.055 * wide, -0.068, 0.022),
      ra: [0.0062, 0.013],
      rb: [0.0115, 0.02],
      up: [0, 0, 1],
      k: 0.012,
    })
    layer.add({
      ...jaw,
      a: h(0.053 * wide, -0.072, 0.024),
      b: h(0.014, -0.108, 0.064),
      ra: [0.015, 0.02],
      rb: [0.02, 0.022],
      k: 0.014,
    })
    layer.add({
      ...jaw,
      a: h(0, -0.116, 0.066),
      ra: [0.027, 0.026],
      caps: [0.024, 0.024],
      k: 0.012,
    })
    layer.add({
      ...jaw,
      a: h(0.031, -0.066, 0.066),
      b: h(0.022, -0.092, 0.07),
      ra: [0.0095, 0.0125],
      k: 0.01,
    })
    layer.add({
      ...jaw,
      a: h(0, -0.0815, 0.0765),
      ra: [0.0085, 0.007],
      caps: [0.007, 0.007],
      k: 0.007,
    })
  }
  const tash = (x: number, y: number, z: number): V3 => {
    const p = h(x, y, 0.13)
    while (p[2] > HEAD[2] && skin.distance(p) > 0) p[2] -= 0.0005
    p[2] += z
    return p
  }
  const line: V3[] = [
    tash(0.003, -0.0495, 0.0035),
    tash(0.013, -0.0545, 0.005),
    tash(0.026, -0.0585, 0.0045),
    tash(0.034, look.beard === 'full' ? -0.072 : -0.0655, 0.002),
  ]
  const thick = [0.0066, 0.0082, 0.0068, look.beard === 'full' ? 0.007 : 0.0026]
  for (let i = 0; i < 3; i++) {
    layer.add({
      ...onHeadBone,
      a: line[i],
      b: line[i + 1],
      ra: [thick[i] * 0.85, thick[i]],
      rb: [thick[i + 1] * 0.85, thick[i + 1]],
      k: 0.006,
    })
  }
  layer.grow(out, ({ fold }) => ({
    color: shade(colour, 1.05 - 0.7 * fold),
    pattern: STUFF.hair,
    grain: 1,
  }))
}

function growHat(out: Surface, look: PersonLook, detail: number): void {
  const { style } = look.headwear
  if (style === 'none') return
  const colour = linear(look.headwear.color)
  const h = onHead
  const wide = mix(0.94, 1.07, look.face.width) * (1 + 0.03 * look.build)
  if (style === 'flat-cap') {
    const layer = new Layer(0.0095 / detail)
    const cap = { ...onHeadBone, k: 0.022 }
    // Band, crown pulled forward, and the front of it sewn down to the peak
    layer.add({
      ...cap,
      a: h(0, 0.062, -0.02),
      ra: [0.083 * wide, 0.024],
      caps: [0.1, 0.1],
      axis: [0, -0.14, 1],
    })
    layer.add({
      ...cap,
      a: h(0, 0.092, -0.016),
      ra: [0.09 * wide, 0.036],
      caps: [0.106, 0.106],
      axis: [0, -0.24, 1],
    })
    layer.add({
      ...cap,
      a: h(0, 0.074, 0.062),
      ra: [0.064, 0.017],
      caps: [0.042, 0.042],
      axis: [0, -0.42, 1],
    })
    const tweed = (p: V3, s: number) => ({
      color: shade(colour, s * (0.93 + 0.1 * Math.sin(p[0] * 420) * Math.sin(p[2] * 420))),
      pattern: STUFF.cloth,
      grain: 1,
    })
    layer.grow(out, ({ p, fold }) => tweed(p, 1 - 0.6 * fold))
    const PEAK = 1.02
    // The peak: a stiff curved board, seen from above and below
    for (const under of [false, true]) {
      sheet(out, {
        at: (u, v) => {
          const a = (v * 2 - 1) * PEAK
          const r = mix(0.045, 0.129 - 0.022 * (a / PEAK) ** 2, u)
          return h(
            Math.sin(a) * r * 0.88,
            0.064 -
              0.024 * u -
              0.017 * Math.sin(a) ** 2 -
              (under ? 0.0038 * Math.sin(Math.PI * Math.min(1, 1.6 - 1.6 * u)) : 0),
            0.012 + Math.cos(a) * r
          )
        },
        rows: 7,
        columns: 20,
        pull: () => [[BONE.head, 1]],
        paint: (u, _v, p) => tweed(p, under ? 0.55 : 0.9 + 0.1 * u),
      })
    }
    return
  }
  // A straw hat: brim and crown turned in one piece
  const profile: Array<readonly [r: number, y: number]> = [
    [0.205, 0.028],
    [0.198, 0.036],
    [0.16, 0.046],
    [0.12, 0.052],
    [0.098, 0.056],
    [0.095, 0.062],
    [0.092, 0.085],
    [0.087, 0.108],
    [0.074, 0.126],
    [0.045, 0.133],
    [0.0001, 0.134],
  ]
  sheet(out, {
    at: (u, v) => {
      const f = u * (profile.length - 1)
      const i = Math.min(profile.length - 2, Math.floor(f))
      const r = mix(profile[i][0], profile[i + 1][0], f - i)
      const y = mix(profile[i][1], profile[i + 1][1], f - i)
      const a = v * Math.PI * 2
      const dip = r > 0.1 ? 0.016 * (r / 0.2) ** 2 * Math.cos(a * 2) : 0
      return h(Math.sin(a) * r * 0.95 * wide, y + dip, -0.02 + Math.cos(a) * r * 1.1)
    },
    rows: 24,
    columns: 36,
    pull: () => [[BONE.head, 1]],
    paint: (u) => ({ color: colour, pattern: STUFF.straw, grain: 1, flow: u * 40 }),
  })
  // The ribbon
  sheet(out, {
    at: (u, v) => {
      const a = v * Math.PI * 2
      const r = 0.0985 - 0.003 * u
      return h(Math.sin(a) * r * 0.95 * wide, 0.059 + 0.021 * u, -0.02 + Math.cos(a) * r * 1.1)
    },
    rows: 1,
    columns: 36,
    pull: () => [[BONE.head, 1]],
    paint: () => ({ color: linear(0x6b2f28), pattern: STUFF.cloth, grain: 1 }),
  })
}

function growGlasses(out: Surface, look: PersonLook): void {
  if (!look.glasses) return
  const paint = () => ({ color: linear(0x6b5532), pattern: STUFF.metal, gloss: 0.8 })
  const chain = [{ bone: BONE.head, from: 0 }]
  const wire = (points: V3[], r = 0.0011, rings = 10) =>
    tube(out, { points, radius: () => [r, r], rings, sides: 5, chain, paint })
  for (const side of [1, -1]) {
    const ring: V3[] = []
    for (let i = 0; i <= 20; i++) {
      const a = (i / 20) * Math.PI * 2
      ring.push(
        onHead(
          side * (0.0325 + Math.sin(a) * 0.0195),
          -0.006 + Math.cos(a) * 0.0165,
          0.0985 - 0.004 * Math.sin(a)
        )
      )
    }
    wire(ring, 0.0011, 30)
    wire([
      onHead(side * 0.052, -0.002, 0.0945),
      onHead(side * 0.0755, 0.001, 0.07),
      onHead(side * 0.0805, 0.006, 0.0),
      onHead(side * 0.077, -0.002, -0.03),
    ])
  }
  wire(
    [onHead(0.0135, -0.002, 0.0985), onHead(0, 0.0015, 0.1035), onHead(-0.0135, -0.002, 0.0985)],
    0.0012,
    6
  )
}

export function dressHead(out: Surface, look: PersonLook, skin: Layer, detail: number): void {
  growHair(out, look, detail, look.headwear.style !== 'none')
  growBeard(out, look, skin, detail)
  growHat(out, look, detail)
  growGlasses(out, look)
}
