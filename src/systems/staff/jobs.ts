/**
 * The care jobs (GDD 8, tier 5)
 * What each job is, and the numbers that grow with an employee's level. Pure lookups on
 * `GAME_CONFIG.ECONOMY.STAFF`, shared by the staff system, the panel and the balance bot.
 */

import { GAME_CONFIG } from '@core/constants'
import type { Genome } from '@systems/creatures/genome'

const S = GAME_CONFIG.ECONOMY.STAFF

export type Job = keyof typeof S.JOBS
export type Archetype = Genome['archetype']

/** In the order they open. */
export const JOBS = Object.keys(S.JOBS) as Job[]

/** The park-tier feature (`GAME_CONFIG.TIER_UNLOCKS`) that opens hiring for each job. */
export const JOB_FEATURE = { keeper: 'keepers', groomer: 'groomers', vet: 'vets' } as const

export const isJob = (value: unknown): value is Job => JOBS.includes(value as Job)

/** Coins to hire someone for a job that `already` people in the park do. */
export function hireCost(job: Job, already: number): number {
  return tidy(S.JOBS[job].HIRE_COST * S.HIRE_GROWTH ** already)
}

/** Coins per feeding cycle. */
export function wageOf(job: Job, level: number): number {
  return Math.round(S.JOBS[job].WAGE * (1 + S.WAGE_PER_LEVEL * (level - 1)))
}

/** Cycles of practice needed before a level's training. */
export function practiceNeeded(level: number): number {
  return Math.round(S.PRACTICE_BASE * S.PRACTICE_GROWTH ** (level - 1))
}

/** Coins to train from `level` to the next. */
export function trainCost(job: Job, level: number): number {
  return tidy(S.JOBS[job].HIRE_COST * S.TRAIN_COST_SHARE * S.TRAIN_COST_GROWTH ** (level - 1))
}

/** The highest level a park of this tier (index into `PARK_TIERS`) can train to. */
export function levelCap(tierIndex: number): number {
  const caps: readonly number[] = S.LEVEL_CAP_BY_TIER
  return caps[Math.min(caps.length - 1, Math.max(0, tierIndex))]
}

/** How many pens fit on one person's round. */
export function roundSize(level: number): number {
  return 1 + Math.floor(level / S.LEVELS_PER_EXTRA_PEN)
}

/** Share of the store price a keeper saves (0..1); it nears, but never reaches, all of it. */
export function keeperSaving(level: number): number {
  return 1 - 1 / (1 + S.KEEPER_SAVING_PER_LEVEL * (level - 1))
}

/** How much more goods from groomed creatures sell for (0.08 = 8%). */
export function groomBonus(level: number): number {
  return S.GROOM_PRICE_BONUS + S.GROOM_PRICE_PER_LEVEL * (level - 1)
}

/** How much more a creature under a vet sells and fills contracts for. */
export function vetValueBonus(level: number): number {
  return S.VET_VALUE_BONUS + S.VET_VALUE_PER_LEVEL * (level - 1)
}

/** Extra growing the young do under a vet (0.5 = half again as fast). */
export function vetGrowthBonus(level: number): number {
  return Math.min(S.VET_GROWTH_MAX, S.VET_GROWTH_BONUS + S.VET_GROWTH_PER_LEVEL * (level - 1))
}

/** Prices read better round: to 5 coins, or two figures once they are long. */
function tidy(coins: number): number {
  const step = coins < 1000 ? 5 : 10 ** (Math.floor(Math.log10(coins)) - 1)
  return Math.round(coins / step) * step
}
