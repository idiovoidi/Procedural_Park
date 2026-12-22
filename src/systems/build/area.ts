/**
 * Areas
 * Turning a drag across the build grid into the edges or cells it covers. Pure geometry: whether
 * anything can be built there is the BuildController's business.
 */

import { GAME_CONFIG } from '@core/constants'
import type { Cell, Edge, GridBounds } from '@systems/park'

const CELL = GAME_CONFIG.PARK.CELL_SIZE_M

export interface Point {
  x: number
  z: number
}

/** The grid corner nearest a world point, kept on or inside the build zone. */
export function nearestCorner(p: Point, bounds: GridBounds): Cell {
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
  return {
    x: clamp(Math.round(p.x / CELL), bounds.minX, bounds.maxX + 1),
    z: clamp(Math.round(p.z / CELL), bounds.minZ, bounds.maxZ + 1),
  }
}

/**
 * The fence line between two grid corners: the outline of the rectangle they span, or a straight
 * run when they share a row or column. Empty when they are the same corner.
 */
export function outlineEdges(a: Cell, b: Cell): Edge[] {
  const x0 = Math.min(a.x, b.x)
  const x1 = Math.max(a.x, b.x)
  const z0 = Math.min(a.z, b.z)
  const z1 = Math.max(a.z, b.z)
  const edges: Edge[] = []
  for (const z of z0 === z1 ? [z0] : [z0, z1]) {
    for (let x = x0; x < x1; x++) edges.push({ x, z, axis: 'h' })
  }
  for (const x of x0 === x1 ? [x0] : [x0, x1]) {
    for (let z = z0; z < z1; z++) edges.push({ x, z, axis: 'v' })
  }
  return edges
}

/** Every cell of the rectangle spanned by the cells under two world points, inside the zone. */
export function cellsBetween(a: Point, b: Point, bounds: GridBounds): Cell[] {
  const at = (v: number) => Math.floor(v / CELL)
  const x0 = Math.max(bounds.minX, Math.min(at(a.x), at(b.x)))
  const x1 = Math.min(bounds.maxX, Math.max(at(a.x), at(b.x)))
  const z0 = Math.max(bounds.minZ, Math.min(at(a.z), at(b.z)))
  const z1 = Math.min(bounds.maxZ, Math.max(at(a.z), at(b.z)))
  const cells: Cell[] = []
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) cells.push({ x, z })
  return cells
}

/** The world point at the middle of an edge. */
export function edgeCentre(e: Edge): Point {
  return e.axis === 'h'
    ? { x: (e.x + 0.5) * CELL, z: e.z * CELL }
    : { x: e.x * CELL, z: (e.z + 0.5) * CELL }
}

/** The world point at the middle of a cell. */
export function cellCentre(c: Cell): Point {
  return { x: (c.x + 0.5) * CELL, z: (c.z + 0.5) * CELL }
}

/** Is a point inside the box dragged between two others? */
export function inBox(p: Point, a: Point, b: Point): boolean {
  return (
    p.x >= Math.min(a.x, b.x) &&
    p.x <= Math.max(a.x, b.x) &&
    p.z >= Math.min(a.z, b.z) &&
    p.z <= Math.max(a.z, b.z)
  )
}

/** Width and depth, in cells, of the rectangle between two grid corners. */
export function spanOf(a: Cell, b: Cell): { w: number; d: number } {
  return { w: Math.abs(a.x - b.x), d: Math.abs(a.z - b.z) }
}
