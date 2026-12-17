import { describe, expect, it } from 'vitest'
import { GAME_CONFIG } from '../../core/constants'
import { CurrencyManager } from '../currency'
import { type Cell, PenGrid } from '../park'
import { ResourceInventory } from '../production'
import {
  BuildController,
  type BuildTool,
  describeMaterials,
  groundMaterialsFor,
  materialRefund,
  materialsFor,
} from './BuildController'

const { COSTS, REFUND_FRACTION, MATERIALS } = GAME_CONFIG.ECONOMY.BUILD
const CELL = GAME_CONFIG.PARK.CELL_SIZE_M

const mid = (cell: Cell): [number, number] => [(cell.x + 0.5) * CELL, (cell.z + 0.5) * CELL]
const edge = (cell: Cell, side: 'n' | 's' | 'w' | 'e'): [number, number] => {
  const [x, z] = mid(cell)
  const off = CELL * 0.45
  if (side === 'n') return [x, z - off]
  if (side === 's') return [x, z + off]
  if (side === 'w') return [x - off, z]
  return [x + off, z]
}

function setup(coins = 1000) {
  const grid = new PenGrid({ minX: 0, minZ: 0, maxX: 9, maxZ: 9 })
  const wallet = new CurrencyManager(coins)
  const stock = new ResourceInventory()
  const build = new BuildController(grid, wallet, null, stock)
  const place = (tool: BuildTool, cell: Cell) => {
    build.setTool(tool)
    return build.commit(...mid(cell))
  }
  /** A closed 3x3 pen at the origin, built with plain fences. */
  const pen = () => {
    build.setTool('fence')
    for (let i = 0; i < 3; i++) {
      build.commit(...edge({ x: i, z: 0 }, 'n'))
      build.commit(...edge({ x: i, z: 2 }, 's'))
      build.commit(...edge({ x: 0, z: i }, 'w'))
      build.commit(...edge({ x: 2, z: i }, 'e'))
    }
  }
  return { grid, wallet, stock, build, place, pen }
}

