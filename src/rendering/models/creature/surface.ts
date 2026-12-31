/**
 * The creature's one mesh while it is being built: every vertex with its colour, how it is
 * covered, and the bones that move it. The body's skin goes in first (field.ts), then the parts
 * that sit on or grow out of it, built here as tubes, sheets, eyes and crystals.
 */

import { STUFF } from './light-bake'
import {
  add,
  addScaled,
  cross,
  curveAt,
  dot,
  length,
  mix,
  normalize,
  perpendicular,
  rotate,
  scale,
  sub,
  type V3,
} from './vec'

/** Up to four bones and how much each one moves the vertex. */
export type Pull = Array<readonly [bone: number, weight: number]>

export type Paint = {
  /** Linear RGB. */
  color: V3
  /** How strongly the body pattern shows here. */
  pattern?: number
  /** 0 dull skin, 1 wet or polished. */
  gloss?: number
  /** How much fur, scale or feather texture shows. */
  grain?: number
  /** Distance along the body, for patterns that follow it. */
  flow?: number
  /** How much light comes through from behind, 0..1, for parts that aren't thin sheets. */
  thin?: number
  /** What it is made of, if not skin (a number from light-bake.ts). */
  stuff?: number
  /** Signed distance from the line between the lips, and how dark that line is. */
  lip?: readonly [distance: number, strength: number]
}

/** A list of numbers per vertex that grows as needed, without a JavaScript array's overhead. */
class Column<T extends Float32Array | Uint8Array> {
  data: T
  private readonly make: (length: number) => T
  readonly width: number

  constructor(make: (length: number) => T, width: number, capacity: number) {
    this.make = make
    this.width = width
    this.data = make(capacity * width)
  }

  /** Where vertex `id` starts, with room for it. */
  at(id: number): number {
    const start = id * this.width
    if (start + this.width > this.data.length) {
      const bigger = this.make(this.data.length * 2)
      bigger.set(this.data)
      this.data = bigger
    }
    return start
  }

  used(count: number): T {
    return this.data.slice(0, count * this.width) as T
  }
}

const floats = (length: number) => new Float32Array(length)
const bytes = (length: number) => new Uint8Array(length)
const CAPACITY = 6000

export class Surface {
  readonly position = new Column(floats, 3, CAPACITY)
  readonly normal = new Column(floats, 3, CAPACITY)
  readonly color = new Column(floats, 3, CAPACITY)
  readonly coat = new Column(floats, 4, CAPACITY)
  readonly lip = new Column(floats, 2, CAPACITY)
  /** For the skin's light: open, thin, stuff, own skin (see light-bake.ts, which fills it in). */
  readonly light = new Column(bytes, 4, CAPACITY)
  readonly skinIndex = new Column(bytes, 4, CAPACITY)
  readonly skinWeight = new Column(floats, 4, CAPACITY)
  /** Triangles of closed parts, and of thin sheets seen from both sides. */
  readonly solid: number[] = []
  readonly thin: number[] = []
  count = 0

  vertex(p: V3, n: V3, paint: Paint, pull: Pull): number {
    const id = this.count++
    let at = this.position.at(id)
    this.normal.at(id)
    this.color.at(id)
    const color = paint.color
    for (let a = 0; a < 3; a++) {
      this.position.data[at + a] = p[a]
      this.normal.data[at + a] = n[a]
      this.color.data[at + a] = color[a]
    }
    at = this.coat.at(id)
    const coat = this.coat.data
    coat[at] = paint.pattern ?? 0
    coat[at + 1] = paint.gloss ?? 0
    coat[at + 2] = paint.grain ?? 0
    coat[at + 3] = paint.flow ?? 0
    at = this.lip.at(id)
    this.lip.data[at] = paint.lip ? paint.lip[0] : 1
    this.lip.data[at + 1] = paint.lip ? paint.lip[1] : 0
    at = this.light.at(id)
    this.light.data[at + 1] = Math.round(255 * (paint.thin ?? 0))
    this.light.data[at + 2] = paint.stuff ?? 0
    at = this.skinWeight.at(id)
    this.skinIndex.at(id)
    const used = Math.min(4, pull.length)
    let total = 0
    for (let i = 0; i < used; i++) total += pull[i][1]
    for (let i = 0; i < used; i++) {
      this.skinIndex.data[at + i] = pull[i][0]
      this.skinWeight.data[at + i] = total > 0 ? pull[i][1] / total : i === 0 ? 1 : 0
    }
    return id
  }

