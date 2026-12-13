import { describe, expect, it } from 'vitest'
import { GAME_CONFIG } from '../../core/constants'
import { PenGrid } from '../park'
import { zoneOutline, zoneRect } from './zoneOutline'

const { CELL_SIZE_M } = GAME_CONFIG.PARK

const extent = (points: { x: number; z: number }[]) => ({
  minX: Math.min(...points.map((p) => p.x)),
  maxX: Math.max(...points.map((p) => p.x)),
  minZ: Math.min(...points.map((p) => p.z)),
  maxZ: Math.max(...points.map((p) => p.z)),
})

describe('build-zone outline', () => {
  it('traces the edge of the grid bounds in metres', () => {
    const grid = new PenGrid({ minX: 0, minZ: 0, maxX: 9, maxZ: 4 })
    const points = zoneOutline(grid.getBounds())
    expect(extent(points)).toEqual({
      minX: 0,
      maxX: 10 * CELL_SIZE_M,
      minZ: 0,
      maxZ: 5 * CELL_SIZE_M,
    })
    expect(extent(points)).toEqual(zoneRect(grid.getBounds()))
    // One point per cell along each side: 2 x (10 + 5).
    expect(points).toHaveLength(30)
    // Every point is on the edge, not inside.
    for (const p of points) {
      const onEdge = p.x === 0 || p.x === 10 * CELL_SIZE_M || p.z === 0 || p.z === 5 * CELL_SIZE_M
      expect(onEdge).toBe(true)
    }
  })

  it('follows the bounds after land is bought', () => {
    const grid = new PenGrid({ minX: 0, minZ: 0, maxX: 9, maxZ: 9 })
    grid.expandBounds({ maxX: 3, minZ: 2 })
    expect(extent(zoneOutline(grid.getBounds()))).toEqual({
      minX: 0,
      maxX: 13 * CELL_SIZE_M,
      minZ: -2 * CELL_SIZE_M,
      maxZ: 10 * CELL_SIZE_M,
    })
  })

  it('uses longer steps when asked, and ignores a bad step', () => {
    const b = { minX: 0, minZ: 0, maxX: 9, maxZ: 9 }
    expect(zoneOutline(b, 10 * CELL_SIZE_M)).toHaveLength(4)
    expect(zoneOutline(b, 0)).toEqual(zoneOutline(b))
  })
})
