/**
 * Where shots go: a straight line for the guns and the thrust of a spear, a falling one for arrows
 * and a thrown spear. Each stretch is checked along its whole length, so nothing fast slips
 * through anything thin.
 */

import type { Body, Point3 } from '@systems/encounter'

export type Hit<T> =
  | { on: 'body'; target: T; at: Point3; share: number }
  | { on: 'ground'; at: Point3; share: number }

type Bodies<T> = Iterable<readonly [T, Body]>
type Ground = (x: number, z: number) => number

const between = (a: Point3, b: Point3, t: number): Point3 => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
  z: a.z + (b.z - a.z) * t,
})

/** The share of the way from `a` to `b` at which it meets the upright drum of `body`, or null. */
export function meets(a: Point3, b: Point3, body: Body, assist = 0): number | null {
  const r = body.radius + assist
  const [dx, dy, dz] = [b.x - a.x, b.y - a.y, b.z - a.z]
  const [ox, oz] = [a.x - body.x, a.z - body.z]
  let from = 0
  let to = 1
  const flat = dx * dx + dz * dz
  const off = ox * ox + oz * oz - r * r
  if (flat < 1e-12) {
    if (off > 0) return null
  } else {
    const half = ox * dx + oz * dz
    const root = half * half - flat * off
    if (root < 0) return null
    from = Math.max(from, (-half - Math.sqrt(root)) / flat)
    to = Math.min(to, (-half + Math.sqrt(root)) / flat)
  }
  const [low, high] = [body.low - assist, body.high + assist]
  if (Math.abs(dy) < 1e-9) {
    if (a.y < low || a.y > high) return null
  } else {
    const [t0, t1] = [(low - a.y) / dy, (high - a.y) / dy]
    from = Math.max(from, Math.min(t0, t1))
    to = Math.min(to, Math.max(t0, t1))
  }
  return from <= to ? from : null
}

const GROUND_STEP_M = 0.6

function meetsGround(a: Point3, b: Point3, groundAt: Ground): number | null {
  const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / GROUND_STEP_M))
  for (let i = 1; i <= steps; i++) {
    const p = between(a, b, i / steps)
    if (p.y > groundAt(p.x, p.z)) continue
    // Close in on the spot
    let [over, under] = [(i - 1) / steps, i / steps]
    for (let k = 0; k < 6; k++) {
      const mid = (over + under) / 2
      const m = between(a, b, mid)
      if (m.y > groundAt(m.x, m.z)) over = mid
      else under = mid
    }
    return under
  }
  return null
}

/** The first thing on the way from `a` to `b`. */
export function firstHit<T>(
  a: Point3,
  b: Point3,
  bodies: Bodies<T>,
  groundAt: Ground,
  assist = 0
): Hit<T> | null {
  let best: { target: T; share: number } | null = null
  for (const [target, body] of bodies) {
    const share = meets(a, b, body, assist)
    if (share !== null && (!best || share < best.share)) best = { target, share }
  }
  const ground = meetsGround(a, b, groundAt)
  if (ground !== null && (!best || ground < best.share))
    return { on: 'ground', at: between(a, b, ground), share: ground }
  return (
    best && { on: 'body', target: best.target, at: between(a, b, best.share), share: best.share }
  )
}

export interface Missile {
  at: Point3
  velocity: Point3
  gravity: number
  assist: number
  seconds: number
}

/** Fly on for `dt`. It stops where it hits something. */
export function flyOn<T>(m: Missile, dt: number, bodies: Bodies<T>, groundAt: Ground) {
  const { at, velocity, gravity } = m
  const to = {
    x: at.x + velocity.x * dt,
    y: at.y + velocity.y * dt - 0.5 * gravity * dt * dt,
    z: at.z + velocity.z * dt,
  }
  const hit = firstHit(at, to, bodies, groundAt, m.assist)
  Object.assign(at, hit ? hit.at : to)
  velocity.y -= gravity * dt
  m.seconds += dt
  return hit
}

/** `count` directions round `look`, spread evenly over a cone, turned by `roll` (0..1). */
export function fan(look: Point3, count: number, spread: number, roll: number): Point3[] {
  // Two directions square to the look
  const flat = Math.hypot(look.x, look.z) || 1e-6
  const side = { x: -look.z / flat, y: 0, z: look.x / flat }
  const up = {
    x: side.y * look.z - side.z * look.y,
    y: side.z * look.x - side.x * look.z,
    z: side.x * look.y - side.y * look.x,
  }
  return Array.from({ length: count }, (_, i) => {
    const out = spread * Math.sqrt((i + 0.5) / count)
    const turn = i * 2.39996 + roll * Math.PI * 2
    const [s, u] = [Math.cos(turn) * out, Math.sin(turn) * out]
    const x = look.x + side.x * s + up.x * u
    const y = look.y + side.y * s + up.y * u
    const z = look.z + side.z * s + up.z * u
    const n = Math.hypot(x, y, z)
    return { x: x / n, y: y / n, z: z / n }
  })
}
