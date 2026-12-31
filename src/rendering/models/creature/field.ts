/**
 * The skin of a creature, grown from its skeleton.
 *
 * Every bone carries flesh: tapered, flattened capsules with their own width and height at each
 * end. Their distance fields melt together with a smooth union, so shoulder runs into neck and
 * thigh into belly with no seam, and the zero surface is meshed once, when the creature is built
 * (surface nets, one vertex per grid cell the surface passes through).
 *
 * Two things keep it quick. Each piece of flesh is only evaluated near itself, not over the whole
 * grid, and only on the creature's right side: the left is its mirror image. And the grid is not
 * even: its lines sit closer together around the head and the feet, where the detail is.
 *
 * Pure maths, no Three.js.
 */

import { cross, length, mix, perpendicular, sub, type V3 } from './vec'

/** What a piece of flesh is, for colouring the skin over it. */
export type FleshTag =
  | 'trunk'
  | 'neck'
  | 'head'
  | 'muzzle'
  | 'jaw'
  | 'nose'
  | 'limb'
  | 'foot'
  | 'tail'
  | 'bell'

export type FleshShape = {
  a: V3
  /** Leave out for a plain ellipsoid at `a`. */
  b?: V3
  /** Half width (sideways) and half height at `a`. */
  ra: readonly [number, number]
  /** The same at `b`; the same as `ra` if left out. */
  rb?: readonly [number, number]
  /** How far the rounded ends reach past `a` and `b`; defaults to the smaller radius there. */
  caps?: readonly [number, number]
  /** Which way is "height". Made perpendicular to the axis. */
  up?: V3
  /** The way an ellipsoid (no `b`) points. */
  axis?: V3
  /** Width of the fillet where it meets the flesh before it. */
  k: number
  /** Cut this shape out of the body instead of adding it. */
  carve?: boolean
  /** The bone that moves it, and the one that moves its mirror image. */
  bone: number
  twin?: number
  tag: FleshTag
  /** Distance along the body at `a` and `b`, for patterns that follow the body. */
  flow?: readonly [number, number]
}

/** A flesh shape with its frame worked out. */
export class Flesh {
  readonly ax: number
  readonly ay: number
  readonly az: number
  readonly fx: number
  readonly fy: number
  readonly fz: number
  readonly ux: number
  readonly uy: number
  readonly uz: number
  readonly sx: number
  readonly sy: number
  readonly sz: number
  readonly len: number
  readonly wa: number
  readonly ha: number
  readonly wb: number
  readonly hb: number
  readonly ca: number
  readonly cb: number
  readonly k: number
  readonly carve: boolean
  readonly bone: number
  readonly twin: number
  readonly tag: FleshTag
  readonly flow0: number
  readonly flow1: number
  readonly min: V3
  readonly max: V3
  /** Typical radius, for how far its pull on the skin reaches. */
  readonly girth: number
  /** How close to this flesh, beyond the closest, still feels its bone. */
  readonly reach: number

