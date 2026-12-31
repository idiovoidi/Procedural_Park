/**
 * Where things are in the Kinlands: five regions and the places camps can stand. Kept apart from
 * what the regions ask of creatures, because the land is shaped from it too.
 */

import { noise2D } from '@systems/terrain/noise-utils'

export type RegionId = 'crossing' | 'frost' | 'plain' | 'fen' | 'wood'

export type Site = {
  id: number
  name: string
  region: RegionId
  x: number
  z: number
  /** How much of its region's hardship is felt here: the edges are milder than the heart. */
  depth: number
}

/** Places a camp can stand, in metres from the middle of the map (north is -z). */
export const SITES: readonly Site[] = (
  [
    ['Waymeet', 'crossing', 6, -14],
    ['Fiddler Rise', 'crossing', -28, 8],
    ['Goldgrass', 'crossing', 30, 12],
    ['Old Well', 'crossing', -4, 34],
    ['Lark Hollow', 'crossing', 24, -32],
    ['Snowgate', 'frost', -8, -62],
    ['Windshelf', 'frost', 34, -72],
    ['Blue Ledge', 'frost', -44, -82],
    ['High Cairn', 'frost', 10, -98],
    ['Icetooth', 'frost', 58, -102],
    ['Last Pine', 'frost', -28, -110],
    ['Dry Ford', 'plain', 64, -10],
    ['Lone Tree', 'plain', 88, 18],
    ['Red Mound', 'plain', 102, -22],
    ['Dustbowl', 'plain', 70, 42],
    ['Far Kopje', 'plain', 112, 44],
    ['Sunrest', 'plain', 98, -58],
    ['Reedgate', 'fen', 12, 64],
    ['Stilt Isle', 'fen', 42, 82],
    ['Black Pool', 'fen', -18, 88],
    ['Heron Bank', 'fen', 20, 106],
    ['Sunken Log', 'fen', -52, 102],
    ['Mirrormere', 'fen', 68, 104],
    ['Fernmouth', 'wood', -62, 20],
    ['Owl Stump', 'wood', -84, -10],
    ['Mossroot', 'wood', -78, 50],
    ['Green Door', 'wood', -60, -38],
    ['Elder Hall', 'wood', -108, 22],
    ['Nutfall', 'wood', -104, -44],
    ['Low Boughs', 'wood', -100, 70],
  ] as const
).map(([name, region, x, z], id) => ({
  id,
  name,
  region,
  x,
  z,
  depth: region === 'crossing' ? 1 : Math.min(1, Math.max(0.35, (Math.hypot(x, z) - 40) / 60)),
}))

/** How far explorers walk to look for a new home. */
const REACH = 56

/** The sites near enough to settle from each site, closest first. */
export const NEIGHBOURS: ReadonlyArray<readonly number[]> = SITES.map((from) =>
  SITES.filter((to) => to !== from && Math.hypot(to.x - from.x, to.z - from.z) < REACH)
    .sort((a, b) => Math.hypot(a.x - from.x, a.z - from.z) - Math.hypot(b.x - from.x, b.z - from.z))
    .map((to) => to.id)
)

const ORDER: readonly RegionId[] = ['crossing', 'frost', 'plain', 'fen', 'wood']
/** Metres over which one region fades into the next. */
const FADE = 7

/** How much of each region a spot belongs to, in the order of `ORDER`; adds up to 1. */
function sharesAt(x: number, z: number): number[] {
  // Borders wander instead of running straight between camps
  const wx = x + noise2D(x * 0.05 + 7, z * 0.05 + 3) * 9 + noise2D(x * 0.17, z * 0.17 + 9) * 2.5
  const wz = z + noise2D(x * 0.05 + 41, z * 0.05 + 19) * 9 + noise2D(x * 0.17 + 5, z * 0.17) * 2.5
  const nearest = [1e3, 1e3, 1e3, 1e3, 1e3]
  for (const site of SITES) {
    const k = ORDER.indexOf(site.region)
    nearest[k] = Math.min(nearest[k], Math.hypot(site.x - wx, site.z - wz))
  }
  const best = Math.min(...nearest)
  const weights = nearest.map((d) => Math.exp((best - d) / FADE))
  const total = weights.reduce((sum, w) => sum + w, 0)
  return weights.map((w) => w / total)
}

const CELL = 3
const SPAN = 321
const SIDE = SPAN / CELL
let grid: Float32Array | null = null

/** The same from a grid worked out once, blended between its points: the land asks very often. */
export function regionShares(x: number, z: number): Record<RegionId, number> {
  if (!grid) {
    grid = new Float32Array(SIDE * SIDE * ORDER.length)
    for (let i = 0; i < SIDE; i++) {
      for (let j = 0; j < SIDE; j++) {
        grid.set(sharesAt(i * CELL - SPAN / 2, j * CELL - SPAN / 2), (i * SIDE + j) * ORDER.length)
      }
    }
  }
  const cells = grid
  const fx = Math.min(SIDE - 1.001, Math.max(0, (x + SPAN / 2) / CELL))
  const fz = Math.min(SIDE - 1.001, Math.max(0, (z + SPAN / 2) / CELL))
  const i = Math.floor(fx)
  const j = Math.floor(fz)
  const tx = fx - i
  const tz = fz - j
  const at = (di: number, dj: number, k: number) =>
    cells[((i + di) * SIDE + j + dj) * ORDER.length + k]
  const share = (k: number) =>
    (at(0, 0, k) * (1 - tx) + at(1, 0, k) * tx) * (1 - tz) +
    (at(0, 1, k) * (1 - tx) + at(1, 1, k) * tx) * tz
  return {
    crossing: share(0),
    frost: share(1),
    plain: share(2),
    fen: share(3),
    wood: share(4),
  }
}

export function regionAt(x: number, z: number): RegionId {
  const shares = regionShares(x, z)
  return ORDER.reduce((best, id) => (shares[id] > shares[best] ? id : best))
}
