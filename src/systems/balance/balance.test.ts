import { GAME_CONFIG } from '@core/constants'
import { describe, expect, it } from 'vitest'
import { Bot } from './bot'
import { runSim, type SimReport } from './sim'
import { createBalanceWorld } from './world'

/**
 * Guard rails for the economy: a bot plays four simulated hours on the real systems and the
 * curve must stay in a healthy band. One run is one roll of the dice (the seed picks founders,
 * breeding rolls and contracts), so each rail is judged on the median of several seeds, and no
 * seed may go broke. If a tuning change trips one of these, run `npm run balance` and read
 * docs/BALANCE.md ("Guard rails across seeds") before loosening anything.
 */
const MARKET = GAME_CONFIG.ECONOMY.MARKET as unknown as Record<string, number>

/** The game's own seed first, then four more. */
const GUARD_SEEDS = [GAME_CONFIG.WORLD_SEED, 1, 2, 3, 4]
const MINUTES = 240

/** Share of sales (resources, creatures, contracts) left after paying for food. */
const margin = (r: SimReport) => {
  const e = r.totals.earned
  const sales = (e.resourceSales ?? 0) + (e.creatureSales ?? 0) + (e.contracts ?? 0)
  return 1 - (r.totals.spent.foodPurchases ?? 0) / (sales || 1)
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

const nw = (r: SimReport, minute: number) => r.samples[minute - 1].netWorth

/** Never broke: still holding coins at the end, and worth more than an hour in. */
const notBroke = (r: SimReport) => r.final.coins > 0 && nw(r, MINUTES) > nw(r, 60)

/**
 * Average rarity of every creature bred minus every founder captured, over the whole run, and
 * how many were bred. Counted as they arrive, so contracts and culling (which take the best and
 * the worst away) do not move the measure.
 */
function climb(seed: number): { climb: number; bred: number } {
  const w = createBalanceWorld(seed)
  const bot = new Bot(w)
  const bred: number[] = []
  const founders: number[] = []
  w.roster.onChange((c) => {
    if (c.reason !== 'added') return
    ;(c.creature.generation > 0 ? bred : founders).push(c.creature.genome.rarity)
  })
  for (let m = 0; m < MINUTES; m++) {
    w.advance(60)
    bot.step()
  }
  const avg = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / Math.max(1, xs.length)
  return { climb: avg(bred) - avg(founders), bred: bred.length }
}

describe('economy balance', () => {
  const runs = GUARD_SEEDS.map((seed) => runSim({ minutes: MINUTES, seed }))
  const across = (f: (r: SimReport) => number) => runs.map(f)

  it('is deterministic', () => {
    const again = runSim({ minutes: 60 })
    expect(again.samples[59]).toEqual(runs[0].samples[59])
  })

  it('does not soft-lock the opening on any seed', () => {
    // Pen + crate cost more than the starting coins: the player must still be able to earn.
    for (const run of runs) {
      expect(run.samples[14].coins).toBeGreaterThan(0)
      expect(run.samples[14].penned).toBeGreaterThan(0)
    }
  })

  it('keeps growing (no stall), and no seed goes broke', () => {
    expect(median(across((r) => nw(r, 120) / nw(r, 60)))).toBeGreaterThan(1.05)
    expect(median(across((r) => nw(r, 240) / nw(r, 120)))).toBeGreaterThan(1.05)
    for (const run of runs) expect(notBroke(run)).toBe(true)
  })

  it('does not run away', () => {
    expect(median(across((r) => nw(r, 240) / nw(r, 60)))).toBeLessThan(6)
    expect(
      median(across((r) => r.final.incomePerMinute / r.samples[59].incomePerMinute))
    ).toBeLessThan(6)
  })

  it('leaves a profit margin over food costs, but not an absurd one', () => {
    const m = median(across(margin))
    expect(m).toBeGreaterThan(0.08)
    expect(m).toBeLessThan(0.75)
    for (const run of runs) expect(margin(run)).toBeGreaterThan(0)
  })

  it('does not starve or waste its animals', () => {
    for (const run of runs) expect(run.starvingShare).toBeLessThan(0.03)
    expect(median(across((r) => r.wastedShare))).toBeLessThan(0.15)
  })

  it('contracts make breeding worth it', () => {
    const ratios = GUARD_SEEDS.map((seed, i) => {
      const hands = runSim({ minutes: MINUTES, seed, policy: { breeds: false, contracts: false } })
      expect(runs[i].totals.earned.contracts ?? 0).toBeGreaterThan(0)
      return runs[i].final.netWorth / hands.final.netWorth
    })
    expect(median(ratios)).toBeGreaterThan(1.05)
    expect(median(ratios)).toBeLessThan(3)
  })

  it('survives a harsher market', () => {
    const orig = { ...MARKET }
    try {
      MARKET.DEMAND_DROP_PER_UNIT = orig.DEMAND_DROP_PER_UNIT * 1.3
      MARKET.DEMAND_RECOVERY_RATE = orig.DEMAND_RECOVERY_RATE * 0.75
      const harsh = GUARD_SEEDS.map((seed) => runSim({ minutes: MINUTES, seed }))
      expect(median(harsh.map((r) => nw(r, 240) / nw(r, 60)))).toBeGreaterThan(1.05)
      for (const run of harsh) {
        expect(margin(run)).toBeGreaterThan(0)
        expect(notBroke(run)).toBe(true)
      }
    } finally {
      Object.assign(MARKET, orig)
    }
  })

  it('does not depend on how the bot sells', () => {
    const drip = GUARD_SEEDS.map((seed) =>
      runSim({ minutes: MINUTES, seed, policy: { selling: 'drip' } })
    )
    expect(median(drip.map((r) => nw(r, 240) / nw(r, 60)))).toBeGreaterThan(1.05)
    expect(median(drip.map(margin))).toBeGreaterThan(0.08)
    for (const run of drip) expect(notBroke(run)).toBe(true)
  })

  it('breeding climbs: bred creatures end rarer than the founders', () => {
    const results = GUARD_SEEDS.map(climb)
    for (const r of results) {
      expect(r.bred).toBeGreaterThan(5)
      expect(r.climb).toBeGreaterThan(0)
    }
    expect(median(results.map((r) => r.climb))).toBeGreaterThan(0.1)
  })
})
