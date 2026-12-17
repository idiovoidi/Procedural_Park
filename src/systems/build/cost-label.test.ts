import { describe, expect, it } from 'vitest'
import { GAME_CONFIG } from '../../core/constants'
import { CurrencyManager } from '../currency'
import { PenGrid } from '../park'
import { ResourceInventory } from '../production'
import { BuildController } from './BuildController'
import { costLabel, shortAfterSale } from './cost-label'

const { COSTS, MATERIALS, GROUND_MATERIALS } = GAME_CONFIG.ECONOMY.BUILD

describe('costLabel', () => {
  it('shows coins alone for a coin-only piece', () => {
    expect(costLabel(15)).toBe('🪙 15')
  })

  it('adds the materials after the coins', () => {
    expect(costLabel(20, { fibre: 2 })).toBe('🪙 20 + 2 fibre')
    expect(costLabel(20, { fibre: 2, down: 1 })).toBe('🪙 20 + 2 fibre and 1 down')
  })

  it('is empty for a tool with no price', () => {
    expect(costLabel(null)).toBe('')
  })

  it('leaves out materials of zero', () => {
    expect(costLabel(5, { fibre: 0 })).toBe('🪙 5')
  })
})

describe('BuildController.toolMaterials', () => {
  const controller = (stock: ResourceInventory | null) =>
    new BuildController(
      new PenGrid({ minX: 0, minZ: 0, maxX: 9, maxZ: 9 }),
      new CurrencyManager(1000),
      null,
      stock
    )

  it('gives the roof its fibre and the fence nothing', () => {
    const build = controller(new ResourceInventory())
    expect(build.toolMaterials('roof')).toEqual(MATERIALS.roof)
    expect(build.toolMaterials('fence')).toBeUndefined()
    expect(build.toolMaterials('remove')).toBeUndefined()
    expect(build.toolMaterials('land')).toBeUndefined()
  })

  it('follows the ground type in hand', () => {
    const build = controller(new ResourceInventory())
    build.setGroundType('crystal_cave')
    expect(build.toolMaterials('ground')).toEqual(GROUND_MATERIALS.crystal_cave)
    build.setGroundType('meadow')
    expect(build.toolMaterials('ground')).toBeUndefined()
  })

  it('costs nothing extra without a material stock', () => {
    expect(controller(null).toolMaterials('roof')).toBeUndefined()
  })

  it('makes the bar label for a roof', () => {
    const build = controller(new ResourceInventory())
    expect(costLabel(build.toolCost('roof'), build.toolMaterials('roof'))).toBe(
      `🪙 ${COSTS.roof} + ${MATERIALS.roof.fibre} fibre`
    )
  })
})

describe('shortAfterSale', () => {
  const roof = { fibre: 2 }

  it('warns when the sale leaves too little', () => {
    expect(shortAfterSale(roof, 'fibre', 3, 2)).toBe(1)
    expect(shortAfterSale(roof, 'fibre', 2, 2)).toBe(2)
  })

  it('stays quiet when enough is left', () => {
    expect(shortAfterSale(roof, 'fibre', 5, 3)).toBe(0)
  })

  it('stays quiet for a resource the piece does not use', () => {
    expect(shortAfterSale(roof, 'down', 3, 3)).toBe(0)
    expect(shortAfterSale(undefined, 'fibre', 3, 3)).toBe(0)
  })

  it('stays quiet when the stock was already short', () => {
    expect(shortAfterSale(roof, 'fibre', 1, 1)).toBe(0)
  })

  it('counts a sale of more than is owned as selling it all', () => {
    expect(shortAfterSale(roof, 'fibre', 3, 99)).toBe(2)
  })
})
