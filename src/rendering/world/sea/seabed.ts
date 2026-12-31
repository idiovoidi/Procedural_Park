import { noise2D } from '@systems/terrain/noise-utils'
import { smoothstep } from '@systems/terrain/terrain-height'

/**
 * The shape of the sea floor: a sandbar to land on, a reef round it, and past the reef's edge a
 * kelp forest to the west, seagrass flats to the south, open blue to the north and a trench that
 * winds down the east side.
 */

export type SeaZone = 'reef' | 'kelp' | 'meadow' | 'blue' | 'trench'

const KELP = { x: -86, z: 8, r: 36 }
const MEADOW = { x: -4, z: 92, r: 38 }
/** The line the trench follows, and how wide its floor is. */
const TRENCH = [
  [58, -132],
  [72, -88],
  [98, -46],
  [82, 2],
  [96, 48],
  [76, 92],
  [92, 134],
] as const
const TRENCH_FLOOR = 9
const TRENCH_RIM = 25

/** The deepest the floor gets inside the trench, for placing things by depth. */
export const TRENCH_DEPTH_Y = -62

const mix = (a: number, b: number, t: number) => a + (b - a) * t

function fromTrench(x: number, z: number): number {
  let best = Number.POSITIVE_INFINITY
  for (let i = 0; i < TRENCH.length - 1; i++) {
    const [ax, az] = TRENCH[i]
    const [bx, bz] = TRENCH[i + 1]
    const dx = bx - ax
    const dz = bz - az
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t))
  }
  return best
}

/** How much of each part of the sea a spot belongs to, 0 to 1 each. Open blue is what is left. */
export function seaShares(x: number, z: number) {
  const r = Math.hypot(x, z)
  const ragged = noise2D(x * 0.045 + 7, z * 0.045 + 3)
  const angle = Math.atan2(z, x)
  const edge = 47 + noise2D(Math.cos(angle) * 2.2 + 5, Math.sin(angle) * 2.2 + 9) * 13
  const patch = (p: { x: number; z: number; r: number }) =>
    1 - smoothstep(p.r, p.r + 22, Math.hypot(x - p.x, z - p.z) + ragged * 11)
  const from = fromTrench(x, z) + ragged * 5
  return {
    reef: 1 - smoothstep(edge - 3, edge + 11, r),
    kelp: patch(KELP),
    meadow: patch(MEADOW),
    /** 1 on the trench floor, 0 at its rim. */
    trench: 1 - smoothstep(TRENCH_FLOOR, TRENCH_RIM, from),
  }
}

/** Which part of the sea a spot is in. */
export function seaZoneAt(x: number, z: number): SeaZone {
  const { reef, kelp, meadow, trench } = seaShares(x, z)
  if (reef > 0.5) return 'reef'
  if (trench > 0.45) return 'trench'
  if (kelp > 0.5) return 'kelp'
  return meadow > 0.5 ? 'meadow' : 'blue'
}

/** Height of the sea floor, in metres, for a map's seed. */
export function seabedHeight(seed: number): (x: number, z: number) => number {
  const ox = ((seed * 0.6180339) % 97) + 11.3
  const oz = ((seed * 0.7548776) % 89) + 5.7
  const n = (x: number, z: number, scale: number, k: number) =>
    noise2D(x * scale + ox * k, z * scale + oz * k)

  return (x, z) => {
    const r = Math.hypot(x, z)
    const share = seaShares(x, z)
    const small = n(x, z, 0.19, 2.9) * 0.35

    let h = -27 + n(x, z, 0.018, 1) * 5 + n(x, z, 0.05, 1.7) * 1.8
    h = mix(h, -16.5 + n(x, z, 0.04, 1.3) * 2.2, share.kelp)
    h = mix(h, -11.5 + n(x, z, 0.03, 2.1) * 1.4, share.meadow)

    // The reef slopes away from the sandbar, with ridges of old coral and sandy gullies between
    const ridge = 1 - Math.abs(n(x, z, 0.055, 2.3))
    const heads = Math.max(0, n(x, z, 0.12, 3.1) - 0.1) * 4.2
    const crown = smoothstep(14, 24, r)
    const top = -3.1 - 5.6 * smoothstep(11, 44, r) + (ridge ** 3 * 2.6 - 1 + heads) * crown
    h = mix(h, Math.min(-2.3, top), share.reef)

    // The trench: two steep walls with a ledge part way down
    const cut = share.trench
    if (cut > 0) {
      const wall = 0.42 * smoothstep(0, 0.34, cut) + 0.58 * smoothstep(0.5, 0.86, cut)
      h = mix(h, TRENCH_DEPTH_Y + n(x, z, 0.06, 1.9) * 2.4, wall)
    }
    h += small + n(x, z, 0.4, 4.3) * 0.1 * smoothstep(14, 24, r)

    // A low bank of sand to arrive on
    h = mix(h, 0.35 + 0.25 * (1 - r / 9), 1 - smoothstep(3.5, 14, r))

    // Past the shelf the floor falls away into the dark, so the sea has no visible end
    const rim = Math.max(Math.abs(x), Math.abs(z))
    return h - smoothstep(126, 150, rim) * 58
  }
}
