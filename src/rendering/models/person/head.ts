/** The head: skull, features and neck in one skin, with eyes, lids and brows set into it. */

import { eyeball, eyelid, type Paint, type Surface, tube } from '../creature/surface'
import { mix, mix3, smoothstep, type V3 } from '../creature/vec'
import { hairColour, linear, shade, skinTone } from './colors'
import { Layer, STUFF } from './layer'
import type { PersonLook } from './look'
import { BONE, EYE, EYE_RADIUS, HEAD } from './skeleton'

/** A spot given from the middle of the head, in metres. */
export const onHead = (x: number, y: number, z: number): V3 => [
  HEAD[0] + x,
  HEAD[1] + y,
  HEAD[2] + z,
]

const MOUTH_Y = -0.0605

/** The flesh of the head and neck. Kept so hair, beards and glasses can sit on it. */
export function headFlesh(look: PersonLook, detail: number): Layer {
  const { face, build, age, frame } = look
  const layer = new Layer(0.0125 / detail)
  layer.focus.push({
    min: onHead(0, -0.082, 0.05),
    max: onHead(0.05, 0.03, 0.12),
    step: 0.0039 / detail,
  })
  layer.focus.push({
    min: onHead(0.068, -0.04, -0.034),
    max: onHead(0.092, 0.03, 0.008),
    step: 0.0052 / detail,
  })
  const wide = mix(0.94, 1.07, face.width) * (1 + 0.03 * build)
  const full = mix(0.72, 1.18, build) - 0.16 * age
  const head = { bone: BONE.head, k: 0.022 }
  const jaw = { bone: BONE.jaw, k: 0.02 }
  const h = onHead
  // Skull and forehead
  layer.add({ ...head, a: h(0, 0.034, -0.02), ra: [0.075 * wide, 0.082], caps: [0.092, 0.092] })
  layer.add({ ...head, a: h(0, 0.045, 0.036), ra: [0.06 * wide, 0.05], caps: [0.044, 0.044] })
  // The front of the face, narrowing to the mouth
  layer.add({
    ...head,
    a: h(0, 0, 0.028),
    b: h(0, -0.058, 0.036),
    ra: [0.061 * wide, 0.043],
    rb: [0.043 * wide, 0.04],
    up: [0, 0, 1],
    k: 0.03,
  })
  // Jaw, from under the ear to the chin
  const square = face.jaw
  layer.add({
    ...jaw,
    a: h((0.047 + 0.006 * square) * wide, -0.05 - 0.007 * square, 0.004),
    b: h(0.012 + 0.006 * square, -0.097, 0.056),
    ra: [0.013, 0.018],
    rb: [0.014, 0.012 + 0.003 * square],
  })
  layer.add({
    ...jaw,
    a: h(0, -0.099 - 0.004 * square, 0.064 + 0.004 * square),
    ra: [0.017 + 0.006 * square, 0.013],
    caps: [0.015, 0.015],
    k: 0.018,
  })
  // The side of the face, between the two
  layer.add({
    ...head,
    a: h(0.0555 * wide, -0.012, 0.012),
    b: h((0.05 + 0.005 * square) * wide, -0.05, 0.01),
    ra: [0.0125, 0.024],
    rb: [0.0115, 0.02],
    up: [0, 0, 1],
    k: 0.022,
  })
  // Cheekbones and cheeks
  layer.add({
    ...head,
    a: h(0.044 * wide, -0.024, 0.056),
    b: h(0.066 * wide, -0.014, 0.022),
    ra: [0.013, 0.011],
    rb: [0.008, 0.009],
    k: 0.024,
  })
  layer.add({
    ...head,
    a: h(0.034 * wide, -0.05, 0.05),
    ra: [0.02 * full, 0.022 * full],
    caps: [0.024 * full, 0.024 * full],
    k: 0.024,
  })
  // Brow
  const heavy = mix(0.0085, 0.0125, frame)
  layer.add({
    ...head,
    a: h(0.006, 0.0205, 0.077),
    b: h(0.046, 0.018, 0.06),
    ra: [heavy, 0.0085],
    rb: [heavy * 0.8, 0.007],
    k: 0.014,
  })
  // Sockets
  layer.add({
    ...head,
    a: h(0.033, -0.001, 0.093),
    ra: [0.0165, 0.0098],
    caps: [0.0098, 0.0098],
    k: 0.013,
    carve: true,
  })
  // The mound of the mouth, and lips
  layer.add({
    ...head,
    a: h(0, -0.058, 0.062),
    ra: [0.03, 0.021],
    caps: [0.026, 0.026],
    k: 0.02,
  })
  const lips = mix(0.8, 1.3, face.lips) * (1 - 0.25 * age)
  layer.add({
    ...head,
    a: h(0.005, MOUTH_Y + 0.0043, 0.0842),
    b: h(0.0215, MOUTH_Y + 0.0036, 0.0765),
    ra: [0.0062 * lips, 0.0056 * lips],
    rb: [0.0026, 0.0018],
    k: 0.0045,
  })
  layer.add({
    ...jaw,
    a: h(0.004, MOUTH_Y - 0.0056, 0.0832),
    b: h(0.02, MOUTH_Y - 0.0008, 0.0762),
    ra: [0.0066 * lips, 0.0068 * lips],
    rb: [0.0026, 0.002],
    k: 0.0045,
  })
  layer.add({
    ...head,
    a: h(0, MOUTH_Y - 0.0004, 0.098),
    b: h(0.025, MOUTH_Y + 0.0034, 0.0855),
    ra: [0.0085, 0.0017],
    rb: [0.006, 0.0012],
    k: 0.0028,
    carve: true,
  })
  // Nose
  const nose = mix(0.86, 1.2, face.nose)
  const out = 0.0085 * (nose - 1)
  layer.add({
    ...head,
    a: h(0, 0.013, 0.079),
    b: h(0, -0.029, 0.0975 + out),
    ra: [0.0066, 0.009],
    rb: [0.0086 * nose, 0.0095],
    k: 0.012,
  })
  layer.add({
    ...head,
    a: h(0, -0.0335, 0.1 + out),
    ra: [0.0096 * nose, 0.0086],
    caps: [0.0105, 0.0105],
    k: 0.006,
  })
  layer.add({
    ...head,
    a: h(0.0108 * nose, -0.0365, 0.0905 + out),
    ra: [0.0056, 0.0068],
    caps: [0.0095, 0.0095],
    k: 0.005,
  })
  layer.add({
    ...head,
    a: h(0.0056 * nose, -0.0445, 0.0945 + out),
    ra: [0.0034, 0.004],
    caps: [0.0052, 0.0052],
    k: 0.003,
    carve: true,
  })
  // Ears
  layer.add({
    ...head,
    a: h(0.0775 * wide, -0.004, -0.014),
    ra: [0.0068, 0.033],
    caps: [0.019, 0.019],
    axis: [0.32, 0, 1],
    k: 0.006,
  })
  layer.add({
    ...head,
    a: h(0.087 * wide, -0.003, -0.009),
    ra: [0.0052, 0.019],
    caps: [0.0105, 0.0105],
    axis: [0.32, 0, 1],
    k: 0.005,
    carve: true,
  })
  // Neck, running down inside the collar
  const neck = mix(0.046, 0.06, frame) + 0.007 * build
  layer.add({
    a: h(0, -0.05, -0.032),
    b: [0, 1.42, -0.04],
    ra: [neck, neck * 1.02],
    rb: [neck * 1.12, neck * 1.05],
    up: [0, 0, 1],
    bone: BONE.neck,
    k: 0.026,
  })
  if (frame > 0.55) {
    layer.add({
      a: h(0, -0.128, 0.014),
      ra: [0.008, 0.012],
      caps: [0.009, 0.009],
      bone: BONE.neck,
      k: 0.014,
    })
  }
  return layer
}