  constructor(shape: FleshShape) {
    const { a } = shape
    const b = shape.b ?? a
    const along = sub(b, a)
    this.len = length(along)
    const axis: V3 =
      this.len > 1e-6
        ? [along[0] / this.len, along[1] / this.len, along[2] / this.len]
        : (shape.axis ?? [0, 0, 1])
    const up = perpendicular(axis, shape.up ?? [0, 1, 0])
    const side = cross(up, axis)
    ;[this.ax, this.ay, this.az] = a
    ;[this.fx, this.fy, this.fz] = axis
    ;[this.ux, this.uy, this.uz] = up
    ;[this.sx, this.sy, this.sz] = side
    const rb = shape.rb ?? shape.ra
    this.wa = shape.ra[0]
    this.ha = shape.ra[1]
    this.wb = rb[0]
    this.hb = rb[1]
    this.ca = shape.caps?.[0] ?? Math.min(this.wa, this.ha)
    this.cb = shape.caps?.[1] ?? Math.min(this.wb, this.hb)
    this.k = shape.k
    this.carve = shape.carve ?? false
    this.bone = shape.bone
    this.twin = shape.twin ?? shape.bone
    this.tag = shape.tag
    this.flow0 = shape.flow?.[0] ?? 0
    this.flow1 = shape.flow?.[1] ?? this.flow0
    this.girth = (this.wa + this.ha + this.wb + this.hb) / 4
    this.reach = 0.035 + 0.55 * this.girth
    this.min = [0, 0, 0]
    this.max = [0, 0, 0]
    for (let i = 0; i < 3; i++) {
      // Extent of an ellipsoid along a world axis
      const ea = Math.hypot(side[i] * this.wa, up[i] * this.ha, axis[i] * this.ca)
      const eb = Math.hypot(side[i] * this.wb, up[i] * this.hb, axis[i] * this.cb)
      this.min[i] = Math.min(a[i] - ea, b[i] - eb)
      this.max[i] = Math.max(a[i] + ea, b[i] + eb)
    }
  }

  /** Signed distance (close to exact near the surface). */
  distance(x: number, y: number, z: number): number {
    const px = x - this.ax
    const py = y - this.ay
    const pz = z - this.az
    const along = px * this.fx + py * this.fy + pz * this.fz
    const s = px * this.sx + py * this.sy + pz * this.sz
    const u = px * this.ux + py * this.uy + pz * this.uz
    let t = 0
    let over = 0
    let cap = this.ca
    if (along < 0) over = along
    else if (along > this.len) {
      t = 1
      over = along - this.len
      cap = this.cb
    } else if (this.len > 0) t = along / this.len
    const w = this.wa + (this.wb - this.wa) * t
    const h = this.ha + (this.hb - this.ha) * t
    const qs = s / w
    const qu = u / h
    const qo = over / cap
    const k0 = Math.sqrt(qs * qs + qu * qu + qo * qo)
    if (k0 < 1e-5) return -Math.min(w, h)
    const gs = qs / w
    const gu = qu / h
    const go = qo / cap
    return (k0 * (k0 - 1)) / Math.sqrt(gs * gs + gu * gu + go * go)
  }

  /** Whether a point is near enough to matter to the skin there. */
  near(x: number, y: number, z: number): boolean {
    const m = this.reach + 0.05
    const { min, max } = this
    return (
      x > min[0] - m &&
      x < max[0] + m &&
      y > min[1] - m &&
      y < max[1] + m &&
      z > min[2] - m &&
      z < max[2] + m
    )
  }

  /** Where along its axis (0..1) a point is. */
  along(x: number, y: number, z: number): number {
    if (this.len <= 0) return 0.5
    const t =
      ((x - this.ax) * this.fx + (y - this.ay) * this.fy + (z - this.az) * this.fz) / this.len
    return t < 0 ? 0 : t > 1 ? 1 : t
  }
}

/** A place that wants closer grid lines. */
export type Focus = { min: V3; max: V3; step: number }

export type FieldGrid = {
  xs: Float64Array
  ys: Float64Array
  zs: Float64Array
  values: Float32Array
}

const FAR = 1e3

/** Grid lines from `low` to `high`, `step` apart, closer where a focus asks for it. */
export function gridLines(
  low: number,
  high: number,
  step: number,
  focus: ReadonlyArray<{ low: number; high: number; step: number }>
): number[] {
  const lines = [low]
  let at = low
  while (at < high) {
    let s = step
    for (const f of focus) {
      // Ease back to the coarse step over a distance, so cells never jump in size
      const away = Math.max(0, f.low - at, at - f.high)
      s = Math.min(s, f.step + away * 0.35)
    }
    at += s
    lines.push(at)
  }
  return lines
}

