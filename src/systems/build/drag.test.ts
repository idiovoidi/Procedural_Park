import { describe, expect, it } from 'vitest'
import { GAME_CONFIG } from '../../core/constants'
import { CurrencyManager } from '../currency'
import { PenGrid } from '../park'
import { ResourceInventory } from '../production'
import { cellsBetween, nearestCorner, outlineEdges } from './area'
import { BUILD_TOOLS, BuildController, type BuildTool } from './BuildController'
import { CATALOG_ITEMS, catalogItemFor, tabOf } from './catalog'

const { COSTS, REFUND_FRACTION, GROUND_TYPES } = GAME_CONFIG.ECONOMY.BUILD
const CELL = GAME_CONFIG.PARK.CELL_SIZE_M
const BOUNDS = { minX: 0, minZ: 0, maxX: 9, maxZ: 9 }

/** A world point at a grid corner. */
const corner = (x: number, z: number) => ({ x: x * CELL, z: z * CELL })
/** The middle of a cell. */
const middle = (x: number, z: number) => corner(x + 0.5, z + 0.5)

function setup(coins = 5000) {
  const grid = new PenGrid({ ...BOUNDS })
  const wallet = new CurrencyManager(coins)
  const stock = new ResourceInventory()
  const build = new BuildController(grid, wallet, undefined, stock)
  const drag = (tool: BuildTool, a: { x: number; z: number }, b: { x: number; z: number }) => {
    build.setTool(tool)
    const plan = build.previewDrag(a, b)
    if (!plan) throw new Error('no plan')
    return { plan, result: build.commitPlan(plan) }
  }
  return { grid, wallet, stock, build, drag }
}

describe('area', () => {
  it('outlines the rectangle between two corners', () => {
    expect(outlineEdges({ x: 0, z: 0 }, { x: 4, z: 3 })).toHaveLength(14)
    expect(outlineEdges({ x: 4, z: 3 }, { x: 0, z: 0 })).toHaveLength(14)
  })

  it('gives a straight run along one row, and nothing for a single corner', () => {
    expect(outlineEdges({ x: 1, z: 2 }, { x: 5, z: 2 })).toHaveLength(4)
    expect(outlineEdges({ x: 1, z: 2 }, { x: 1, z: 2 })).toHaveLength(0)
  })

  it('keeps corners and cells inside the zone', () => {
    expect(nearestCorner(corner(-5, 40), BOUNDS)).toEqual({ x: 0, z: 10 })
    expect(cellsBetween(middle(-3, -3), middle(1, 1), BOUNDS)).toHaveLength(4)
  })
})

describe('dragging', () => {
  it('fences a whole pen in one go, for the price of its panels', () => {
    const { grid, wallet, drag } = setup()
    const { plan, result } = drag('fence', corner(1, 1), corner(5, 4))
    expect(plan.size).toEqual({ w: 4, d: 3 })
    expect(result.ok).toBe(true)
    expect(grid.getPens()).toHaveLength(1)
    expect(grid.getPens()[0].cells).toHaveLength(12)
    expect(wallet.getBalance()).toBe(5000 - 14 * COSTS.fence)
  })

  it('changes nothing until it is committed, and says what it would cost', () => {
    const { grid, wallet, build } = setup()
    build.setTool('fence')
    const plan = build.previewDrag(corner(1, 1), corner(3, 3))
    expect(plan?.cost).toBe(8 * COSTS.fence)
    expect(grid.getPens()).toHaveLength(0)
    expect(wallet.getBalance()).toBe(5000)
  })

  it('joins onto fences that are already there without charging for them again', () => {
    const { grid, wallet, drag } = setup()
    drag('fence', corner(1, 1), corner(3, 3))
    const before = wallet.getBalance()
    drag('fence', corner(3, 1), corner(5, 3))
    expect(before - wallet.getBalance()).toBe(6 * COSTS.fence)
    expect(grid.getPens()).toHaveLength(2)
  })

  it('refuses the whole drag when the coins will not cover it', () => {
    const { grid, wallet, drag } = setup(COSTS.fence * 5)
    const { plan, result } = drag('fence', corner(1, 1), corner(5, 5))
    expect(plan.valid).toBe(false)
    expect(result.ok).toBe(false)
    expect(grid.getPens()).toHaveLength(0)
    expect(wallet.getBalance()).toBe(COSTS.fence * 5)
  })

  it('fills an area with water', () => {
    const { grid, drag } = setup()
    drag('fence', corner(0, 0), corner(4, 4))
    expect(drag('pond', middle(1, 1), middle(2, 2)).result.ok).toBe(true)
    const pen = grid.getPens()[0]
    expect(pen.waterShallowFraction + pen.waterDeepFraction).toBe(4 / 16)
  })

  it('removes a box of pieces for half their price', () => {
    const { grid, wallet, drag } = setup()
    drag('fence', corner(1, 1), corner(3, 3))
    const before = wallet.getBalance()
    const { result } = drag('remove', corner(0.5, 0.5), corner(3.5, 3.5))
    expect(result.ok).toBe(true)
    expect(grid.getPens()).toHaveLength(0)
    const back = wallet.getBalance() - before
    expect(back).toBeGreaterThan(0)
    expect(back).toBeLessThanOrEqual(8 * COSTS.fence * REFUND_FRACTION)
  })

  it('tells listeners once for a whole drag', () => {
    const { grid, drag } = setup()
    let edits = 0
    grid.onEdit(() => edits++)
    drag('fence', corner(1, 1), corner(5, 5))
    expect(edits).toBe(1)
  })
})