/** Pull on the head's skin: the jaw only moves what hangs below the lips. */
function headPull(layer: Layer) {
  return (p: V3) => {
    const [, y, z] = p
    const up = y - HEAD[1]
    const pull = layer.pullAt(p)
    const jawShare =
      smoothstep(MOUTH_Y + 0.0006, MOUTH_Y - 0.0016, up) *
      smoothstep(0.012, 0.05, z - HEAD[2]) *
      smoothstep(-0.135, -0.105, up)
    const neck = pull.find((s) => s[0] === BONE.neck)?.[1] ?? 0
    const rest = pull.reduce((sum, s) => sum + (s[0] === BONE.neck ? 0 : s[1]), 0) || 1e-6
    return [
      [BONE.head, rest * (1 - jawShare)] as const,
      [BONE.jaw, rest * jawShare] as const,
      [BONE.neck, neck] as const,
    ].filter((s) => s[1] > 1e-4)
  }
}

export function growHead(out: Surface, look: PersonLook, layer: Layer): void {
  const tone = skinTone(look.skin)
  const blood: V3 = [tone[0] * 0.95, tone[1] * 0.55, tone[2] * 0.5]
  const lipTone = mix3(blood, [0.36, 0.1, 0.09], 0.25)
  const hair = linear(look.hair.color)
  const lips = mix(0.75, 1.3, look.face.lips) * (1 - 0.25 * look.age)
  const shadowed = look.beard === 'stubble' ? 0.42 : look.beard === 'none' ? 0 : 0.6
  layer.grow(
    out,
    ({ p, n, fold }) => {
      const x = Math.abs(p[0])
      const y = p[1] - HEAD[1]
      const z = p[2] - HEAD[2]
      let color = tone
      const spot = (cx: number, cy: number, cz: number, r: number) =>
        Math.exp(-((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) / (r * r))
      // Blood shows in cheeks, nose and ears
      const flush =
        0.34 * spot(0.043, -0.034, 0.065, 0.02) +
        0.3 * spot(0, -0.035, 0.105, 0.013) +
        0.3 * smoothstep(0.073, 0.08, x)
      color = mix3(color, blood, Math.min(0.5, flush))
      // Under the eyes, and in every hollow
      color = mix3(
        color,
        shade(blood, 0.75),
        0.22 * spot(0.031, -0.017, 0.08, 0.009) * (0.5 + look.age)
      )
      color = mix3(color, shade(blood, 0.5), fold * 0.42)
      // Lips: full in the middle, thinning to the corners
      const corner = 1 - smoothstep(0.012, 0.0245, x)
      const above = y - (MOUTH_Y + 0.0026 * (x / 0.02) ** 1.6)
      const reach = (above > 0 ? 0.0066 - 0.0012 * Math.exp(-((x / 0.004) ** 2)) : 0.0092) * lips
      const lip =
        smoothstep(0.066, 0.072, z) *
        (1 - smoothstep(reach * 0.72, reach * 1.05, Math.abs(above) / Math.max(0.15, corner))) *
        smoothstep(0, 0.2, corner)
      color = mix3(color, lipTone, 0.72 * lip)
      if (shadowed > 0) {
        const cheek = -0.03 - 0.02 * smoothstep(0.05, 0.02, x)
        const beard =
          smoothstep(cheek, cheek - 0.018, y) *
          smoothstep(-0.02, 0.012, z) *
          smoothstep(-0.128, -0.108, y) *
          (1 - lip)
        color = mix3(color, mix3(color, hair, 0.55), shadowed * beard)
      }
      const inner = Math.max(0, 1 - Math.abs(above) / 0.0016) * smoothstep(0.066, 0.074, z)
      color = mix3(color, [0.05, 0.014, 0.012], inner * smoothstep(0.03, 0.022, x) * 0.85)
      return {
        color,
        pattern: STUFF.skin,
        gloss: 0.12 + 0.35 * lip + 0.12 * Math.max(0, n[1]) * spot(0, 0.05, 0.08, 0.05),
        grain: 1 - 0.6 * lip,
      }
    },
    undefined,
    headPull(layer)
  )
  growEyes(out, look, tone, hairColour(look), layer)
}

function growEyes(out: Surface, look: PersonLook, tone: V3, hair: V3, skin: Layer): void {
  const iris = linear(look.face.iris)
  const white: V3 = [0.6, 0.56, 0.52]
  const open = mix(0.9, 1.12, look.face.eyes) * (1 - 0.12 * look.age)
  const lash = mix3(hair, [0.01, 0.008, 0.008], 0.8)
  for (const side of [1, -1]) {
    const centre: V3 = [EYE[0] * side, EYE[1], EYE[2]]
    const eye = {
      centre,
      radius: EYE_RADIUS,
      forward: [0.06 * side, 0, 1] as V3,
      up: [0, 1, 0] as V3,
      pupil: [0.17, 0.17] as const,
      iris: 0.5,
    }
    const ball = side > 0 ? BONE.eyeR : BONE.eyeL
    const lid = side > 0 ? BONE.lidR : BONE.lidL
    const first = out.count
    eyeball(out, eye, { pupil: [0.004, 0.004, 0.004], iris, irisRim: shade(iris, 0.5), white }, [
      [ball, 1],
    ])
    for (let v = first; v < out.count; v++) out.coat.data[v * 4] = STUFF.eye
    const lidPaint = (): Paint => ({
      color: mix3(tone, [tone[0] * 0.8, tone[1] * 0.5, tone[2] * 0.45], 0.24),
      pattern: STUFF.skin,
      gloss: 0.25,
      grain: 0.5,
    })
    eyelid(out, eye, 1.75, 0.36 * open, [[lid, 1]], lidPaint, lash)
    eyelid(out, eye, -1.6, -0.4 * open, [[BONE.head, 1]], lidPaint, shade(tone, 0.6))
    // Eyebrows lie on the brow
    const lift = 0.0045 * (look.face.eyes - 0.5)
    const line = (
      [
        [0.0115, 0.0196],
        [0.022, 0.0246],
        [0.036, 0.0245],
        [0.049, 0.0155],
      ] as const
    ).map(([x, y]) => {
      const p = onHead(x * side, y + lift, 0.13)
      while (p[2] > HEAD[2] && skin.distance(p) > 0.0004) p[2] -= 0.0004
      return p
    })
    tube(out, {
      points: line,
      radius: (t) => {
        const w = Math.sin(Math.PI * Math.min(1, 0.16 + 0.84 * t) ** 0.8) ** 0.6
        return [0.0023 * w + 1e-5, 0.0033 * w + 1e-5]
      },
      rings: 12,
      sides: 7,
      up: [0, 1, 0],
      chain: [{ bone: BONE.brows, from: 0 }],
      paint: () => ({ color: shade(hair, 0.62), pattern: STUFF.hair, grain: 1 }),
    })
  }
}