/** Sample the flesh on a grid with lines `step` apart, denser around each focus. */
export function growField(
  flesh: readonly Flesh[],
  step: number,
  focus: readonly Focus[],
  /** Room left round the flesh, for bodies whose parts swell well past it where they melt. */
  pad = 2 * step
): FieldGrid {
  const min: V3 = [0, Infinity, Infinity]
  const max: V3 = [0, -Infinity, -Infinity]
  for (const f of flesh) {
    if (f.carve) continue
    for (let a = 0; a < 3; a++) {
      min[a] = Math.min(min[a], f.min[a])
      max[a] = Math.max(max[a], f.max[a])
    }
  }
  const axisFocus = (a: number) =>
    focus.map((f) => ({ low: f.min[a], high: f.max[a], step: f.step }))
  // The right half (x >= 0) is sampled; the left mirrors it
  const half = gridLines(0, max[0] + pad, step, axisFocus(0))
  const xs = Float64Array.from([
    ...half
      .slice(1)
      .reverse()
      .map((x) => -x),
    ...half,
  ])
  const ys = Float64Array.from(gridLines(min[1] - pad, max[1] + pad, step, axisFocus(1)))
  const zs = Float64Array.from(gridLines(min[2] - pad, max[2] + pad, step, axisFocus(2)))
  const nx = xs.length
  const ny = ys.length
  const nz = zs.length
  const middle = half.length - 1
  const values = new Float32Array(nx * ny * nz).fill(FAR)

  for (const carving of [false, true]) {
    for (const f of flesh) {
      if (f.carve !== carving) continue
      const reach = f.k + 2.2 * step
      const i0 = Math.max(middle, firstAtLeast(xs, f.min[0] - reach))
      const i1 = lastAtMost(xs, f.max[0] + reach)
      const j0 = firstAtLeast(ys, f.min[1] - reach)
      const j1 = lastAtMost(ys, f.max[1] + reach)
      const k0 = firstAtLeast(zs, f.min[2] - reach)
      const k1 = lastAtMost(zs, f.max[2] + reach)
      const blend = f.k
      // Beyond this many radii out, the flesh is too far away to change the skin
      const thin = Math.min(f.wa, f.ha, f.wb, f.hb, f.ca, f.cb)
      const limit = (1 + (blend + 3 * step) / thin) ** 2
      for (let k = k0; k <= k1; k++) {
        const pz = zs[k] - f.az
        for (let j = j0; j <= j1; j++) {
          const py = ys[j] - f.ay
          // The same sum as Flesh.distance, with what a whole row shares worked out once
          const alongRow = py * f.fy + pz * f.fz - f.ax * f.fx
          const sideRow = py * f.sy + pz * f.sz - f.ax * f.sx
          const upRow = py * f.uy + pz * f.uz - f.ax * f.ux
          let at = i0 + nx * (j + ny * k)
          for (let i = i0; i <= i1; i++, at++) {
            const x = xs[i]
            const along = alongRow + x * f.fx
            let t = 0
            let over = 0
            let cap = f.ca
            if (along < 0) over = along
            else if (along > f.len) {
              t = 1
              over = along - f.len
              cap = f.cb
            } else if (f.len > 0) t = along / f.len
            const w = f.wa + (f.wb - f.wa) * t
            const h = f.ha + (f.hb - f.ha) * t
            const qs = (sideRow + x * f.sx) / w
            const qu = (upRow + x * f.ux) / h
            const qo = over / cap
            const square = qs * qs + qu * qu + qo * qo
            if (square > limit) continue
            const k0 = Math.sqrt(square)
            const gs = qs / w
            const gu = qu / h
            const go = qo / cap
            const d =
              k0 < 1e-5 ? -Math.min(w, h) : (k0 * (k0 - 1)) / Math.sqrt(gs * gs + gu * gu + go * go)
            const v = values[at]
            if (carving) {
              // Smooth intersection with the outside of the carved shape
              const c = -d
              const gap = Math.max(blend - Math.abs(v - c), 0) / blend
              values[at] = Math.max(v, c) + gap * gap * blend * 0.25
            } else {
              const gap = Math.max(blend - Math.abs(v - d), 0) / blend
              values[at] = Math.min(v, d) - gap * gap * blend * 0.25
            }
          }
        }
      }
    }
  }

  // Mirror onto the left half
  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      const row = nx * (j + ny * k)
      for (let i = 0; i < middle; i++) values[row + i] = values[row + nx - 1 - i]
    }
  }
  return { xs, ys, zs, values }
}

