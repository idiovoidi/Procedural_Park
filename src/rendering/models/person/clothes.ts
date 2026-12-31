/** Clothes: a shirt with its collar, trousers and boots, and an apron or scarf over them. */

import { ball, type Pull, type Surface, sheet, tube } from '../creature/surface'
import { addScaled, clamp, distance, mix, normalize, smoothstep, type V3 } from '../creature/vec'
import { linear, shade } from './colors'
import { Layer, STUFF } from './layer'
import type { PersonLook } from './look'
import { BONE, type Measures, toward } from './skeleton'

const along = (a: V3, b: V3, t: number): V3 => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
]
const ARM = { bone: BONE.armR, twin: BONE.armL }
const FORE = { bone: BONE.foreR, twin: BONE.foreL }
const THIGH = { bone: BONE.thighR, twin: BONE.thighL }
const SHIN = { bone: BONE.shinR, twin: BONE.shinL }
const FOOT = { bone: BONE.footR, twin: BONE.footL }

/** Creases: ripples across a limb that gather where it bends. */
function creases(p: V3, centre: V3, axis: V3, reach: number, depth: number): number {
  const q: V3 = [Math.abs(p[0]) - centre[0], p[1] - centre[1], p[2] - centre[2]]
  const t = q[0] * axis[0] + q[1] * axis[1] + q[2] * axis[2]
  const fade = Math.exp(-((t / reach) ** 2))
  if (fade < 0.02) return 0
  const swirl = Math.atan2(q[2], q[0])
  return depth * fade * Math.sin(t * 150 + 2.2 * Math.sin(swirl + t * 9))
}

