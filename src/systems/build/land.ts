/**
 * Land
 * Buying land grows the hub's build zone one strip at a time (GDD 5.1, decision Q3). Pure
 * rules only: which side of the zone a player is aiming past, what strip that would add, and
 * what it costs. The price rises with every strip already bought, worked out from the zone
 * itself, so a save needs nothing beyond the grid's bounds.
 */

import { GAME_CONFIG } from '@core/constants'
import type { Shape } from '@systems/layout/footprint'
import type { Cell, GridBounds } from '@systems/park'

const { COSTS, LAND } = GAME_CONFIG.ECONOMY.BUILD
const { CELL_SIZE_M, INITIAL_BOUNDS } = GAME_CONFIG.PARK

export type LandSide = 'minX' | 'maxX' | 'minZ' | 'maxZ'

export interface LandOffer {
  side: LandSide
  /** The cells the purchase adds (inclusive). */
  strip: GridBounds
  /** The build zone after the purchase. */
  bounds: GridBounds
  cost: number
}

/** How many strips have been bought, judged from how far the zone has grown. */
export function stripsBought(bounds: GridBounds, initial: GridBounds = INITIAL_BOUNDS): number {
  const grown =
    Math.max(0, initial.minX - bounds.minX) +
    Math.max(0, bounds.maxX - initial.maxX) +
    Math.max(0, initial.minZ - bounds.minZ) +
    Math.max(0, bounds.maxZ - initial.maxZ)
  return Math.floor(grown / LAND.STRIP_CELLS)
}

/** Coins for the next strip, after `bought` strips. */
export function landPrice(bought: number): number {
  const n = Number.isFinite(bought) && bought > 0 ? Math.floor(bought) : 0
  return Math.round(COSTS.land * LAND.PRICE_GROWTH ** n)
}

/**
 * The side of the zone a cell lies beyond, if it is outside the zone but within reach of it.
 * Past a corner, the side it overshoots most wins.
 */
export function sideToward(bounds: GridBounds, cell: Cell): LandSide | null {
  const dx =
    cell.x < bounds.minX ? bounds.minX - cell.x : cell.x > bounds.maxX ? cell.x - bounds.maxX : 0
  const dz =
    cell.z < bounds.minZ ? bounds.minZ - cell.z : cell.z > bounds.maxZ ? cell.z - bounds.maxZ : 0
  if (dx === 0 && dz === 0) return null
  if (Math.max(dx, dz) > LAND.AIM_REACH_CELLS) return null
  if (dx >= dz) return cell.x < bounds.minX ? 'minX' : 'maxX'
  return cell.z < bounds.minZ ? 'minZ' : 'maxZ'
}

/** The strip a purchase on `side` would add, or null when the zone may not grow that way. */
export function landOffer(bounds: GridBounds, side: LandSide): LandOffer | null {
  const s = LAND.STRIP_CELLS
  const next = { ...bounds }
  let strip: GridBounds
  switch (side) {
    case 'minX':
      next.minX -= s
      strip = { ...bounds, minX: next.minX, maxX: bounds.minX - 1 }
      break
    case 'maxX':
      next.maxX += s
      strip = { ...bounds, minX: bounds.maxX + 1, maxX: next.maxX }
      break
    case 'minZ':
      next.minZ -= s
      strip = { ...bounds, minZ: next.minZ, maxZ: bounds.minZ - 1 }
      break
    case 'maxZ':
      next.maxZ += s
      strip = { ...bounds, minZ: bounds.maxZ + 1, maxZ: next.maxZ }
      break
    default:
      return null
  }
  const limit = LAND.MAX_EXTENT_CELLS
  if (Math.max(-next.minX, next.maxX + 1, -next.minZ, next.maxZ + 1) > limit) return null
  return { side, strip, bounds: next, cost: landPrice(stripsBought(bounds)) }
}

/** World footprint of a range of cells, inset a little so it only counts real overlaps. */
export function stripShape(strip: GridBounds): Shape {
  const INSET = 0.1
  const minX = strip.minX * CELL_SIZE_M
  const maxX = (strip.maxX + 1) * CELL_SIZE_M
  const minZ = strip.minZ * CELL_SIZE_M
  const maxZ = (strip.maxZ + 1) * CELL_SIZE_M
  return {
    type: 'rect',
    x: (minX + maxX) / 2,
    z: (minZ + maxZ) / 2,
    w: maxX - minX - INSET,
    d: maxZ - minZ - INSET,
    rot: 0,
  }
}