  /** Another vertex just like `from`. */
  copy(from: number): number {
    const id = this.count++
    for (const column of [
      this.position,
      this.normal,
      this.color,
      this.coat,
      this.lip,
      this.light,
      this.skinIndex,
      this.skinWeight,
    ]) {
      const at = column.at(id)
      column.data.copyWithin(at, from * column.width, (from + 1) * column.width)
    }
    return id
  }

  /** A new vertex half way between two others, sharing out their colour and bones. */
  between(a: number, b: number): number {
    const id = this.count++
    this.light.at(id)
    for (const column of [this.position, this.normal, this.color, this.coat, this.lip]) {
      const { width } = column
      const at = column.at(id)
      const { data } = column
      for (let i = 0; i < width; i++) data[at + i] = (data[a * width + i] + data[b * width + i]) / 2
    }
    const n = this.normal.data
    const long = Math.hypot(n[id * 3], n[id * 3 + 1], n[id * 3 + 2]) || 1
    for (let i = 0; i < 3; i++) n[id * 3 + i] /= long
    const at = this.skinWeight.at(id)
    this.skinIndex.at(id)
    const bones = this.skinIndex.data
    const weights = this.skinWeight.data
    let used = 0
    for (const from of [a * 4, b * 4]) {
      for (let i = from; i < from + 4; i++) {
        const w = weights[i] / 2
        if (w <= 0) continue
        let slot = 0
        while (slot < used && _bones[slot] !== bones[i]) slot++
        if (slot === used) {
          _bones[used] = bones[i]
          _weights[used++] = 0
        }
        _weights[slot] += w
      }
    }
    // The four that pull hardest
    let total = 0
    for (let i = 0; i < 4; i++) {
      let best = i
      for (let k = i + 1; k < used; k++) if (_weights[k] > _weights[best]) best = k
      if (i >= used) break
      const w = _weights[best]
      const bone = _bones[best]
      _weights[best] = _weights[i]
      _bones[best] = _bones[i]
      weights[at + i] = w
      bones[at + i] = bone
      total += w
    }
    for (let i = 0; i < 4; i++) weights[at + i] /= total
    return id
  }
}

const _bones = new Uint8Array(8)
const _weights = new Float64Array(8)

/** Bones spaced along a tube: each one takes over from the one before at its `from` (0..1). */
export type Chain = ReadonlyArray<{ bone: number; from: number }>

export function pullAlong(chain: Chain, t: number): Pull {
  let i = 0
  while (i + 1 < chain.length && t >= chain[i + 1].from) i++
  const here = chain[i]
  const next = chain[i + 1]
  const start = here.from
  const end = next ? next.from : 1
  const at = end > start ? (t - start) / (end - start) : 1
  // Half and half at each joint, wholly one bone's mid-way between two
  if (at < 0.5 && i > 0) {
    const w = 0.5 + at
    return [
      [here.bone, w],
      [chain[i - 1].bone, 1 - w],
    ]
  }
  if (at >= 0.5 && next) {
    const w = 1.5 - at
    return [
      [here.bone, w],
      [next.bone, 1 - w],
    ]
  }
  return [[here.bone, 1]]
}

export type TubeOptions = {
  /** Control points of the centre line, root first. */
  points: readonly V3[]
  /** Half width and half height at `t` along the tube. */
  radius: (t: number) => readonly [number, number]
  rings: number
  sides: number
  /** Which way "height" points at the root. */
  up?: V3
  chain: Chain
  paint: (t: number, angle: number, p: V3, n: V3) => Paint
  /** Facets instead of smooth shading. */
  faceted?: boolean
  /** Extra turn of the cross-section by the tip, in radians. */
  twist?: number
  /** How far something sculpted into it stands out at a point. */
  relief?: (p: V3, t: number) => number
}