export function growClothes(out: Surface, look: PersonLook, m: Measures, detail: number): void {
  const { build, frame, outfit } = look
  const belly = 0.055 * build ** 1.5
  const shirt = new Layer(0.0175 / detail)
  const chestW = mix(0.116, 0.152, frame) + 0.022 * build
  const chestD = mix(0.098, 0.112, frame) + 0.022 * build
  const waistW = mix(0.111, 0.138, frame) + 0.036 * build
  const waistD = 0.095 + 0.03 * build
  shirt.add({
    a: [0, 1.32, -0.012],
    b: [0, 1.19, -0.008],
    ra: [chestW, chestD],
    rb: [mix(waistW, chestW, 0.55), mix(waistD, chestD, 0.5)],
    up: [0, 0, 1],
    bone: BONE.chest,
    k: 0.05,
  })
  shirt.add({
    a: [0, 1.15, -0.004],
    b: [0, 1.0, 0],
    ra: [waistW, waistD],
    rb: [waistW + 0.018 * (1 - frame), waistD + 0.006],
    up: [0, 0, 1],
    bone: BONE.spine,
    k: 0.05,
  })
  shirt.add({
    a: [0, 1.075, 0.02 + belly],
    ra: [0.1 + 0.05 * build, 0.09],
    caps: [0.07 + 0.02 * build, 0.07 + 0.02 * build],
    bone: BONE.spine,
    k: 0.06,
  })
  // Chest and back
  shirt.add({
    a: [0.062, 1.298, 0.058 + 0.012 * build],
    ra: [0.058, 0.05],
    caps: [0.034 + 0.016 * (1 - frame) + 0.01 * build, 0.034],
    bone: BONE.chest,
    k: 0.05,
  })
  shirt.add({
    a: [0.045, 1.418, -0.026],
    b: [m.shoulder[0] - 0.012, m.shoulder[1] - 0.002, m.shoulder[2]],
    ra: [0.056, 0.044],
    rb: [0.054, 0.046],
    bone: BONE.chest,
    k: 0.045,
  })
  // Sleeves
  const limb = 0.88 + 0.16 * build + 0.16 * frame
  const upper = toward(m.shoulder, m.elbow)
  shirt.add({
    a: m.shoulder,
    b: along(m.shoulder, m.elbow, 0.96),
    ra: [0.058 * limb, 0.06 * limb],
    rb: [0.047 * limb, 0.048 * limb],
    up: [0, 0, 1],
    k: 0.035,
    ...ARM,
  })
  const sleeve = clamp(outfit.sleeve, 0.55, 1)
  const cuffAt = (sleeve - 0.5) * 2
  const rolled = sleeve < 0.9
  const cuff = along(m.elbow, m.wrist, cuffAt)
  const fore = toward(m.elbow, m.wrist)
  const foreR = mix(0.047, 0.033, cuffAt) * limb
  shirt.add({
    a: m.elbow,
    b: addScaled(cuff, fore, -0.012),
    ra: [0.047 * limb, 0.048 * limb],
    rb: [foreR, foreR],
    caps: [0.047, 0.012],
    up: [0, 0, 1],
    k: 0.03,
    ...FORE,
  })
  // A cuff, or the thick roll of a turned-up sleeve
  shirt.add({
    a: addScaled(cuff, fore, rolled ? -0.034 : -0.04),
    b: cuff,
    ra: rolled ? [foreR * 1.13, foreR * 1.13] : [foreR * 1.06, foreR * 1.06],
    caps: [0.008, 0.008],
    up: [0, 0, 1],
    k: 0.006,
    ...FORE,
  })
  const cloth = linear(outfit.shirt)
  // Checks run round and down the body, and turn to follow each sleeve
  const upperLong = distance(m.shoulder, m.elbow)
  const checks = (p: V3, bone: number) => {
    const x = Math.abs(p[0])
    const lower = bone === BONE.foreR || bone === BONE.foreL
    const root = lower ? m.elbow : m.shoulder
    const axis = lower ? fore : upper
    const q: V3 = [x - root[0], p[1] - root[1], p[2] - root[2]]
    const down = q[0] * axis[0] + q[1] * axis[1] + q[2] * axis[2]
    const beside = q[0] * axis[1] - q[1] * axis[0]
    const off = Math.hypot(beside, q[2])
    const arm = lower ? 1 : smoothstep(0.09, 0.062, off) * smoothstep(-0.03, 0.07, down)
    return {
      grain: mix(x, m.shoulder[0] - beside, arm) + 0.55 * Math.abs(p[2]),
      flow: mix(p[1], m.shoulder[1] - down - (lower ? upperLong : 0), arm),
    }
  }
  const check = outfit.check === undefined ? null : linear(outfit.check)
  shirt.grow(
    out,
    ({ p, fold, bone }) => ({
      color: shade(
        cloth,
        (1 - 0.55 * fold) * (p[2] > 0 && Math.abs(Math.abs(p[0]) - 0.015) < 0.004 ? 0.8 : 1)
      ),
      pattern: check ? STUFF.check : STUFF.cloth,
      ...(check ? checks(p, bone) : { grain: 1 }),
    }),
    (p) =>
      creases(p, m.elbow, upper, 0.05, 0.0032) +
      creases(p, [m.shoulder[0] - 0.02, 1.36, 0], normalize([0.8, -0.6, 0]), 0.045, 0.0022) +
      creases(p, [0, 1.03, 0], [0, 1, 0], 0.05, 0.0026)
  )

  // Trousers
  const trousers = new Layer(0.0195 / detail)
  const hipW = mix(0.158, 0.146, frame) + 0.028 * build
  trousers.add({
    a: [0, 1.02, 0.001],
    b: [0, 0.925, -0.008],
    ra: [waistW + 0.022, waistD + 0.012 + belly * 0.55],
    rb: [hipW, 0.108 + 0.022 * build],
    caps: [0.012, 0.07],
    up: [0, 0, 1],
    bone: BONE.hips,
    k: 0.04,
  })
  trousers.add({
    a: [0.062, 0.9, -0.05],
    ra: [0.078, 0.082],
    caps: [0.068 + 0.012 * build, 0.068],
    bone: BONE.hips,
    k: 0.05,
  })
  trousers.add({
    a: m.hip,
    b: m.knee,
    ra: [0.079 + 0.014 * build, 0.09 + 0.014 * build],
    rb: [0.057 + 0.007 * build, 0.061 + 0.007 * build],
    up: [0, 0, 1],
    k: 0.03,
    ...THIGH,
  })
  trousers.add({
    a: m.knee,
    b: [m.ankle[0], 0.135, m.ankle[2] + 0.006],
    ra: [0.057 + 0.007 * build, 0.061 + 0.007 * build],
    rb: [0.06, 0.066],
    caps: [0.055, 0.012],
    up: [0, 0, 1],
    k: 0.025,
    ...SHIN,
  })
  const denim = linear(outfit.trousers)
  trousers.grow(
    out,
    ({ p, fold }) => ({
      // Worn paler over the knees
      color: shade(
        denim,
        (1 - 0.6 * fold) *
          (1 + 0.22 * Math.exp(-(((p[1] - m.knee[1]) / 0.07) ** 2)) * smoothstep(0, 0.05, p[2]))
      ),
      pattern: STUFF.cloth,
      grain: 1.4,
    }),
    (p) =>
      creases(p, m.knee, [0, 1, 0], 0.05, 0.002) +
      creases(p, [m.ankle[0], 0.17, m.ankle[2]], [0, 1, 0], 0.045, 0.0035) +
      creases(p, [0.05, 0.86, 0.05], normalize([-0.5, 0.86, 0]), 0.04, 0.003)
  )

  growBoots(out, look, m, detail)
  growCollar(out, look, cloth)
  if (outfit.apron === undefined) {
    growBelt(out, trousers, leatherOf(look))
    growButtons(out, shirt, cloth)
  }
  if (outfit.apron !== undefined) growApron(out, linear(outfit.apron), shirt, trousers)
}

