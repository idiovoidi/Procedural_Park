import { GAME_CONFIG } from '@core/constants'
import { describe, expect, it } from 'vitest'
import { runSim } from '../balance/sim'
import { PARK_TIERS } from './ParkTier'

/**
 * Pace of the park tiers, measured with the balance bot on the same seeds as the economy guard
 * rails. The bot plays faster than a person, so these are lower bounds on how quickly a player
 * climbs. See docs/BALANCE.md before changing a threshold in GAME_CONFIG.PARK_TIERS.
 */
const SEEDS = [GAME_CONFIG.WORLD_SEED, 1, 2, 3, 4]
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]

describe('park tier pace', () => {
  const runs = SEEDS.map((seed) => runSim({ minutes: 240, seed }))
  const minuteOf = (tier: string) => {
    const i = PARK_TIERS.findIndex((t) => t.id === tier)
    return runs.map((r) => r.tierMinutes[i] ?? Number.POSITIVE_INFINITY)
  }

  it('does not hand out Keeper straight away, but reaches it early on every seed', () => {
    for (const m of minuteOf('keeper')) {
      expect(m).toBeGreaterThanOrEqual(3)
      expect(m).toBeLessThanOrEqual(20)
    }
  })

  it('reaches Director within four hours on every seed', () => {
    for (const m of minuteOf('director')) expect(m).toBeLessThanOrEqual(240)
  })

  it('spaces the tiers out rather than stacking them', () => {
    const keeper = median(minuteOf('keeper'))
    const curator = median(minuteOf('curator'))
    const director = median(minuteOf('director'))
    expect(curator).toBeGreaterThan(keeper)
    expect(director).toBeGreaterThan(curator + 5)
  })

  it('keeps Legend a long-term goal that a good run still reaches', () => {
    const legend = minuteOf('legend')
    expect(Math.min(...legend)).toBeGreaterThanOrEqual(60)
    expect(median(legend)).toBeLessThanOrEqual(240)
  })
}, 300000)