describe('building materials', () => {
  it('lists materials only for roofs, shelters, toys and crystal ground', () => {
    expect(materialsFor('roof')).toEqual({ fibre: 2 })
    expect(materialsFor('shelter')).toEqual({ fibre: 3 })
    expect(materialsFor('toy')).toEqual({ down: 2 })
    for (const tool of [
      'fence',
      'gate',
      'trough',
      'bin',
      'den',
      'plant',
      'pond',
      'land',
    ] as const) {
      expect(materialsFor(tool)).toBeUndefined()
    }
    expect(groundMaterialsFor('crystal_cave')).toEqual({ shards: 2 })
    expect(groundMaterialsFor('forest')).toBeUndefined()
  })

  it('says what is missing in plain words', () => {
    expect(describeMaterials({ fibre: 3 })).toBe('3 fibre')
    expect(describeMaterials({ down: 2, shards: 1 })).toBe('2 down and 1 shards')
  })

  it('refunds half of each material, rounded down', () => {
    expect(REFUND_FRACTION).toBe(0.5)
    expect(materialRefund({ fibre: 3, down: 2 })).toEqual({ fibre: 1, down: 1 })
    expect(materialRefund({ shards: 1 })).toBeUndefined()
    expect(materialRefund(undefined)).toBeUndefined()
  })

  it('refuses a shelter without fibre, says so, and charges nothing', () => {
    const { wallet, stock, place, pen, grid } = setup()
    pen()
    const before = wallet.getBalance()
    const result = place('shelter', { x: 1, z: 1 })
    expect(result.ok).toBe(false)
    expect(result.message).toBe(`Needs ${MATERIALS.shelter.fibre} fibre`)
    expect(wallet.getBalance()).toBe(before)
    expect(stock.get('fibre')).toBe(0)
    expect(grid.getProps({ x: 1, z: 1 })).toEqual([])
  })

  it('shows the same reason in the preview, so the ghost can explain it', () => {
    const { build, pen } = setup()
    pen()
    build.setTool('toy')
    const target = build.preview(...mid({ x: 1, z: 1 }))
    expect(target?.valid).toBe(false)
    expect(target?.reason).toBe('Needs 2 down')
  })

  it('spends coins and materials together when there is enough', () => {
    const { wallet, stock, place, pen, grid } = setup()
    pen()
    stock.add('fibre', 5)
    const before = wallet.getBalance()
    const result = place('shelter', { x: 1, z: 1 })
    expect(result.ok).toBe(true)
    expect(result.target?.materials).toEqual({ fibre: 3 })
    expect(wallet.getBalance()).toBe(before - COSTS.shelter)
    expect(stock.get('fibre')).toBe(2)
    expect(grid.getProps({ x: 1, z: 1 })).toEqual(['shelter'])
  })

  it('keeps the materials when the coins run short', () => {
    const { wallet, stock, place, pen } = setup()
    pen()
    stock.add('fibre', 5)
    wallet.removeMoney(wallet.getBalance() - (COSTS.shelter - 1))
    const result = place('shelter', { x: 1, z: 1 })
    expect(result.ok).toBe(false)
    expect(stock.get('fibre')).toBe(5)
  })

  it('refunds half the materials when a piece is removed', () => {
    const { stock, place, pen } = setup()
    pen()
    stock.add('fibre', 3)
    expect(place('shelter', { x: 1, z: 1 }).ok).toBe(true)
    expect(stock.get('fibre')).toBe(0)
    const removed = place('remove', { x: 1, z: 1 })
    expect(removed.ok).toBe(true)
    expect(removed.target?.materialRefund).toEqual({ fibre: 1 })
    expect(stock.get('fibre')).toBe(1)
  })

  it('charges roofs fibre and gives half back on removal', () => {
    const { stock, place } = setup()
    expect(place('roof', { x: 5, z: 5 }).message).toBe('Needs 2 fibre')
    stock.add('fibre', 2)
    expect(place('roof', { x: 5, z: 5 }).ok).toBe(true)
    expect(stock.get('fibre')).toBe(0)
    expect(place('remove', { x: 5, z: 5 }).ok).toBe(true)
    expect(stock.get('fibre')).toBe(1)
  })

  it('charges shards for crystal ground, and taking it up returns some', () => {
    const { stock, build } = setup()
    build.setTool('ground')
    build.setGroundType('crystal_cave')
    expect(build.commit(...mid({ x: 4, z: 4 })).message).toBe('Needs 2 shards')
    stock.add('shards', 2)
    expect(build.commit(...mid({ x: 4, z: 4 })).ok).toBe(true)
    expect(stock.get('shards')).toBe(0)
    // Laying meadow back is free and returns half the shards.
    build.setGroundType('meadow')
    const back = build.commit(...mid({ x: 4, z: 4 }))
    expect(back.ok).toBe(true)
    expect(stock.get('shards')).toBe(1)
  })

  it('lets a new park with no resources fence a pen, stock it and dig a pond', () => {
    const { stock, place, pen, grid } = setup()
    expect(stock.total()).toBe(0)
    pen()
    expect(grid.getPens()).toHaveLength(1)
    for (const [tool, cell] of [
      ['trough', { x: 0, z: 0 }],
      ['bin', { x: 1, z: 0 }],
      ['plant', { x: 2, z: 0 }],
      ['pond', { x: 0, z: 2 }],
    ] as const) {
      expect(place(tool, cell).ok, tool).toBe(true)
    }
  })

  it('costs nothing extra when build mode has no material stock', () => {
    const grid = new PenGrid({ minX: 0, minZ: 0, maxX: 9, maxZ: 9 })
    const build = new BuildController(grid, new CurrencyManager(1000))
    build.setTool('roof')
    const result = build.commit(...mid({ x: 1, z: 1 }))
    expect(result.ok).toBe(true)
    expect(result.target?.materials).toBeUndefined()
  })
})

describe('tier lock', () => {
  it('refuses a locked piece with the reason, charges nothing, and keeps one already built', () => {
    const { build, wallet, place, pen, grid } = setup()
    pen()
    expect(place('silo', { x: 0, z: 0 }).ok).toBe(true) // built before the lock
    build.setLock((tool) => (tool === 'silo' ? 'Opens at the Curator park tier' : null))
    expect(build.toolLock('silo')).toBe('Opens at the Curator park tier')
    expect(build.toolLock('trough')).toBeNull()

    const before = wallet.getBalance()
    const result = place('silo', { x: 1, z: 1 })
    expect(result).toMatchObject({ ok: false, message: 'Opens at the Curator park tier' })
    expect(wallet.getBalance()).toBe(before)
    expect(grid.getProps({ x: 1, z: 1 })).toEqual([])
    expect(grid.getProps({ x: 0, z: 0 })).toEqual(['silo'])
    expect(place('trough', { x: 1, z: 1 }).ok).toBe(true)

    build.setLock(null)
    expect(place('silo', { x: 2, z: 2 }).ok).toBe(true)
  })
})