const leatherOf = (look: PersonLook): V3 => shade(linear(look.outfit.boots), 0.7)

/** How far out clothes come at angle `a` round the body. */
function girthAt(gap: (p: V3) => number, y: number, a: number): number {
  let r = 0.36
  for (let i = 0; i < 24 && r > 0.05; i++) {
    const d = gap([Math.sin(a) * r, y, Math.cos(a) * r])
    if (d < 0.0008) break
    r -= d * 0.9
  }
  return r
}

/** A belt, with a buckle. */
function growBelt(out: Surface, trousers: Layer, leather: V3): void {
  const Y = 0.995
  const COLUMNS = 40
  const gap = (p: V3) => trousers.distance(p)
  const r = Array.from({ length: COLUMNS + 1 }, (_, i) =>
    girthAt(gap, Y, (i / COLUMNS) * Math.PI * 2)
  )
  sheet(out, {
    at: (u, v) => {
      const a = v * Math.PI * 2
      const at = Math.min(COLUMNS - 1, Math.floor(v * COLUMNS))
      const out = mix(r[at], r[at + 1], v * COLUMNS - at) + 0.0045 * Math.sin(Math.PI * u) ** 0.4
      return [Math.sin(a) * out, Y + 0.019 * (1 - 2 * u), Math.cos(a) * out]
    },
    rows: 5,
    columns: COLUMNS,
    pull: () => [[BONE.hips, 1]],
    paint: () => ({ color: leather, pattern: STUFF.leather, gloss: 0.4, grain: 1 }),
  })
  const z = r[0] + 0.0065
  const ring: V3[] = [
    [-0.02, Y + 0.02, z],
    [0.02, Y + 0.02, z],
    [0.02, Y - 0.02, z],
    [-0.02, Y - 0.02, z],
  ]
  for (let i = 0; i < 4; i++) {
    tube(out, {
      points: [ring[i], ring[(i + 1) % 4]],
      radius: () => [0.0028, 0.0028],
      rings: 1,
      sides: 6,
      up: [0, 0, 1],
      chain: [{ bone: BONE.hips, from: 0 }],
      paint: () => ({ color: [0.42, 0.3, 0.12], pattern: STUFF.metal, gloss: 1 }),
    })
  }
}

/** The buttons down the front of the shirt. */
function growButtons(out: Surface, shirt: Layer, cloth: V3): void {
  for (let i = 0; i < 5; i++) {
    const y = 1.36 - i * 0.075
    const z = girthAt((p) => shirt.distance(p), y, 0)
    ball(
      out,
      [0, y, z + 0.0005],
      [0.0062, 0.0062, 0.0026],
      [0, 0, 1],
      [0, 1, 0],
      [[i < 3 ? BONE.chest : BONE.spine, 1]],
      () => ({ color: shade(cloth, 0.45), pattern: STUFF.leather, gloss: 0.8 }),
      5
    )
  }
}

