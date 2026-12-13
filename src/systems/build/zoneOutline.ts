/**
 * Build-zone outline
 * The edge of the build zone as a closed loop of ground points, so build mode can draw where
 * building is allowed (and so where "Buy land" adds a strip). Points sit every `step` metres so
 * a line drawn through them can follow the terrain. Pure: the drawing is in BuildModeManager.
 */

import { GAME_CONFIG } from '@core/constants'
import { buildZoneFootprint } from '@systems/layout/park-sites'
import type { GridBounds } from '@systems/park'

const { CELL_SIZE_M } = GAME_CONFIG.PARK

export interface ZonePoint {
  x: number
  z: number
}

/** The zone's corners in world metres, matching the build-zone footprint on the map. */
export function zoneRect(bounds: GridBounds): {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
} {
  const shape = buildZoneFootprint(bounds).shape
  if (shape.type !== 'rect') throw new Error('build zone is always a rectangle')
  return {
    minX: shape.x - shape.w / 2,
    maxX: shape.x + shape.w / 2,
    minZ: shape.z - shape.d / 2,
    maxZ: shape.z + shape.d / 2,
  }
}

/** Points along one side, from `a` to just before `b` (the next side starts at `b`). */
function side(a: ZonePoint, b: ZonePoint, step: number): ZonePoint[] {
  const length = Math.hypot(b.x - a.x, b.z - a.z)
  const n = Math.max(1, Math.ceil(length / step))
  return Array.from({ length: n }, (_, i) => ({
    x: a.x + ((b.x - a.x) * i) / n,
    z: a.z + ((b.z - a.z) * i) / n,
  }))
}

/** The zone's edge as a closed loop (the last point joins back to the first), corner first. */
export function zoneOutline(bounds: GridBounds, step: number = CELL_SIZE_M): ZonePoint[] {
  const r = zoneRect(bounds)
  const s = step > 0 ? step : CELL_SIZE_M
  const corners: ZonePoint[] = [
    { x: r.minX, z: r.minZ },
    { x: r.maxX, z: r.minZ },
    { x: r.maxX, z: r.maxZ },
    { x: r.minX, z: r.maxZ },
  ]
  return corners.flatMap((c, i) => side(c, corners[(i + 1) % 4], s))
}
