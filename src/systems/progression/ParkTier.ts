/**
 * Park tier
 * How far the park has come (GDD 15.1): Settler, Keeper, Curator, Director, Legend. A tier is
 * reached once the park meets all of its thresholds (net worth, species owned, pens built, in
 * `GAME_CONFIG.PARK_TIERS`), and a tier once reached is never lost, so selling creatures to fund
 * a big build never knocks a player back down.
 *
 * This slice only tracks and shows the tier; nothing is gated by it yet.
 */

import { GAME_CONFIG } from '@core/constants'

export type ParkTierDef = (typeof GAME_CONFIG.PARK_TIERS)[number]
export type ParkTierId = ParkTierDef['id']

/** What the tier is worked out from. */
export interface ParkStats {
  /** Coins plus what every owned creature would sell for. */
  netWorth: number
  /** Species the player has owned at some point. */
  species: number
  /** Closed pens on the hub. */
  pens: number
}

export interface ParkTierSnapshot {
  version: 1
  /** Index into `GAME_CONFIG.PARK_TIERS` of the highest tier reached. */
  reached: number
}

/** Called once each time the tier rises, with the new tier and the one before it. */
export type ParkTierListener = (tier: ParkTierDef, previous: ParkTierDef) => void

export const PARK_TIERS: readonly ParkTierDef[] = GAME_CONFIG.PARK_TIERS

/** Index of the highest tier these stats meet in full. */
export function tierFor(stats: ParkStats): number {
  let index = 0
  for (let i = 1; i < PARK_TIERS.length; i++) {
    const t = PARK_TIERS[i]
    if (stats.netWorth >= t.netWorth && stats.species >= t.species && stats.pens >= t.pens) {
      index = i
    } else {
      break // tiers are climbed in order: missing one stops the climb
    }
  }
  return index
}

export class ParkTierTracker {
  private reached = 0
  private listeners = new Set<ParkTierListener>()

  public getTier(): ParkTierDef {
    return PARK_TIERS[this.reached]
  }

  public getIndex(): number {
    return this.reached
  }

  /** The next tier up, or null at the top. */
  public getNext(): ParkTierDef | null {
    return PARK_TIERS[this.reached + 1] ?? null
  }

  /**
   * Work the tier out from the park as it is now. Only ever rises. Returns the new tier when it
   * rose, else null.
   */
  public update(stats: ParkStats): ParkTierDef | null {
    const index = tierFor(stats)
    if (index <= this.reached) return null
    const previous = this.getTier()
    this.reached = index
    const tier = this.getTier()
    for (const listener of this.listeners) listener(tier, previous)
    return tier
  }

  public onChange(listener: ParkTierListener): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  public serialize(): ParkTierSnapshot {
    return { version: 1, reached: this.reached }
  }

  /** Restore a saved tier. Bad data is refused (returns false) and leaves the tracker as it was. */
  public restore(data: unknown): boolean {
    if (typeof data !== 'object' || data === null) return false
    const snap = data as Partial<ParkTierSnapshot>
    if (snap.version !== 1) return false
    const reached = snap.reached
    if (typeof reached !== 'number' || !Number.isInteger(reached)) return false
    if (reached < 0 || reached >= PARK_TIERS.length) return false
    this.reached = reached
    return true
  }

  /** Back to Settler (a new game). */
  public reset(): void {
    this.reached = 0
  }
}

/** What the next tier needs, for a tooltip. Null means the park is at the top. */
export function parkTierHint(next: ParkTierDef | null): string {
  if (!next) return 'Legend: the top park tier'
  const coins = next.netWorth.toLocaleString('en-US')
  return `Next: ${next.name} at ${coins} net worth, ${next.species} species and ${next.pens} pens. Click for progress.`
}

/** One threshold of the next tier and how far the park has got toward it. */
export interface TierProgressRow {
  label: string
  have: number
  need: number
}

export interface TierProgress {
  tier: ParkTierDef
  /** Null at the top tier. */
  next: ParkTierDef | null
  /** One row per threshold of the next tier (empty at the top). */
  rows: TierProgressRow[]
}

/** What the next tier above `reached` needs, set against the park's numbers now. */
export function tierProgress(stats: ParkStats, reached: number): TierProgress {
  const tier = PARK_TIERS[Math.max(0, Math.min(reached, PARK_TIERS.length - 1))]
  const next = PARK_TIERS[PARK_TIERS.indexOf(tier) + 1] ?? null
  const rows: TierProgressRow[] = next
    ? [
        { label: 'Net worth', have: Math.floor(stats.netWorth), need: next.netWorth },
        { label: 'Species owned', have: stats.species, need: next.species },
        { label: 'Pens built', have: stats.pens, need: next.pens },
      ]
    : []
  return { tier, next, rows }
}
