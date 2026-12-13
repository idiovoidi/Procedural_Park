import { describe, expect, it } from 'vitest'
import { GAME_CONFIG } from '../../core/constants'
import { CurrencyManager } from '../currency'
import { parkFootprints } from '../layout/park-sites'
import { WorldLayout } from '../layout/WorldLayout'
import { type GridBounds, PenGrid } from '../park'
import { BuildController } from './BuildController'
import { landOffer, landPrice, sideToward, stripsBought } from './land'

const { COSTS, LAND } = GAME_CONFIG.ECONOMY.BUILD
const { CELL_SIZE_M: CELL, INITIAL_BOUNDS } = GAME_CONFIG.PARK
const S = LAND.STRIP_CELLS

/** World point in the middle of a cell. */
const at = (x: number, z: number): [number, number] => [(x + 0.5) * CELL, (z + 0.5) * CELL]

describe('land prices', () => {
  it('starts at the base price and rises with every strip bought', () => {
    expect(landPrice(0)).toBe(COSTS.land)
    for (let n = 1; n < 6; n++) expect(landPrice(n)).toBeGreaterThan(landPrice(n - 1))
    expect(landPrice(2)).toBe(Math.round(COSTS.land * LAND.PRICE_GROWTH ** 2))
  })

  it('treats bad counts as none bought', () => {
    expect(landPrice(-3)).toBe(COSTS.land)
    expect(landPrice(Number.NaN)).toBe(COSTS.land)
  })

  it('counts strips from how far the zone has grown', () => {
    expect(stripsBought(INITIAL_BOUNDS)).toBe(0)
    const grown: GridBounds = {
      ...INITIAL_BOUNDS,
      minX: INITIAL_BOUNDS.minX - S,
      maxZ: INITIAL_BOUNDS.maxZ + 2 * S,
    }
    expect(stripsBought(grown)).toBe(3)
  })
})

describe('aiming at land', () => {
  const b: GridBounds = { minX: 0, minZ: 0, maxX: 9, maxZ: 9 }

  it('finds the side just past the zone', () => {
    expect(sideToward(b, { x: -1, z: 5 })).toBe('minX')
    expect(sideToward(b, { x: 10, z: 5 })).toBe('maxX')
    expect(sideToward(b, { x: 5, z: -2 })).toBe('minZ')
    expect(sideToward(b, { x: 5, z: 12 })).toBe('maxZ')
  })

  it('picks the side overshot most past a corner', () => {
    expect(sideToward(b, { x: 11, z: 10 })).toBe('maxX')
    expect(sideToward(b, { x: 10, z: 12 })).toBe('maxZ')
  })

  it('ignores cells inside the zone or too far from it', () => {
    expect(sideToward(b, { x: 4, z: 4 })).toBeNull()
    expect(sideToward(b, { x: 9 + LAND.AIM_REACH_CELLS + 1, z: 4 })).toBeNull()
  })

  it('offers a strip the full width of the side', () => {
    const offer = landOffer(b, 'maxX')
    expect(offer).toMatchObject({
      side: 'maxX',
      strip: { minX: 10, maxX: 9 + S, minZ: 0, maxZ: 9 },
      bounds: { ...b, maxX: 9 + S },
      cost: landPrice(stripsBought(b)),
    })
    expect(landOffer(b, 'minZ')?.strip).toEqual({ minX: 0, maxX: 9, minZ: -S, maxZ: -1 })
  })

  it('stops at the furthest the park may grow', () => {
    const max = LAND.MAX_EXTENT_CELLS
    expect(landOffer({ minX: -max, minZ: 0, maxX: 0, maxZ: 0 }, 'minX')).toBeNull()
    expect(landOffer({ minX: 0, minZ: 0, maxX: max - 1, maxZ: 0 }, 'maxX')).toBeNull()
  })
})

describe('buying land in build mode', () => {
  function setup(coins = 5000) {
    const grid = new PenGrid()
    const wallet = new CurrencyManager(coins)
    const layout = new WorldLayout()
    layout.add(...parkFootprints())
    const build = new BuildController(grid, wallet, {
      blockReason: (shape) => layout.blockReason(shape, 0, ['build-zone']),
    })
    build.setTool('land')
    return { grid, wallet, build }
  }
  const b = INITIAL_BOUNDS

  it('grows the zone by a strip and charges for it', () => {
    const { grid, wallet, build } = setup()
    const result = build.commit(...at(b.maxX + 1, 0))
    expect(result).toMatchObject({ ok: true, message: 'Bought land' })
    expect(grid.getBounds()).toEqual({ ...b, maxX: b.maxX + S })
    expect(wallet.getBalance()).toBe(5000 - COSTS.land)
    expect(grid.inBounds({ x: b.maxX + S, z: 0 })).toBe(true)
  })

  it('charges more for each strip after the first', () => {
    const { wallet, build } = setup()
    build.commit(...at(b.maxX + 1, 0))
    const before = wallet.getBalance()
    expect(build.preview(...at(b.minX - 1, 0))?.cost).toBe(landPrice(1))
    build.commit(...at(b.minX - 1, 0))
    expect(wallet.getBalance()).toBe(before - landPrice(1))
  })

  it("shows the next strip's price on the build bar, which rises after a purchase", () => {
    const { build } = setup()
    expect(build.toolCost('land')).toBe(COSTS.land)
    build.commit(...at(b.maxX + 1, 0))
    expect(build.toolCost('land')).toBe(landPrice(1))
    expect(build.toolCost('land')).toBeGreaterThan(COSTS.land)
    expect(build.toolCost('fence')).toBe(COSTS.fence)
    expect(build.toolCost('remove')).toBeNull()
  })

  it('lets fences go on the new land', () => {
    const { grid, build } = setup()
    build.commit(...at(b.maxX + 1, 0))
    build.setTool('fence')
    expect(build.commit((b.maxX + 1.5) * CELL, 0.05 * CELL).ok).toBe(true)
    expect(grid.getFences()).toHaveLength(1)
  })

  it('refuses inside the zone, out of reach, or without the coins, charging nothing', () => {
    const { grid, wallet, build } = setup(100)
    expect(build.commit(...at(0, 0)).message).toBe('Aim just past the edge of the build zone')
    expect(build.commit(...at(b.maxX + 10, 0)).message).toBe('Walk closer to the build zone')
    expect(build.commit(...at(b.maxX + 1, 0)).message).toBe(`Need ${COSTS.land} coins`)
    expect(grid.getBounds()).toEqual(b)
    expect(wallet.getBalance()).toBe(100)
  })

  it('never grows the zone onto the plaza or out past the park fence', () => {
    const { grid, build } = setup(1_000_000)
    // Keep buying towards the entrance plaza (south, +z) until the park refuses.
    let last = ''
    for (let i = 0; i < 30; i++) {
      const edge = grid.getBounds().maxZ
      const result = build.commit(...at(0, edge + 1))
      if (!result.ok) {
        last = result.message
        break
      }
    }
    expect(last).toMatch(/Blocked by|can't grow/)
    const zone = grid.getBounds()
    expect((zone.maxZ + 1) * CELL).toBeLessThanOrEqual(45 - 15) // plaza starts at z = 30
  })

  it('survives a save and reload', () => {
    const { grid, build } = setup()
    build.commit(...at(b.maxX + 1, 0))
    const copy = new PenGrid()
    expect(copy.restore(JSON.parse(JSON.stringify(grid.serialize())))).toBe(true)
    expect(copy.getBounds()).toEqual(grid.getBounds())
  })
})
