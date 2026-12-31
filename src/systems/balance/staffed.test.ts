import { describe, expect, it } from 'vitest'
import { runSim, type SimReport } from './sim'

/**
 * Guard rails for employees, the coins' way out late in the game: a park that hires and trains
 * must do better than one that doesn't, without the numbers running away. Judged on the median of
 * several seeds, like balance.test.ts. See docs/BALANCE.md ("Employees").
 */
const HOURS = 8
const SEEDS = [1, 2, 3, 4, 5]

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]
/** Profit made from one hour to another. */
const profit = (r: SimReport, from: number, to: number) =>
  r.samples[to * 60 - 1].profit - (r.samples[from * 60 - 1]?.profit ?? 0)

describe('a park with employees', () => {
  const play = (staff: boolean) =>
    SEEDS.map((seed) => runSim({ minutes: HOURS * 60, seed, policy: { staff } }))
  const staffed = play(true)
  const alone = play(false)

  it('earns clearly more than one without', () => {
    const gain = staffed.map((r, i) => profit(r, 0, HOURS) / profit(alone[i], 0, HOURS))
    expect(median(gain)).toBeGreaterThan(1.5)
  })

  it('keeps growing, and does not run away', () => {
    const growth = median(staffed.map((r) => profit(r, 6, 8) / profit(r, 2, 4)))
    expect(growth).toBeGreaterThan(1.05)
    expect(growth).toBeLessThan(5)
  })

  it('starves nobody and never goes broke', () => {
    for (const r of staffed) {
      expect(r.starvingShare).toBeLessThan(0.03)
      expect(r.final.coins).toBeGreaterThan(0)
    }
  })

  it('keeps giving coins somewhere to go', () => {
    const last = (r: SimReport) => r.actions.hires + r.actions.trainings
    expect(median(staffed.map(last))).toBeGreaterThan(20)
    for (const r of staffed) expect(r.final.coins).toBeLessThan(profit(r, 0, HOURS))
  })
})