/** A tapering tube swept along a curve: tails, horns, claws, wing arms, tendrils, serpents. */
export function tube(out: Surface, options: TubeOptions): void {
  const { points, radius, rings, sides, chain, paint } = options
  const centres: V3[] = []
  for (let r = 0; r <= rings; r++) centres.push(curveAt(points, r / rings))
  let up = options.up ?? [0, 1, 0]
  const grid: V3[][] = []
  const axes: V3[] = []
  for (let r = 0; r <= rings; r++) {
    const axis = normalize(sub(centres[Math.min(rings, r + 1)], centres[Math.max(0, r - 1)]))
    // Carry the frame along the curve so the tube never twists by itself
    up = perpendicular(axis, up)
    const turned = options.twist ? rotate(up, axis, (options.twist * r) / rings) : up
    const side = cross(turned, axis)
    const [w, h] = radius(r / rings)
    const ring: V3[] = []
    for (let s = 0; s < sides; s++) {
      const angle = (s / sides) * Math.PI * 2
      const p = addScaled(
        addScaled(centres[r], side, Math.sin(angle) * w),
        turned,
        Math.cos(angle) * h
      )
      const out = options.relief?.(p, r / rings) ?? 0
      ring.push(
        out === 0
          ? p
          : addScaled(addScaled(p, side, Math.sin(angle) * out), turned, Math.cos(angle) * out)
      )
    }
    grid.push(ring)
    axes.push(axis)
  }

  if (options.faceted) {
    for (let r = 0; r < rings; r++) {
      for (let s = 0; s < sides; s++) {
        const q = (s + 1) % sides
        facet(
          out,
          [grid[r][s], grid[r][q], grid[r + 1][q], grid[r + 1][s]],
          [r / rings, r / rings, (r + 1) / rings, (r + 1) / rings],
          (s / sides) * Math.PI * 2,
          options
        )
      }
    }
    return
  }

  const first = out.count
  for (let r = 0; r <= rings; r++) {
    const t = r / rings
    const pull = pullAlong(chain, t)
    for (let s = 0; s < sides; s++) {
      const p = grid[r][s]
      const around = sub(grid[r][(s + 1) % sides], grid[r][(s + sides - 1) % sides])
      const along = sub(grid[Math.min(rings, r + 1)][s], grid[Math.max(0, r - 1)][s])
      let n = cross(along, around)
      n = length(n) > 1e-12 ? normalize(n) : axes[r]
      // A closed tip has no slope of its own: face it outward along the tube
      if (r === rings && radius(1)[0] < 1e-3) n = normalize(add(n, axes[r]))
      out.vertex(p, n, paint(t, (s / sides) * Math.PI * 2, p, n), pull)
    }
  }
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < sides; s++) {
      const q = (s + 1) % sides
      const a = first + r * sides + s
      const b = first + r * sides + q
      const c = first + (r + 1) * sides + q
      const d = first + (r + 1) * sides + s
      out.solid.push(a, c, b, a, d, c)
    }
  }
}

function facet(
  out: Surface,
  corners: [V3, V3, V3, V3],
  ts: [number, number, number, number],
  angle: number,
  options: TubeOptions
): void {
  const n = normalize(cross(sub(corners[3], corners[0]), sub(corners[1], corners[0])))
  const n2 = normalize(cross(sub(corners[3], corners[1]), sub(corners[2], corners[1])))
  const face = length(add(n, n2)) > 0.1 ? normalize(add(n, n2)) : n
  const ids = corners.map((p, i) =>
    out.vertex(p, face, options.paint(ts[i], angle, p, face), pullAlong(options.chain, ts[i]))
  )
  out.solid.push(ids[0], ids[2], ids[1], ids[0], ids[3], ids[2])
}

