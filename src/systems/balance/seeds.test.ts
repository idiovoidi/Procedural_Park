import { it } from 'vitest'
import { Bot } from './bot'
import { runSim, type SimReport } from './sim'
import { createBalanceWorld } from './world'

// Opt-in: BALANCE_SEEDS=1 npx vitest run src/systems/balance/seeds.test.ts
// Runs the guard-rail measures on several world seeds, to see how much of a balance result is
// the economy and how much is one lucky (or unlucky) seed. See docs/BALANCE.md, "Seed spread".
const SEEDS = [1337, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]

const margin = (r: SimReport) => {
  const e = r.totals.earned
  const sales = (e.resourceSales ?? 0) + (e.creatureSales ?? 0) + (e.contracts ?? 0)
  return 1 - (r.totals.spent.foodPurchases ?? 0) / (sales || 1)
}

it.skipIf(!process.env.BALANCE_SEEDS)(
  'guard-rail measures across seeds',
  () => {
    const rows = ['seed  | breeding/hands-off | margin | drip growth 60->240 | drip margin | climb']
    for (const seed of SEEDS) {
      const run = runSim({ minutes: 240, seed })
      const hands = runSim({ minutes: 240, seed, policy: { breeds: false, contracts: false } })
      const drip = runSim({ minutes: 240, seed, policy: { selling: 'drip' } })
      const w = createBalanceWorld(seed)
      const bot = new Bot(w)
      for (let m = 0; m < 240; m++) {
        w.advance(60)
        bot.step()
      }
      const all = w.roster.list()
      const avg = (xs: typeof all) =>
        xs.reduce((s, c) => s + c.genome.rarity, 0) / Math.max(1, xs.length)
      const climb =
        avg(all.filter((c) => c.generation > 0)) - avg(all.filter((c) => c.generation === 0))
      rows.push(
        `${String(seed).padStart(4)}  | ${(run.final.netWorth / hands.final.netWorth).toFixed(2).padStart(18)} | ${margin(run).toFixed(2).padStart(6)} | ${(drip.final.netWorth / drip.samples[59].netWorth).toFixed(2).padStart(19)} | ${margin(drip).toFixed(2).padStart(11)} | ${climb.toFixed(2).padStart(5)}`
      )
    }
    console.log(`SEEDS\n${rows.join('\n')}`)
  },
  300_000
)
