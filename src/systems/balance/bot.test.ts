import { STORE_ITEMS } from '@systems/food/store-data'
import { describe, expect, it } from 'vitest'
import { Bot } from './bot'
import { runSim } from './sim'
import { createBalanceWorld } from './world'

const PRICE: Record<string, number> = Object.fromEntries(STORE_ITEMS.map((i) => [i.id, i.price]))

/**
 * The balance bot is the measuring stick for the economy, so it must play like a sensible
 * player. These pin down two mistakes that once made some seeds look broke (docs/BALANCE.md,
 * "Seed spread").
 */
describe('balance bot', () => {
  it('pays only for food that fits in the troughs', () => {
    // Seed 4 mixes crystal and ethereal creatures, so troughs often fill up.
    const w = createBalanceWorld(4)
    const bot = new Bot(w)
    let eaten = 0
    w.clock.onTick((tick) => {
      const cycle = w.care.getLastCycle()
      if (cycle && cycle.tick === tick) {
        for (const meal of cycle.meals) eaten += meal.servings * PRICE[meal.foodId]
      }
    })
    for (let m = 0; m < 240; m++) {
      w.advance(60)
      bot.step()
    }
    const left = w.grid
      .getPens()
      .reduce(
        (sum, pen) =>
          sum +
          Object.entries(w.care.getTroughFood(pen.id)).reduce((s, [f, q]) => s + q * PRICE[f], 0),
        0
      )
    // Feeding wild creatures before capture buys at most one serving per feed.
    const forCaptures = bot.actions.feeds * Math.max(...Object.values(PRICE))
    const bought = w.currency.spent.foodPurchases ?? 0
    expect(bought).toBeLessThanOrEqual(eaten + left + forCaptures + 1)
  })

  it('holding back sales never lets the store overflow', () => {
    // Seed 4 floods the shards and essence markets; a drip seller used to sit on a full store
    // and throw new output away while still buying food for the creatures making it.
    const all = runSim({ minutes: 240, seed: 4 })
    const drip = runSim({ minutes: 240, seed: 4, policy: { selling: 'drip' } })
    expect(drip.wastedShare).toBeLessThan(all.wastedShare + 0.05)
    expect(drip.final.netWorth).toBeGreaterThan(drip.samples[59].netWorth * 1.05)
  })
})
