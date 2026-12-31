import { type Pen, PenGrid } from '@systems/park'
import { describe, expect, it } from 'vitest'
import type { Employee, StaffStatus } from '../StaffSystem'
import { findRoute, type Waypoint } from './route'
import { type Act, type Neighbour, Worker } from './worker'

/** A 4x4 pen at cells 2..5 with a trough and a bin; `gate` puts a gate in its south wall. */
function park({ gate = false, tall = false } = {}) {
  const grid = new PenGrid({ minX: 0, minZ: 0, maxX: 11, maxZ: 11 })
  for (let i = 2; i <= 5; i++) {
    grid.addFence({ x: i, z: 2, axis: 'h' }, { tall })
    grid.addFence({ x: i, z: 6, axis: 'h' }, { tall })
    grid.addFence({ x: 2, z: i, axis: 'v' }, { tall })
    grid.addFence({ x: 6, z: i, axis: 'v' }, { tall })
  }
  if (gate) grid.addFence({ x: 4, z: 6, axis: 'h' }, { gate: true })
  grid.addProp({ x: 2, z: 2 }, 'trough')
  grid.addProp({ x: 5, z: 2 }, 'bin')
  return { grid, pen: grid.getPens()[0] as Pen }
}

const climbs = (route: Waypoint[]) => route.filter((p) => p.climb).length

describe('finding a way on foot', () => {
  const outside = { x: 7, z: 21 }
  const inside = { x: 7, z: 7 }

  it('goes in by the gate, wherever it is, and climbs nothing', () => {
    const { grid } = park({ gate: true })
    const route = findRoute(grid, { x: 7, z: -1 }, inside)
    expect(climbs(route)).toBe(0)
    // Through the middle of the gate panel, at (9, 12)
    expect(route.some((p) => p.x === 9 && Math.abs(p.z - 12) < 1)).toBe(true)
    expect(route.at(-1)).toMatchObject(inside)
  })

  it('climbs a fence once when there is no gate, and never a tall one', () => {
    expect(climbs(findRoute(park().grid, outside, inside))).toBe(1)
    expect(climbs(findRoute(park({ tall: true }).grid, outside, inside))).toBe(0)
  })

  it('walks round a pen rather than through it', () => {
    const { grid } = park()
    expect(climbs(findRoute(grid, { x: 7, z: -1 }, outside))).toBe(0)
  })

  it('reaches points outside the grid, and copes with standing still', () => {
    const { grid } = park()
    expect(findRoute(grid, { x: 500, z: -300 }, { x: 1, z: 1 }).at(-1)).toMatchObject({
      x: 1,
      z: 1,
    })
    expect(findRoute(grid, inside, inside)).toEqual([inside])
  })
})

const employee = (job: Employee['job'], status: StaffStatus, pens: string[]): Employee => ({
  id: 'e1',
  name: 'Tess',
  job,
  level: 1,
  practice: 0,
  favourite: 'aerial',
  pens,
  status,
})

describe('a worker on their round', () => {
  const REST = { x: 12, z: 25 }

  function watch(
    e: Employee,
    creatures: Neighbour[] = [],
    { seconds = 90, world = park({ gate: true }) } = {}
  ) {
    const held: string[] = []
    const worker = new Worker(
      e,
      { grid: world.grid, creaturesIn: () => creatures, hold: (id) => held.push(id) },
      REST,
      () => 0.4
    )
    const seen = new Set<Act>()
    let fastest = 0
    for (let t = 0; t < seconds * 20; t++) {
      const [x, z] = [worker.x, worker.z]
      worker.update(0.05)
      fastest = Math.max(fastest, Math.hypot(worker.x - x, worker.z - z) / 0.05)
      seen.add(worker.act)
      expect(Number.isFinite(worker.x + worker.z + worker.yaw + worker.lift)).toBe(true)
    }
    return { worker, seen, held, fastest, ...world }
  }

  const cow: Neighbour = { id: 'c1', x: 8, z: 8, yaw: 0, reach: 1.2 }

  it('a keeper fills the trough, empties the bin and pats a creature', () => {
    const { pen } = park({ gate: true })
    const { seen, held, fastest } = watch(employee('keeper', 'working', [pen.id]), [cow])
    for (const act of ['walk', 'pour', 'gather', 'pat'] as const) expect(seen).toContain(act)
    expect(seen).not.toContain('climb')
    expect(held).toContain('c1')
    expect(fastest).toBeLessThan(2) // walks, never slides or jumps
  })

  it('a groomer brushes and a vet listens, standing beside the creature inside its pen', () => {
    const { pen } = park({ gate: true })
    for (const [job, act] of [
      ['groomer', 'brush'],
      ['vet', 'listen'],
    ] as const) {
      const { worker, seen, grid } = watch(employee(job, 'working', [pen.id]), [cow])
      expect(seen).toContain(act)
      while (worker.act !== act) worker.update(0.05)
      expect(Math.hypot(worker.x - cow.x, worker.z - cow.z)).toBeCloseTo(cow.reach)
      expect(grid.getPenAtWorld(worker.x, worker.z)?.id).toBe(pen.id)
    }
  })

  it('goes round every pen in turn', () => {
    const world = park({ gate: true })
    for (let i = 8; i <= 10; i++) {
      world.grid.addFence({ x: i, z: 8, axis: 'h' })
      world.grid.addFence({ x: i, z: 11, axis: 'h' })
      world.grid.addFence({ x: 8, z: i, axis: 'v' })
      world.grid.addFence({ x: 11, z: i, axis: 'v' })
    }
    const pens = world.grid.getPens().map((p) => p.id)
    expect(pens).toHaveLength(2)
    const worker = new Worker(
      employee('keeper', 'working', pens),
      { grid: world.grid, creaturesIn: () => [] },
      REST
    )
    const visited = new Set<string | null>()
    for (let t = 0; t < 4000; t++) {
      worker.update(0.05)
      visited.add(worker.getPen())
    }
    for (const pen of pens) expect(visited).toContain(pen)
  })

  it('waits by the path when unpaid or without a pen, and shrugs when a pen can’t be fed', () => {
    const { pen } = park({ gate: true })
    const unpaid = watch(employee('keeper', 'unpaid', [pen.id]))
    expect(unpaid.worker.act).toBe('shrug')
    expect(Math.hypot(unpaid.worker.x - REST.x, unpaid.worker.z - REST.z)).toBeLessThan(1)
    expect(watch(employee('vet', 'resting', [])).worker.act).toBe('rest')
    const hungry = watch(employee('keeper', 'noFood', [pen.id]), [cow])
    expect(hungry.seen).toContain('shrug')
    expect(hungry.seen).not.toContain('pour')
  })

  it('carries on when its pen or creature is taken away mid-task', () => {
    const { grid, pen } = park({ gate: true })
    let creatures = [cow]
    const worker = new Worker(
      employee('groomer', 'working', [pen.id]),
      { grid, creaturesIn: () => creatures },
      REST
    )
    for (let t = 0; t < 200; t++) worker.update(0.05)
    creatures = []
    for (let t = 0; t < 400; t++) worker.update(0.05)
    grid.removeFence({ x: 2, z: 2, axis: 'h' })
    for (let t = 0; t < 1200; t++) worker.update(0.05)
    expect(worker.act).toBe('rest')
  })
})
