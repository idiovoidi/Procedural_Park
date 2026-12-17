/**
 * Tier unlocks (GDD 15.1, roadmap "Park tiers 3")
 * What each park tier opens: the expedition maps (each map's `unlock.tier`) and the features in
 * `GAME_CONFIG.TIER_UNLOCKS`. Only new purchases are gated. A keeper already hired, a silo
 * already built or a map already unlocked stays usable whatever the save's tier.
 *
 * Pure lookups on the config: the systems that do the buying take a small `lock` callback built
 * from `tierLockReason`, so they never depend on the tier tracker.
 */

import { GAME_CONFIG } from '@core/constants'

export type TierFeature = keyof typeof GAME_CONFIG.TIER_UNLOCKS

const TIERS = GAME_CONFIG.PARK_TIERS
const FEATURES = GAME_CONFIG.TIER_UNLOCKS

/** Index into `PARK_TIERS` of a tier id. An unknown id counts as the first tier (no gate). */
export function tierIndexOf(id: string): number {
  const i = TIERS.findIndex((t) => t.id === id)
  return i < 0 ? 0 : i
}

/** The tier index a feature opens at. */
export function featureTierIndex(feature: TierFeature): number {
  return tierIndexOf(FEATURES[feature].tier)
}

/** Whether a park that has reached tier index `reached` may use a feature. */
export function isFeatureUnlocked(feature: TierFeature, reached: number): boolean {
  return reached >= featureTierIndex(feature)
}

/** Plain words for a tier gate: "Opens at the Curator park tier". */
export function tierGateReason(tierId: string): string {
  return `Opens at the ${TIERS[tierIndexOf(tierId)].name} park tier`
}

/** Why a feature can't be used yet, or null once the park's tier has opened it. */
export function tierLockReason(feature: TierFeature, reached: number): string | null {
  return isFeatureUnlocked(feature, reached) ? null : tierGateReason(FEATURES[feature].tier)
}

/** What reaching tier index `index` opens, in plain words, maps first. Empty for Settler. */
export function unlocksAt(index: number): string[] {
  if (index <= 0) return []
  const maps = GAME_CONFIG.MAPS.EXPEDITIONS.filter((m) => tierIndexOf(m.unlock.tier) === index).map(
    (m) => `The ${m.name} map`
  )
  const features = (Object.keys(FEATURES) as TierFeature[])
    .filter((f) => featureTierIndex(f) === index)
    .map((f) => FEATURES[f].label)
  return [...maps, ...features]
}

/** What climbing from tier index `from` to `to` opens, in tier order (a jump can skip tiers). */
export function unlocksBetween(from: number, to: number): string[] {
  const out: string[] = []
  for (let i = Math.max(0, from) + 1; i <= to; i++) out.push(...unlocksAt(i))
  return out
}