function firstAtLeast(lines: Float64Array, v: number): number {
  let low = 0
  let high = lines.length - 1
  while (low < high) {
    const mid = (low + high) >> 1
    if (lines[mid] < v) low = mid + 1
    else high = mid
  }
  return low
}

function lastAtMost(lines: Float64Array, v: number): number {
  let low = 0
  let high = lines.length - 1
  while (low < high) {
    const mid = (low + high + 1) >> 1
    if (lines[mid] > v) high = mid - 1
    else low = mid
  }
  return low
}

// The cell the last read fell in: the next one is nearly always close by
let hintX = 0
let hintY = 0
let hintZ = 0

/** The cell of `lines` that holds `v`, walking from `hint`. */
function cellOf(lines: Float64Array, v: number, hint: number): number {
  let i = hint < lines.length - 1 ? hint : lines.length - 2
  while (i > 0 && lines[i] > v) i--
  while (i < lines.length - 2 && lines[i + 1] < v) i++
  return i
}

/** The field between grid points. */
export function readField(grid: FieldGrid, x: number, y: number, z: number): number {
  const { xs, ys, zs, values } = grid
  const nx = xs.length
  const i = cellOf(xs, x, hintX)
  const j = cellOf(ys, y, hintY)
  const k = cellOf(zs, z, hintZ)
  hintX = i
  hintY = j
  hintZ = k
  const u = Math.min(1, Math.max(0, (x - xs[i]) / (xs[i + 1] - xs[i])))
  const v = Math.min(1, Math.max(0, (y - ys[j]) / (ys[j + 1] - ys[j])))
  const w = Math.min(1, Math.max(0, (z - zs[k]) / (zs[k + 1] - zs[k])))
  const at = i + nx * (j + ys.length * k)
  const on = at + nx * ys.length
  const a = values[at] + (values[at + 1] - values[at]) * u
  const b = values[at + nx] + (values[at + nx + 1] - values[at + nx]) * u
  const c = values[on] + (values[on + 1] - values[on]) * u
  const d = values[on + nx] + (values[on + nx + 1] - values[on + nx]) * u
  const near = a + (b - a) * v
  return near + (c + (d - c) * v - near) * w
}

export type FieldMesh = { positions: number[]; normals: number[]; indices: number[] }

// The 12 edges of a cell, as pairs of corner numbers (corner bit 0 = x, 1 = y, 2 = z)
const EDGE_A = [0, 2, 4, 6, 0, 1, 4, 5, 0, 1, 2, 3]
const EDGE_B = [1, 3, 5, 7, 2, 3, 6, 7, 4, 5, 6, 7]

