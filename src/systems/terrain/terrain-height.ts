import { noise2D } from './noise-utils'

/** World size of the square terrain, in world units. */
export const MAP_SIZE = 300
/** Ground height inside the park; structures and creatures are built against this. */
export const PARK_FLOOR_Y = -0.1
/**
 * Inside this radius the ground is dead flat. The railway (58 at most) and every strip of land a
 * player can buy (always inside the railway loop) lie within it; the boundary fence, at 70, stands
 * on the planted banks beyond.
 */
export const PARK_FLAT_RADIUS = 59
/** Terrain reaches its natural height by this radius. */
export const PARK_BLEND_RADIUS = 108
/** Surface of lakes and ponds. */
export const WATER_LEVEL = -0.75

/** The lake that Lakeside Halt looks out on. Its near shore comes just inside the fence. */
export const HUB_LAKE = { x: 55, z: -66, r: 25 }
/** Half the width of the level way in through the main gate (+Z side). */
const GATEWAY_HALF_WIDTH = 13

/** The least height of the ground where an expedition arrives. */
const DRY_LANDING_Y = 0.35
/** How low a camp may stand, and how wide its level ground is, in metres. */
const DRY_CAMP_Y = -0.1
const CLEARING_RADIUS = 6
const CLEARING_EDGE = 17

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0))
  return t * t * (3 - 2 * t)
}

/** 0 inside the park, rising smoothly to 1 out in the wilds. */
export function wildness(x: number, z: number): number {
  return smoothstep(PARK_FLAT_RADIUS, PARK_BLEND_RADIUS, Math.hypot(x, z))
}

/** 1 on the road in through the main gate, 0 away from it. */
export function gateway(x: number, z: number): number {
  if (z < 0) return 0
  const side = 1 - smoothstep(GATEWAY_HALF_WIDTH, GATEWAY_HALF_WIDTH + 9, Math.abs(x))
  return side * (1 - smoothstep(78, 112, z))
}

/** How far inside the hub lake's shoreline a point is, in metres (negative outside it). */
function lakeDepth(x: number, z: number): number {
  const dx = x - HUB_LAKE.x
  const dz = z - HUB_LAKE.z
  const wobble = noise2D(x * 0.09 + 31, z * 0.09 + 7) * 3 + noise2D(x * 0.24, z * 0.24) * 1.1
  return HUB_LAKE.r + wobble - Math.hypot(dx, dz)
}

export interface LandShape {
  /** The hub keeps a flat park at the centre; expedition maps are wild all the way in. */
  flatPark?: boolean
  /** Multiplies every rise and hollow. */
  relief?: number
  /** Raises or sinks the land, in metres; water stands at a fixed level. */
  lift?: number
  /** Cuts the slopes into steps this many metres high, with flat ground between them. */
  steps?: number
  /** Lifts the finished steps, so the lowest stands clear of what fills the hollows. */
  raise?: number
  /** Relief and lift that change from place to place, on top of the two above. */
  vary?: (x: number, z: number) => { relief: number; lift: number }
  /** Spots kept level and dry, for camps to stand on. */
  clearings?: ReadonlyArray<{ x: number; z: number }>
}

/**
 * Builds a continuous, world-space height function. The park is flat, then low banks and a lake
 * frame it, the land rolls up into hills, ridges and (below the water line) ponds, and drops away
 * at the map edge so the world ends in water instead of a cliff.
 */
export function createHeightSampler(
  seed: number,
  { flatPark = true, relief = 1, lift = 0, steps = 0, raise = 0, vary, clearings }: LandShape = {}
): (x: number, z: number) => number {
  const ox = ((seed * 0.6180339) % 97) + 11.3
  const oz = ((seed * 0.7548776) % 89) + 5.7
  const half = MAP_SIZE / 2

  const rolling = (x: number, z: number) => {
    const r = Math.hypot(x, z)
    if (flatPark && r <= PARK_FLAT_RADIUS) return PARK_FLOOR_Y

    let h = noise2D(x * 0.011 + ox, z * 0.011 + oz) * 4.5
    h += noise2D(x * 0.028 + ox * 1.3, z * 0.028 + oz * 1.3) * 2.4
    h += noise2D(x * 0.07 + ox * 2.1, z * 0.07 + oz * 2.1) * 0.9
    h += noise2D(x * 0.16 + ox * 3.7, z * 0.16 + oz * 3.7) * 0.3

    const ridge = Math.abs(noise2D(x * 0.017 + oz, z * 0.017 + ox))
    h += ridge * ridge * 3

    const local = vary?.(x, z)
    h = h * relief * (local?.relief ?? 1) + lift + (local?.lift ?? 0)

    // Soften the extremes instead of clipping them into plateaus
    if (h > 5) h = 5 + (h - 5) * 0.5
    if (h < 0) h *= 0.65
    if (steps > 0) {
      const level = Math.floor(h / steps)
      const into = h / steps - level
      h = (level + into * 0.22 + 0.78 * smoothstep(0.62, 0.98, into)) * steps + raise
    }
    h = Math.max(-2.2, h)

    const edge = Math.max(Math.abs(x), Math.abs(z)) / half
    h -= smoothstep(0.78, 1, edge) * 5
    if (!flatPark) {
      // Travellers arrive in the middle, so there is always dry land to stand on there
      const landing = 1 - smoothstep(9, 26, r)
      return h + Math.max(0, DRY_LANDING_Y - h) * landing
    }

    const w = wildness(x, z)
    let ground = PARK_FLOOR_Y + (h - PARK_FLOOR_Y) * w
    // Low grassy banks just inside and outside the fence, so the park sits in a hollow
    const bank = smoothstep(59, 67, r) * (1 - smoothstep(70, 88, r))
    ground += bank * (0.75 + 0.75 * noise2D(x * 0.06 + 3, z * 0.06 + 9))
    ground += (PARK_FLOOR_Y - ground) * gateway(x, z)
    // The lake: a beach, then a steady slope to its bed
    const into = lakeDepth(x, z)
    const shore = PARK_FLOOR_Y - 0.6 - Math.min(2.2, Math.max(0, into) * 0.28)
    return ground + (shore - ground) * smoothstep(-5, 1, into) * smoothstep(59, 61.5, r)
  }
  if (!clearings) return rolling

  const levels = clearings.map((c) => ({ ...c, y: Math.max(DRY_CAMP_Y, rolling(c.x, c.z)) }))
  return (x, z) => {
    let h = rolling(x, z)
    for (const c of levels) {
      const flat = Math.hypot(x - c.x, z - c.z)
      if (flat > CLEARING_EDGE + 5) continue
      // An uneven edge, so it doesn't read as a stamped circle
      const d = flat + noise2D(x * 0.16 + c.x, z * 0.16 + c.z) * 4
      if (d < CLEARING_EDGE) h += (c.y - h) * (1 - smoothstep(CLEARING_RADIUS, CLEARING_EDGE, d))
    }
    return h
  }
}