export type SheetOptions = {
  /** Point at `u` (root to tip) and `v` (across), each 0..1. */
  at: (u: number, v: number) => V3
  rows: number
  columns: number
  pull: (u: number, v: number) => Pull
  paint: (u: number, v: number, p: V3, n: V3) => Paint
}

/** A thin sheet seen from both sides: wing skin, fins, feathers. */
export function sheet(out: Surface, options: SheetOptions): void {
  const { at, rows, columns, pull, paint } = options
  const first = out.count
  const e = 0.02
  for (let r = 0; r <= rows; r++) {
    const u = r / rows
    for (let c = 0; c <= columns; c++) {
      const v = c / columns
      const p = at(u, v)
      const du = sub(at(Math.min(1, u + e), v), at(Math.max(0, u - e), v))
      const dv = sub(at(u, Math.min(1, v + e)), at(u, Math.max(0, v - e)))
      const n = normalize(cross(du, dv))
      out.vertex(p, n, paint(u, v, p, n), pull(u, v))
    }
  }
  const wide = columns + 1
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const a = first + r * wide + c
      out.thin.push(a, a + wide, a + 1, a + 1, a + wide, a + wide + 1)
    }
  }
}

/** A squashed ball, for toes, nose pads and beads. `axis` is its long way. */
export function ball(
  out: Surface,
  centre: V3,
  radius: V3,
  axis: V3,
  up: V3,
  pull: Pull,
  paint: (p: V3, n: V3) => Paint,
  detail = 6
): void {
  const f = normalize(axis)
  const u = perpendicular(f, up)
  const s = cross(u, f)
  const rings = detail
  const sides = detail + 2
  const first = out.count
  for (let r = 0; r <= rings; r++) {
    const polar = (r / rings) * Math.PI
    for (let i = 0; i < sides; i++) {
      const angle = (i / sides) * Math.PI * 2
      const d: V3 = [
        Math.sin(polar) * Math.sin(angle),
        Math.sin(polar) * Math.cos(angle),
        Math.cos(polar),
      ]
      let p = centre
      p = addScaled(p, s, d[0] * radius[0])
      p = addScaled(p, u, d[1] * radius[1])
      p = addScaled(p, f, d[2] * radius[2])
      let n: V3 = [0, 0, 0]
      n = addScaled(n, s, d[0] / radius[0])
      n = addScaled(n, u, d[1] / radius[1])
      n = normalize(addScaled(n, f, d[2] / radius[2]))
      out.vertex(p, n, paint(p, n), pull)
    }
  }
  for (let r = 0; r < rings; r++) {
    for (let i = 0; i < sides; i++) {
      const q = (i + 1) % sides
      const a = first + r * sides + i
      const b = first + r * sides + q
      const c = first + (r + 1) * sides + q
      const d = first + (r + 1) * sides + i
      if (r > 0) out.solid.push(a, b, c)
      if (r < rings - 1) out.solid.push(a, c, d)
    }
  }
}

/** Colour bands of an eye, from the middle of the pupil outward. */
export type EyeColours = {
  pupil: V3
  iris: V3
  irisRim: V3
  white: V3
}

export type EyeShape = {
  centre: V3
  radius: number
  /** Where it looks at rest, and which way is up. */
  forward: V3
  up: V3
  /** Share of the ball the pupil and the iris take, as angles in radians. */
  pupil: readonly [wide: number, high: number]
  iris: number
}

/**
 * An eyeball: rings around the line of sight, with doubled rings where the colour changes, so
 * pupil and iris have crisp edges without a texture.
 */
