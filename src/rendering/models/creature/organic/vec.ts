/** Tiny vector maths on plain tuples, so the creature generator needs no Three.js objects. */

export type V3 = [number, number, number]

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const scale = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s]
export const addScaled = (a: V3, b: V3, s: number): V3 => [
  a[0] + b[0] * s,
  a[1] + b[1] * s,
  a[2] + b[2] * s,
]
export const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
export const length = (a: V3): number => Math.hypot(a[0], a[1], a[2])
export const distance = (a: V3, b: V3): number =>
  Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t
export const mix3 = (a: V3, b: V3, t: number): V3 => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
]
export const clamp = (v: number, low = 0, high = 1): number => Math.min(high, Math.max(low, v))
export const smoothstep = (low: number, high: number, v: number): number => {
  const t = clamp((v - low) / (high - low))
  return t * t * (3 - 2 * t)
}

export function normalize(a: V3): V3 {
  const l = length(a)
  return l > 1e-9 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 1, 0]
}

/** `hint` made perpendicular to the unit vector `axis`, or any perpendicular if they line up. */
export function perpendicular(axis: V3, hint: V3): V3 {
  const p = addScaled(hint, axis, -dot(hint, axis))
  if (length(p) > 1e-4) return normalize(p)
  return normalize(cross(axis, Math.abs(axis[0]) < 0.9 ? [1, 0, 0] : [0, 0, 1]))
}

/** Turn `v` by `angle` radians around the unit vector `axis`. */
export function rotate(v: V3, axis: V3, angle: number): V3 {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  const d = dot(axis, v) * (1 - c)
  const x = cross(axis, v)
  return [
    v[0] * c + x[0] * s + axis[0] * d,
    v[1] * c + x[1] * s + axis[1] * d,
    v[2] * c + x[2] * s + axis[2] * d,
  ]
}

/** Point on a Catmull-Rom curve through `points` at `t` in 0..1 (evenly spaced knots). */
export function curveAt(points: readonly V3[], t: number): V3 {
  const last = points.length - 1
  const at = clamp(t) * last
  const i = Math.min(last - 1, Math.floor(at))
  const f = at - i
  const p1 = points[i]
  const p2 = points[i + 1]
  const p0 = i > 0 ? points[i - 1] : addScaled(p1, sub(p2, p1), -1)
  const p3 = i + 2 <= last ? points[i + 2] : addScaled(p2, sub(p2, p1), 1)
  const out: V3 = [0, 0, 0]
  for (let a = 0; a < 3; a++) {
    out[a] =
      0.5 *
      (2 * p1[a] +
        (p2[a] - p0[a]) * f +
        (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * f * f +
        (3 * p1[a] - p0[a] - 3 * p2[a] + p3[a]) * f * f * f)
  }
  return out
}

/** Value of a list of evenly spaced knots at `t` in 0..1, eased between neighbours. */
export function rampAt(values: readonly number[], t: number): number {
  const last = values.length - 1
  if (last <= 0) return values[0] ?? 0
  const at = clamp(t) * last
  const i = Math.min(last - 1, Math.floor(at))
  const f = at - i
  return mix(values[i], values[i + 1], f * f * (3 - 2 * f))
}
