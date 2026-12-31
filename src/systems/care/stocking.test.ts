import { GAME_CONFIG } from '@core/constants'
import { getCreatureEconomyProfile } from '@systems/economy'
import { describe, expect, it } from 'vitest'
import type { Genome } from '../creatures/genome'
import { generateGenome } from '../creatures/genome'
import { PenGrid } from '../park'
import { Roster } from '../roster'
import { CareSystem } from './CareSystem'
import { type FoodBag, keepStocked } from './stocking'

/** Food that feeds a creature worse than this is no food to it. */
const LEAST = GAME_CONFIG.ECONOMY.CARE.MIN_TROUGH_EFFICIENCY
const PRICES: Record<string, number> = { berry: 3, meat: 9, fish: 8, crystal: 12, energy: 15 }

const genome = (overrides: Partial<Genome> = {}): Genome => ({
  ...generateGenome(1),
  archetype: 'terrestrial',
  size: 'small',
  temperament: 'shy',
  ...overrides,
})

function setup(residents: Genome[], coins = 10_000, prices = PRICES) {
  const grid = new PenGrid({ minX: 0, minZ: 0, maxX: 9, maxZ: 9 })
  for (let i = 1; i <= 4; i++) {
    grid.addFence({ x: i, z: 1, axis: 'h' })
    grid.addFence({ x: i, z: 5, axis: 'h' })
    grid.addFence({ x: 1, z: i, axis: 'v' })
    grid.addFence({ x: 5, z: i, axis: 'v' })
  }
  const penId = grid.getPens()[0].id
  grid.addProp({ x: 2, z: 2 }, 'trough')
  const roster = new Roster()
  for (const g of residents) roster.add(g, { penId, stats: { fullness: 100, trust: 100 } })
  const care = new CareSystem(roster, grid)
  const food = new Map<string, number>()
  const bag: FoodBag = {
    getInventory: () => [...food].map(([id, quantity]) => ({ id, quantity })),
    removeFood: (id, n) => {
      if ((food.get(id) ?? 0) < n) return false
      food.set(id, (food.get(id) ?? 0) - n)
      return true
    },
    addFood: (id, n) => {
      food.set(id, (food.get(id) ?? 0) + n)
      return true
    },
  }
  let purse = coins
  const shelf = {
    priceOf: (id: string) => prices[id],
    pay: (n: number) => {
      if (n > purse) return false
      purse -= n
      return true
    },
  }
  const round = () => keepStocked(care, roster.getByPen(penId), penId, bag, shelf)
  const eats = (g: Genome, id: string) =>
    getCreatureEconomyProfile(g).diet.some((d) => d.foodId === id && d.efficiency >= LEAST)
  return { care, food, penId, round, eats, coins: () => purse }
}

describe('a keeper stocking a pen', () => {
  it('buys something every resident eats, however different they are', () => {
    const grazer = genome()
    const hunter = genome({ archetype: 'aquatic' })
    const s = setup([grazer, hunter])
    s.round()
    const stored = Object.keys(s.care.getTroughFood(s.penId))
    expect(stored.some((id) => s.eats(grazer, id))).toBe(true)
    expect(stored.some((id) => s.eats(hunter, id))).toBe(true)
  })

  it('uses what is in the bag before spending coins', () => {
    const grazer = genome()
    const s = setup([grazer])
    const liked = getCreatureEconomyProfile(grazer).diet[0].foodId
    s.food.set(liked, 500)
    const result = s.round()
    expect(result.coinsSpent).toBe(0)
    expect(result.fromBag[liked]).toBeGreaterThan(0)
  })

  it('does not switch to a dear food because a little of it is in the bag', () => {
    const grazers = [genome({ archetype: 'aerial' }), genome({ archetype: 'aerial' })]
    const plain = setup(grazers)
    const tempted = setup(grazers)
    for (const id of Object.keys(PRICES)) tempted.food.set(id, 2)
    for (let i = 0; i < 5; i++) {
      plain.round()
      tempted.round()
    }
    expect(tempted.coins()).toBeGreaterThanOrEqual(plain.coins())
  })

  it('does not feed one creature with the dearer food bought for its neighbour', () => {
    // At the store's own prices: the big one's fish lies in the trough, more than enough of it
    // to feed the tiny one, which berries feed at a third of the price.
    const pair = [
      genome({ archetype: 'aerial', size: 'tiny', rarity: 0.1 }),
      genome({ archetype: 'aquatic', size: 'medium', rarity: 0.1 }),
    ]
    const prices = { berry: 10, meat: 25, fish: 25, crystal: 50, energy: 100 }
    const s = setup(pair, 10_000, prices)
    s.care.stock(s.penId, 'fish', 9)
    const { bought } = s.round()
    expect(bought.berry).toBeGreaterThan(5)
    expect(bought.fish).toBe(1)
  })

  it('falls back on the bag when there are no coins', () => {
    const grazer = genome()
    const s = setup([grazer], 0)
    const liked = getCreatureEconomyProfile(grazer).diet[0].foodId
    s.food.set(liked, 3)
    s.round()
    expect(s.care.getTroughFood(s.penId)[liked]).toBeCloseTo(3)
  })

  it('clears out food that nobody living there eats, back into the bag', () => {
    const grazer = genome()
    const s = setup([grazer])
    const wrong = Object.keys(PRICES).find((id) => !s.eats(grazer, id)) as string
    s.care.stock(s.penId, wrong, 1000)
    s.round()
    expect(s.care.getTroughFood(s.penId)[wrong] ?? 0).toBeLessThan(1)
    expect(s.food.get(wrong)).toBeGreaterThan(0)
  })

  it('spends no more than there is', () => {
    const s = setup([genome(), genome()], 7)
    s.round()
    expect(s.coins()).toBeGreaterThanOrEqual(0)
    expect(s.care.getTroughTotal(s.penId)).toBeGreaterThan(0)
  })

  it('leaves a well stocked pen alone', () => {
    const s = setup([genome()])
    s.round()
    expect(s.round().coinsSpent).toBe(0)
  })
})
