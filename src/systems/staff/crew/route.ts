/**
 * Finding a way through the park on foot
 * The cheapest walk between two points over the build grid: round troughs and dens where there
 * is room, through gates where there are any, and over a fence only when no gate is near. Pure
 * geometry.
 */

import { GAME_CONFIG } from '@core/constants'
import { type Cell, cellToWorld, edgeBetween, type PenGrid, worldToCell } from '@systems/park'

const CELL = GAME_CONFIG.PARK.CELL_SIZE_M
const W = GAME_CONFIG.ECONOMY.STAFF.WALK

export interface Point {
  x: number
  z: number
}

export interface Waypoint extends Point {
  /**
   * Getting here from the point before means climbing over a fence. A tall one is not climbed:
   * keepers have the key to its panels.
   */
  climb?: boolean
}

const SIDES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const

/**
 * The way from one point to another, ending exactly at `to`. Points outside the grid are reached
 * from the strip of ground around it.
 */
export function findRoute(grid: PenGrid, from: Point, to: Point): Waypoint[] {
  const b = grid.getBounds()
  // One cell of open ground all round, so there is a way past pens that reach the edge
  const [x0, z0, x1, z1] = [b.minX - 1, b.minZ - 1, b.maxX + 1, b.maxZ + 1]
  const clamp = (p: Point): Cell => {
    const c = worldToCell(p.x, p.z)
    return { x: Math.min(x1, Math.max(x0, c.x)), z: Math.min(z1, Math.max(z0, c.z)) }
  }
  const start = clamp(from)
  const goal = clamp(to)
  const wide = x1 - x0 + 1
  const key = (c: Cell) => (c.z - z0) * wide + (c.x - x0)

  const costTo = new Map<number, number>([[key(start), 0]])
  const cameFrom = new Map<number, Cell>()
  const done = new Set<number>()
  const heap = new Heap<Cell>()
  heap.push(0, start)
  for (let cell = heap.pop(); cell; cell = heap.pop()) {
    const here = key(cell)
    if (done.has(here)) continue
    done.add(here)
    if (here === key(goal)) break
    for (const [dx, dz] of SIDES) {
      const next = { x: cell.x + dx, z: cell.z + dz }
      if (next.x < x0 || next.x > x1 || next.z < z0 || next.z > z1 || done.has(key(next))) continue
      const edge = edgeBetween(cell, next)
      const fence = edge && grid.getFence(edge)
      const last = key(next) === key(goal)
      const cost =
        (costTo.get(here) ?? 0) +
        1 +
        (fence && !fence.gate ? W.CLIMB_COST : 0) +
        (!last && grid.getProps(next).length > 0 ? W.PROP_COST : 0) +
        (grid.getWater(next) !== 'none' ? W.WATER_COST : 0)
      if (cost >= (costTo.get(key(next)) ?? Number.POSITIVE_INFINITY)) continue
      costTo.set(key(next), cost)
      cameFrom.set(key(next), cell)
      heap.push(cost, next)
    }
  }

  const cells: Cell[] = [goal]
  for (let c = cameFrom.get(key(goal)); c; c = cameFrom.get(key(c))) cells.unshift(c)
  return waypoints(grid, cells, to)
}

/** Cell centres, less the ones in the middle of a straight, plus the points either side of a fence. */
function waypoints(grid: PenGrid, cells: Cell[], to: Point): Waypoint[] {
  const out: Waypoint[] = []
  for (let i = 1; i < cells.length; i++) {
    const a = cellToWorld(cells[i - 1])
    const c = cellToWorld(cells[i])
    const edge = edgeBetween(cells[i - 1], cells[i])
    const fence = edge && grid.getFence(edge)
    if (fence) {
      const [ux, uz] = [(c.x - a.x) / CELL, (c.z - a.z) / CELL]
      const mid = { x: (a.x + c.x) / 2, z: (a.z + c.z) / 2 }
      const r = W.FENCE_CLEAR_M
      out.push({ x: mid.x - ux * r, z: mid.z - uz * r })
      out.push({
        x: mid.x + ux * r,
        z: mid.z + uz * r,
        ...(fence.gate || fence.tall ? {} : { climb: true }),
      })
    }
    const next = cells[i + 1]
    const straight =
      next &&
      next.x - cells[i].x === cells[i].x - cells[i - 1].x &&
      next.z - cells[i].z === cells[i].z - cells[i - 1].z
    if (next && !straight) out.push(c)
  }
  out.push({ x: to.x, z: to.z })
  return out
}

/** A small binary heap: cheapest first. */
class Heap<T> {
  private readonly items: Array<[number, T]> = []

  public push(cost: number, value: T): void {
    const { items } = this
    items.push([cost, value])
    for (let i = items.length - 1; i > 0; ) {
      const up = (i - 1) >> 1
      if (items[up][0] <= items[i][0]) break
      ;[items[up], items[i]] = [items[i], items[up]]
      i = up
    }
  }

  public pop(): T | undefined {
    const { items } = this
    const top = items[0]
    const last = items.pop()
    if (!top || !last) return undefined
    if (items.length > 0) {
      items[0] = last
      for (let i = 0; ; ) {
        const kids = [i * 2 + 1, i * 2 + 2].filter((k) => k < items.length)
        const least = kids.sort((a, b) => items[a][0] - items[b][0])[0]
        if (least === undefined || items[least][0] >= items[i][0]) break
        ;[items[least], items[i]] = [items[i], items[least]]
        i = least
      }
    }
    return top[1]
  }
}