function growBoots(out: Surface, look: PersonLook, m: Measures, detail: number): void {
  const boots = new Layer(0.0135 / detail)
  const x = m.ankle[0]
  const turn = 0.14
  const s = mix(0.92, 1.05, look.frame)
  const on = (side: number, y: number, fore: number): V3 => [
    x + (side * Math.cos(turn) + fore * Math.sin(turn)) * s,
    y,
    m.ankle[2] + 0.012 + fore * s,
  ]
  boots.add({
    a: on(0, 0.19, -0.004),
    b: on(0, 0.075, -0.006),
    ra: [0.05, 0.054],
    rb: [0.043, 0.05],
    caps: [0.01, 0.03],
    up: [0, 0, 1],
    k: 0.02,
    ...SHIN,
  })
  boots.add({
    a: on(0, 0.044, -0.03),
    b: on(0, 0.056, 0.05),
    ra: [0.041, 0.046],
    rb: [0.043, 0.044],
    k: 0.02,
    ...FOOT,
  })
  boots.add({
    a: on(0, 0.044, 0.05),
    b: on(0.003, 0.037, 0.135),
    ra: [0.045, 0.042],
    rb: [0.044, 0.033],
    caps: [0.04, 0.042],
    k: 0.02,
    ...FOOT,
  })
  // Welt and sole
  boots.add({
    a: on(0, 0.012, -0.036),
    b: on(0.002, 0.012, 0.138),
    ra: [0.046, 0.014],
    rb: [0.05, 0.014],
    caps: [0.038, 0.044],
    k: 0.003,
    ...FOOT,
  })
  const leather = linear(look.outfit.boots)
  boots.grow(
    out,
    ({ p, fold }) => ({
      color: p[1] < 0.024 ? [0.018, 0.014, 0.012] : shade(leather, 1 - 0.6 * fold),
      pattern: STUFF.leather,
      gloss: p[1] < 0.024 ? 0 : 0.35,
      grain: 1,
    }),
    // A flat sole
    (p, n) => (p[1] < 0.004 && n[1] < -0.3 ? (0.001 - p[1]) / n[1] : 0)
  )
}

function growCollar(out: Surface, look: PersonLook, cloth: V3): void {
  const neck = mix(0.046, 0.06, look.frame) + 0.007 * look.build
  const { scarf } = look.outfit
  const ring = (a: number, r: number, y: number): V3 => [
    Math.sin(a) * (neck + r),
    y - 0.022 * Math.max(0, Math.cos(a)) - 0.004 * Math.cos(2 * a),
    -0.026 + Math.cos(a) * (neck * 1.02 + r),
  ]
  const pull: Pull = [
    [BONE.neck, 0.35],
    [BONE.chest, 0.65],
  ]
  // The stand, then the fall turned down over it, open at the front
  sheet(out, {
    at: (u, v) => {
      const a = mix(0.16 + 0.2 * u, Math.PI * 2 - 0.16 - 0.2 * u, v)
      const over = smoothstep(0.35, 0.5, u)
      const down = clamp((u - 0.42) / 0.58)
      const point = Math.exp(-((Math.min(v, 1 - v) / 0.07) ** 2))
      const r = mix(0.006, 0.0125, over) + 0.02 * down + 0.004 * down * point
      const y = mix(
        1.452 + 0.042 * Math.min(1, u / 0.4),
        1.492 - down * (0.038 + 0.024 * point),
        over
      )
      return ring(a, r, y)
    },
    rows: 12,
    columns: 36,
    pull: () => pull,
    paint: (u) => ({
      color: shade(cloth, u < 0.3 ? 0.6 : 1.04),
      pattern: STUFF.cloth,
      grain: 1,
    }),
  })
  if (scarf === undefined) return
  const colour = linear(scarf)
  const points: V3[] = []
  for (let i = 0; i <= 16; i++) points.push(ring((i / 16) * Math.PI * 2, 0.017, 1.462))
  const paint = () => ({ color: colour, pattern: STUFF.cloth, grain: 1 })
  tube(out, {
    points,
    radius: (t) => [0.0125 + 0.002 * Math.sin(t * 40), 0.017],
    rings: 48,
    sides: 10,
    chain: [{ bone: BONE.chest, from: 0 }],
    paint,
  })
  for (const side of [1, -1]) {
    const knot = ring(0, 0.026, 1.45)
    tube(out, {
      points: [knot, [side * 0.02, 1.415, knot[2] + 0.02], [side * 0.036, 1.372, knot[2] + 0.03]],
      radius: (t) => [0.006, mix(0.01, 0.022, t) * (t > 0.96 ? 0.2 : 1)],
      rings: 12,
      sides: 8,
      up: [1, 0, 0],
      chain: [{ bone: BONE.chest, from: 0 }],
      paint,
    })
  }
}