export function eyeball(out: Surface, eye: EyeShape, colours: EyeColours, pull: Pull): void {
  const f = normalize(eye.forward)
  const u = perpendicular(f, eye.up)
  const s = cross(u, f)
  const sides = 18
  const { iris } = eye
  const dark = scale(colours.iris, 0.45)
  // Each ring: its angle from the line of sight (the pupil's own shape for the inner ones)
  const rings: Array<{ angle: number | 'pupil'; color: V3; gloss: number }> = [
    { angle: 0, color: colours.pupil, gloss: 1 },
    { angle: 'pupil', color: colours.pupil, gloss: 1 },
    { angle: 'pupil', color: dark, gloss: 1 },
    { angle: iris * 0.72, color: colours.iris, gloss: 1 },
    { angle: iris * 0.92, color: colours.irisRim, gloss: 1 },
    { angle: iris, color: scale(colours.irisRim, 0.3), gloss: 1 },
    { angle: iris * 1.04, color: scale(colours.white, 0.8), gloss: 1 },
    { angle: Math.max(iris * 1.2, 1.2), color: colours.white, gloss: 1 },
    { angle: 1.9, color: scale(colours.white, 0.5), gloss: 1 },
  ]
  const first = out.count
  for (const ring of rings) {
    for (let i = 0; i < sides; i++) {
      const around = (i / sides) * Math.PI * 2
      const sin = Math.sin(around)
      const cos = Math.cos(around)
      const angle =
        ring.angle === 'pupil' ? 1 / Math.hypot(sin / eye.pupil[0], cos / eye.pupil[1]) : ring.angle
      // The cornea bulges a little over the iris
      const bulge = eye.radius * (1 + 0.06 * Math.max(0, 1 - (angle / iris) ** 2))
      let d: V3 = scale(f, Math.cos(angle))
      d = addScaled(d, s, Math.sin(angle) * sin)
      d = addScaled(d, u, Math.sin(angle) * cos)
      const p = addScaled(eye.centre, d, bulge)
      // Fine spokes in the iris
      const spoke = ring.angle !== 0 && ring.color === colours.iris ? 0.85 + 0.3 * (i % 2) : 1
      out.vertex(
        p,
        d,
        { color: scale(ring.color, spoke), gloss: ring.gloss, stuff: STUFF.eye },
        pull
      )
    }
  }
  for (let r = 0; r < rings.length - 1; r++) {
    for (let i = 0; i < sides; i++) {
      const q = (i + 1) % sides
      const a = first + r * sides + i
      const b = first + r * sides + q
      const c = first + (r + 1) * sides + q
      const d = first + (r + 1) * sides + i
      if (r > 0) out.solid.push(a, b, c)
      out.solid.push(a, c, d)
    }
  }
}

/** A lid is a sheet in the mesh but not in life: little light comes through it. */
const LID = 0.15

/**
 * An eyelid: a slice of a ball a little bigger than the eye, hinged on the line between the
 * corners of the eye, so turning its bone around that line closes it. `from` and `to` are angles
 * around the hinge, 0 straight ahead and positive upward; `to` is the lid's edge.
 */
export function eyelid(
  out: Surface,
  eye: Pick<EyeShape, 'centre' | 'radius' | 'forward' | 'up'>,
  from: number,
  to: number,
  pull: Pull,
  paint: (p: V3, n: V3) => Paint,
  rim: V3
): void {
  const f = normalize(eye.forward)
  const u = perpendicular(f, eye.up)
  const s = cross(u, f)
  const across = 10
  const deep = 4
  const outer = eye.radius * 1.13
  const first = out.count
  const point = (a: number, h: number, r: number): { p: V3; n: V3 } => {
    // `a` runs corner to corner, `h` is the angle around the hinge
    const ring = Math.sin(a)
    let n: V3 = scale(s, -Math.cos(a))
    n = addScaled(n, f, ring * Math.cos(h))
    n = addScaled(n, u, ring * Math.sin(h))
    return { p: addScaled(eye.centre, n, r), n }
  }
  for (let j = 0; j <= deep + 2; j++) {
    for (let i = 0; i <= across; i++) {
      const a = (i / across) * Math.PI
      if (j <= deep) {
        const t = j / deep
        // The edge swells into a soft rim
        const { p, n } = point(a, mix(from, to, t), outer * (1 + 0.035 * t * t))
        out.vertex(p, n, { thin: LID, ...paint(p, n) }, pull)
      } else {
        // The rim turns inward onto the eye, dark like a lash line
        const inner = point(a, to, j === deep + 1 ? outer * 1.01 : eye.radius * 0.99)
        const edge = Math.sign(to - from)
        let n: V3 = scale(f, -Math.sin(to) * edge)
        n = normalize(addScaled(addScaled(n, u, Math.cos(to) * edge), f, 0.6))
        out.vertex(inner.p, n, { color: rim, gloss: 0.6, thin: LID }, pull)
      }
    }
  }
  const wide = across + 1
  const facing = to > from
  for (let j = 0; j < deep + 2; j++) {
    for (let i = 0; i < across; i++) {
      const a = first + j * wide + i
      const b = a + 1
      const c = a + wide
      const d = c + 1
      if (facing) out.thin.push(a, b, d, a, d, c)
      else out.thin.push(a, d, b, a, c, d)
    }
  }
}