/** Mesh the zero surface of a sampled field with surface nets. */
export function meshField(grid: FieldGrid): FieldMesh {
  const { xs, ys, zs, values } = grid
  const nx = xs.length
  const ny = ys.length
  const nz = zs.length
  const plane = nx * ny
  const vertexOf = new Int32Array(nx * ny * nz).fill(-1)
  const positions: number[] = []
  const offset = [0, 1, nx, nx + 1, plane, plane + 1, plane + nx, plane + nx + 1]
  const corner = new Float64Array(8)

  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      const row = nx * (j + ny * k)
      for (let i = 0; i < nx - 1; i++) {
        const base = row + i
        // Most cells are far from the skin: skip them on one read
        const first = values[base]
        if (first > 500) continue
        let inside = 0
        for (let c = 0; c < 8; c++) {
          const v = values[base + offset[c]]
          corner[c] = v
          if (v < 0) inside++
        }
        if (inside === 0 || inside === 8) continue
        let sx = 0
        let sy = 0
        let sz = 0
        let n = 0
        for (let e = 0; e < 12; e++) {
          const a = EDGE_A[e]
          const b = EDGE_B[e]
          const va = corner[a]
          const vb = corner[b]
          if (va < 0 === vb < 0) continue
          const t = va / (va - vb)
          sx += (a & 1) + ((b & 1) - (a & 1)) * t
          sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t
          sz += ((a >> 2) & 1) + (((b >> 2) & 1) - ((a >> 2) & 1)) * t
          n++
        }
        vertexOf[base] = positions.length / 3
        positions.push(
          mix(xs[i], xs[i + 1], sx / n),
          mix(ys[j], ys[j + 1], sy / n),
          mix(zs[k], zs[k + 1], sz / n)
        )
      }
    }
  }

  const indices: number[] = []
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return
    // Split along the shorter diagonal, which keeps thin parts round
    const ac = gap(positions, a, c)
    const bd = gap(positions, b, d)
    if (flip) {
      if (ac <= bd) indices.push(a, c, b, a, d, c)
      else indices.push(a, d, b, b, d, c)
    } else if (ac <= bd) indices.push(a, b, c, a, c, d)
    else indices.push(a, b, d, b, c, d)
  }
  for (let k = 1; k < nz - 1; k++) {
    for (let j = 1; j < ny - 1; j++) {
      const row = nx * (j + ny * k)
      for (let i = 1; i < nx - 1; i++) {
        const at = row + i
        const v = values[at]
        if (v > 500) continue
        const inside = v < 0
        if (inside !== values[at + 1] < 0) {
          quad(
            vertexOf[at - nx - plane],
            vertexOf[at - plane],
            vertexOf[at],
            vertexOf[at - nx],
            !inside
          )
        }
        if (inside !== values[at + nx] < 0) {
          quad(
            vertexOf[at - plane - 1],
            vertexOf[at - 1],
            vertexOf[at],
            vertexOf[at - plane],
            !inside
          )
        }
        if (inside !== values[at + plane] < 0) {
          quad(vertexOf[at - 1 - nx], vertexOf[at - nx], vertexOf[at], vertexOf[at - 1], !inside)
        }
      }
    }
  }

  return { positions, normals: fieldNormals(grid, positions), indices }
}

function gap(p: number[], a: number, b: number): number {
  return (
    (p[a * 3] - p[b * 3]) ** 2 +
    (p[a * 3 + 1] - p[b * 3 + 1]) ** 2 +
    (p[a * 3 + 2] - p[b * 3 + 2]) ** 2
  )
}

/** Outward normals from the field's slope, smoother than averaging the triangles. */
function fieldNormals(grid: FieldGrid, positions: number[]): number[] {
  const { xs, ys, zs } = grid
  const normals: number[] = []
  for (let v = 0; v < positions.length; v += 3) {
    const x = positions[v]
    const y = positions[v + 1]
    const z = positions[v + 2]
    const ex = 0.75 * cellAt(xs, x, hintX)
    const ey = 0.75 * cellAt(ys, y, hintY)
    const ez = 0.75 * cellAt(zs, z, hintZ)
    const gx = (readField(grid, x + ex, y, z) - readField(grid, x - ex, y, z)) / ex
    const gy = (readField(grid, x, y + ey, z) - readField(grid, x, y - ey, z)) / ey
    const gz = (readField(grid, x, y, z + ez) - readField(grid, x, y, z - ez)) / ez
    const l = Math.hypot(gx, gy, gz) || 1
    normals.push(gx / l, gy / l, gz / l)
  }
  return normals
}

function cellAt(lines: Float64Array, v: number, hint: number): number {
  const i = cellOf(lines, v, hint)
  return lines[i + 1] - lines[i]
}
