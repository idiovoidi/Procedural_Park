/** Hands: a palm, four fingers in two joints and a thumb, all one skin with the bare forearm. */

import type { Surface } from '../creature/surface'
import { addScaled, cross, mix, mix3, normalize, smoothstep, type V3 } from '../creature/vec'
import { shade, skinTone } from './colors'
import { Layer, STUFF } from './layer'
import type { PersonLook } from './look'
import { BONE, type Measures } from './skeleton'

export function growHands(out: Surface, look: PersonLook, m: Measures, detail: number): void {
  const coarse = detail < 1
  const layer = new Layer(0.016 / detail)
  const d = m.handPoint
  const t = m.handThumb
  // Out of the back of the hand
  const back = normalize(cross(t, d))
  const size = mix(0.92, 1.08, look.frame)
  const at = (along: number, side: number, up: number): V3 =>
    addScaled(addScaled(addScaled(m.wrist, d, along * size), t, side * size), back, up * size)
  const tips = [at(-0.01, -0.05, -0.05), at(0.19, 0.07, 0.03)]
  layer.focus.push({
    min: [0, 1, 2].map((a) => Math.min(tips[0][a], tips[1][a])) as V3,
    max: [0, 1, 2].map((a) => Math.max(tips[0][a], tips[1][a])) as V3,
    step: 0.0052 / detail,
  })
  const bones = (right: 'handR' | 'knuckleR' | 'fingerR' | 'foreR' | 'armR') => ({
    bone: BONE[right],
    twin: BONE[right.replace('R', 'L') as 'handL'],
  })
  const thick = 1 + 0.12 * look.build
  // Forearm from just inside the sleeve
  const start = Math.max(0.12, (look.outfit.sleeve - 0.5) * 2 - 0.25)
  const girth = mix(0.037, 0.024, start) * thick
  layer.add({
    a: mix3(m.elbow, m.wrist, start),
    b: at(-0.03, 0, 0),
    ra: [girth, girth],
    rb: [0.0225 * size, 0.0265 * size],
    caps: [0.02, 0.02],
    up: t,
    k: 0.02,
    ...bones('foreR'),
  })
  layer.add({
    a: at(-0.02, 0, 0),
    b: at(0.022, 0.001, 0),
    ra: [0.017 * size, 0.026 * size],
    rb: [0.0155 * size, 0.034 * size],
    up: t,
    k: 0.014,
    ...bones('handR'),
  })
  layer.add({
    a: at(0.028, 0, 0),
    b: at(0.078, 0, 0.001),
    ra: [0.0145 * size, 0.036 * size],
    rb: [0.011 * size, 0.0385 * size],
    up: t,
    k: 0.012,
    ...bones('handR'),
  })
  // Heel of the thumb
  layer.add({
    a: at(0.018, 0.018, -0.008),
    b: at(0.05, 0.034, -0.012),
    ra: [0.0135 * size, 0.0145 * size],
    rb: [0.0105 * size, 0.011 * size],
    k: 0.012,
    ...bones('handR'),
  })
  const swell = coarse ? 1.25 : 1
  layer.add({
    a: at(0.052, 0.038, -0.013),
    b: at(0.082, 0.049, -0.017),
    ra: [0.0095 * size * swell, 0.0098 * size * swell],
    k: 0.006,
    ...bones('handR'),
  })
  layer.add({
    a: at(0.086, 0.05, -0.017),
    b: at(0.106, 0.051, -0.021),
    ra: [0.0088 * size * swell, 0.0092 * size * swell],
    rb: [0.0064 * size * swell, 0.008 * size * swell],
    k: 0.004,
    ...bones('handR'),
  })
  const fingers = [
    { side: 0.0285, long: 0.07, r: 0.0084 },
    { side: 0.0098, long: 0.079, r: 0.0087 },
    { side: -0.009, long: 0.073, r: 0.0083 },
    { side: -0.0272, long: 0.057, r: 0.0074 },
  ]
  for (const f of fingers) {
    const spread = f.side * 1.07
    const root = 0.084 - Math.abs(f.side - 0.008) * 0.22
    const r = f.r * size * swell
    layer.add({
      a: at(root, f.side, 0.001),
      b: at(root + f.long * 0.5, spread, -0.002),
      ra: [r, r],
      rb: [r * 0.93, r * 0.93],
      k: 0.0038,
      ...bones('knuckleR'),
    })
    layer.add({
      a: at(root + f.long * 0.52, spread, -0.0024),
      b: at(root + f.long * 0.96, spread, -0.0085),
      ra: [r * 0.93, r * 0.93],
      rb: [r * 0.72, r * 0.8],
      k: 0.003,
      ...bones('fingerR'),
    })
  }
  const tone = skinTone(look.skin)
  const blood: V3 = [tone[0] * 0.95, tone[1] * 0.58, tone[2] * 0.52]
  const nails = fingers.map((f) => at(0.084 + f.long * 0.96, f.side * 1.07, 0.002))
  layer.grow(out, ({ p, fold }) => {
    const q: V3 = [Math.abs(p[0]), p[1], p[2]]
    const far = smoothstep(0.05, 0.16, (q[0] - m.wrist[0]) * d[0] + (q[1] - m.wrist[1]) * d[1])
    let color = mix3(tone, blood, 0.12 + 0.2 * far)
    color = mix3(color, shade(blood, 0.45), fold * 0.5)
    const nail = nails.some((n) => Math.hypot(n[0] - q[0], n[1] - q[1], n[2] - q[2]) < 0.008)
    if (nail && !coarse) color = mix3(color, [0.8, 0.62, 0.55], 0.25)
    return { color, pattern: STUFF.skin, gloss: nail ? 0.4 : 0.1, grain: 1 }
  })
}