/** A six-sided crystal with a pointed end, flat facets and light gathering toward its tip. */
export function crystal(
  out: Surface,
  root: V3,
  direction: V3,
  size: { length: number; radius: number },
  pull: Pull,
  colours: { root: V3; tip: V3 },
  turn: number
): void {
  const axis = normalize(direction)
  const up = rotate(perpendicular(axis, [0.3, 1, 0.2]), axis, turn)
  const side = cross(up, axis)
  const sides = 6
  // Uneven facets: no two the same width
  const angles = Array.from(
    { length: sides },
    (_, i) => ((i + 0.22 * Math.sin(i * 2.4 + turn * 3)) / sides) * Math.PI * 2
  )
  const ring = (t: number, r: number) =>
    angles.map((a) =>
      addScaled(
        addScaled(addScaled(root, axis, t * size.length), side, Math.sin(a) * r),
        up,
        Math.cos(a) * r
      )
    )
  const base = ring(0, size.radius * 0.72)
  const shoulder = ring(0.68, size.radius)
  // The point sits off centre, as real crystal ends do
  const tip = addScaled(
    addScaled(root, axis, size.length),
    side,
    size.radius * 0.25 * Math.sin(turn * 5)
  )
  const colourAt = (t: number, facetShade: number): V3 => [
    mix(colours.root[0], colours.tip[0], t) * facetShade,
    mix(colours.root[1], colours.tip[1], t) * facetShade,
    mix(colours.root[2], colours.tip[2], t) * facetShade,
  ]
  for (let i = 0; i < sides; i++) {
    const q = (i + 1) % sides
    const shade = 0.82 + 0.3 * Math.abs(Math.sin(i * 1.9 + turn))
    const n = normalize(cross(sub(shoulder[i], base[i]), sub(base[q], base[i])))
    const outward = dot(n, sub(base[i], root)) < 0 ? scale(n, -1) : n
    const ids = [
      out.vertex(base[i], outward, { color: colourAt(0, shade), gloss: 1, stuff: STUFF.gem }, pull),
      out.vertex(base[q], outward, { color: colourAt(0, shade), gloss: 1, stuff: STUFF.gem }, pull),
      out.vertex(
        shoulder[q],
        outward,
        { color: colourAt(0.65, shade), gloss: 1, stuff: STUFF.gem },
        pull
      ),
      out.vertex(
        shoulder[i],
        outward,
        { color: colourAt(0.65, shade), gloss: 1, stuff: STUFF.gem },
        pull
      ),
    ]
    out.solid.push(ids[0], ids[2], ids[1], ids[0], ids[3], ids[2])
    let m = normalize(cross(sub(tip, shoulder[i]), sub(shoulder[q], shoulder[i])))
    if (dot(m, axis) < 0) m = scale(m, -1)
    const top = [
      out.vertex(
        shoulder[i],
        m,
        { color: colourAt(0.65, shade * 1.1), gloss: 1, stuff: STUFF.gem },
        pull
      ),
      out.vertex(
        shoulder[q],
        m,
        { color: colourAt(0.65, shade * 1.1), gloss: 1, stuff: STUFF.gem },
        pull
      ),
      out.vertex(tip, m, { color: colourAt(1, shade * 1.15), gloss: 1, stuff: STUFF.gem }, pull),
    ]
    out.solid.push(top[0], top[2], top[1])
  }
}