function growApron(out: Surface, colour: V3, shirt: Layer, trousers: Layer): void {
  const TOP = 1.335
  const WAIST = 1.045
  const HEM = 0.56
  const surface = (p: V3) => Math.min(shirt.distance(p), trousers.distance(p))
  const reach = (y: number, a: number) => girthAt(surface, y, a)
  // Measured once over the front, then read between the marks
  const LOW = 0.92
  const WIDE = 1.34
  const ROWS = 24
  const COLUMNS = 14
  const marks: number[] = []
  for (let j = 0; j <= ROWS; j++) {
    for (let i = 0; i <= COLUMNS; i++) {
      marks.push(reach(mix(LOW, TOP, j / ROWS), (i / COLUMNS) * WIDE))
    }
  }
  const front = (y: number, angle: number): number => {
    const v = clamp((y - LOW) / (TOP - LOW)) * ROWS
    const u = clamp(Math.abs(angle) / WIDE) * COLUMNS
    const j = Math.min(ROWS - 1, Math.floor(v))
    const i = Math.min(COLUMNS - 1, Math.floor(u))
    const at = i + j * (COLUMNS + 1)
    const low = mix(marks[at], marks[at + 1], u - i)
    const high = mix(marks[at + COLUMNS + 1], marks[at + COLUMNS + 2], u - i)
    return mix(low, high, v - j)
  }
  const half = (y: number) =>
    y > WAIST
      ? mix(1.28, 0.62, smoothstep(WAIST, WAIST + 0.12, y))
      : mix(1.28, 1.16, (WAIST - y) / (WAIST - HEM))
  const drape = (u: number, v: number): V3 => {
    const y = mix(TOP, HEM, u)
    const a = (v * 2 - 1) * half(y)
    let r = front(Math.max(y, 0.93), a)
    if (y > WAIST) {
      // The bib spans the hollows of the chest
      r = Math.max(r, 0.5 * (front(y, a * 0.6) + front(Math.min(TOP, y + 0.05), a)))
    } else {
      const hang = (0.93 - Math.min(0.93, y)) / (0.93 - HEM)
      r += hang * (0.018 + 0.01 * Math.cos(a * 5.5) + 0.004 * Math.sin(a * 13 + 1))
    }
    r += 0.0075 + 0.0015 * Math.sin(a * 9 + y * 30)
    return [Math.sin(a) * r, y, Math.cos(a) * r]
  }
  const pull = (y: number, x: number): Pull => {
    if (y > 1.2) return [[BONE.chest, 1]]
    if (y > WAIST) {
      const t = smoothstep(WAIST, 1.2, y)
      return [
        [BONE.chest, t],
        [BONE.spine, 1 - t],
      ]
    }
    // Below the waist it follows the legs, half and half in the middle
    const legs = 0.75 * smoothstep(0.95, 0.7, y)
    const right = clamp(0.5 + x / 0.16)
    return [
      [BONE.hips, 1 - legs],
      [BONE.thighR, legs * right],
      [BONE.thighL, legs * (1 - right)],
    ].filter((s) => s[1] > 0.001) as unknown as Pull
  }
  const canvas = (u: number, v: number) => {
    const y = mix(TOP, HEM, u)
    const edge = Math.min(
      u * (TOP - HEM),
      (1 - u) * (TOP - HEM),
      Math.min(v, 1 - v) * half(y) * 0.3
    )
    const hem = edge < 0.012 ? 0.84 : 1
    const band = Math.abs(y - WAIST) < 0.014 ? 0.88 : 1
    const damp = 0.95 + 0.07 * Math.sin(v * 17 + y * 9)
    return { color: shade(colour, hem * band * damp), pattern: STUFF.cloth, grain: 1.5 }
  }
  sheet(out, {
    at: drape,
    rows: 34,
    columns: 28,
    pull: (u, v) => pull(mix(TOP, HEM, u), drape(u, v)[0]),
    paint: (u, v) => canvas(u, v),
  })
  // A wide pocket across the lap, and a pencil in the bib
  sheet(out, {
    at: (u, v) => {
      const at = drape(mix(0.44, 0.66, u), mix(0.24, 0.76, v))
      const bulge = 0.006 + 0.009 * Math.sin(Math.PI * v) * (1 - 0.6 * u)
      return addScaled(
        at,
        normalize([at[0], 0, at[2]]),
        bulge * (v < 0.02 || v > 0.98 || u > 0.98 ? 0.3 : 1)
      )
    },
    rows: 10,
    columns: 20,
    pull: (u, v) => {
      const at = drape(mix(0.44, 0.66, u), mix(0.24, 0.76, v))
      return pull(at[1], at[0])
    },
    paint: (u, v) => ({
      color: shade(colour, u < 0.09 || Math.abs(v - 0.5) < 0.02 ? 0.8 : 0.96),
      pattern: STUFF.cloth,
      grain: 1.5,
    }),
  })
  // Straps over the shoulders to the back, and the ties round the waist
  const strap = shade(colour, 0.9)
  const flat = (points: V3[], ups: V3, rings: number, bone: number) =>
    tube(out, {
      points,
      radius: () => [0.0025, 0.013],
      rings,
      sides: 8,
      up: ups,
      chain: [{ bone, from: 0 }],
      paint: () => ({ color: strap, pattern: STUFF.cloth, grain: 1.5 }),
    })
  for (const side of [1, -1]) {
    const line: V3[] = []
    for (let i = 0; i <= 12; i++) {
      // Over the shoulder: up the front, across, down the back
      const a = (i / 12) * Math.PI
      const x = side * mix(0.098, 0.05, i / 12)
      const d: V3 = [0, Math.sin(a), Math.cos(a)]
      let r = 0.3
      const from: V3 = [x, 1.33, -0.02]
      while (r > 0.03 && shirt.distance(addScaled(from, d, r)) > 0.004) r -= 0.002
      line.push(addScaled(from, d, r))
    }
    // They cross between the shoulder blades and run down to the ties
    for (const [y, x2] of [
      [1.24, 0.02],
      [1.13, -0.035],
      [WAIST, -0.06],
    ]) {
      const a = Math.PI - side * x2 * 7
      line.push([side * x2, y, -reach(y, a) - 0.004])
    }
    flat(line, [1, 0, 0], 40, BONE.chest)
  }
  const ties: V3[] = []
  for (let i = 0; i <= 20; i++) {
    const a = 1.2 + (i / 20) * (Math.PI * 2 - 2.4)
    const r = reach(WAIST, a) + 0.005
    ties.push([Math.sin(a) * r, WAIST, Math.cos(a) * r])
  }
  flat(ties, [0, 1, 0], 40, BONE.spine)
  const back = -reach(WAIST, Math.PI) - 0.008
  for (const side of [1, -1]) {
    flat(
      [
        [0, WAIST, back],
        [side * 0.045, WAIST + 0.03, back - 0.02],
        [side * 0.06, WAIST - 0.005, back - 0.018],
        [0, WAIST, back - 0.004],
      ],
      [0, 0, 1],
      14,
      BONE.spine
    )
    flat(
      [
        [0, WAIST, back],
        [side * 0.022, WAIST - 0.07, back - 0.014],
        [side * 0.034, WAIST - 0.17, back - 0.012],
      ],
      [1, 0, 0],
      10,
      BONE.hips
    )
  }
}