describe('undo and redo', () => {
  it('puts the ground and the full price back, then builds it again', () => {
    const { grid, wallet, build, drag } = setup()
    drag('fence', corner(1, 1), corner(4, 4))
    const spent = wallet.getBalance()
    expect(build.undo().ok).toBe(true)
    expect(grid.getPens()).toHaveLength(0)
    expect(wallet.getBalance()).toBe(5000)
    expect(build.redo().ok).toBe(true)
    expect(grid.getPens()).toHaveLength(1)
    expect(wallet.getBalance()).toBe(spent)
  })

  it('undoing a removal takes the refund back, so it cannot make money', () => {
    const { grid, wallet, build, drag } = setup()
    drag('fence', corner(1, 1), corner(3, 3))
    const built = wallet.getBalance()
    drag('remove', corner(0.5, 0.5), corner(3.5, 3.5))
    build.undo()
    expect(wallet.getBalance()).toBe(built)
    expect(grid.getPens()).toHaveLength(1)
  })

  it('returns materials too', () => {
    const { stock, build, drag } = setup()
    stock.add('fibre', 20)
    drag('fence', corner(0, 0), corner(3, 3))
    drag('roof', middle(0, 0), middle(1, 0))
    expect(stock.get('fibre')).toBeLessThan(20)
    build.undo()
    expect(stock.get('fibre')).toBe(20)
  })

  it('has nothing to undo after the visit ends', () => {
    const { build, drag } = setup()
    drag('fence', corner(1, 1), corner(3, 3))
    build.clearHistory()
    expect(build.canUndo()).toBe(false)
    expect(build.undo().ok).toBe(false)
  })

  it('leaves pieces alone that changed some other way since', () => {
    const { grid, wallet, build, drag } = setup()
    drag('fence', corner(1, 1), corner(3, 3))
    grid.setFence({ x: 1, z: 1, axis: 'h' }, null)
    const before = wallet.getBalance()
    expect(build.undo().ok).toBe(false)
    expect(wallet.getBalance()).toBe(before)
  })
})

describe('catalogue', () => {
  it('offers every piece and every ground exactly once', () => {
    const ids = CATALOG_ITEMS.map((i) => i.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const tool of BUILD_TOOLS) {
      if (tool === 'remove' || tool === 'ground') continue
      expect(ids).toContain(tool)
    }
    for (const type of GROUND_TYPES) expect(ids).toContain(`ground:${type}`)
  })

  it('finds the tab and entry of the piece in hand', () => {
    const item = catalogItemFor('ground', 'forest')
    expect(item?.id).toBe('ground:forest')
    expect(tabOf('ground:forest')?.id).toBe('ground')
    expect(catalogItemFor('remove', 'forest')).toBeNull()
  })
})
