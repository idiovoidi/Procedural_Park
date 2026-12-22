/**
 * Cost labels and stock warnings for build pieces that cost materials as well as coins
 * (Building materials 2). Pure functions, so the build bar, the aim status line and the market
 * all word costs the same way.
 */

import type { ResourceType } from '@systems/economy'
import { describeMaterials, type Materials } from './BuildController'

/** "🪙 20", "🪙 20 + 2 fibre", or "" for a tool with no price (the remove tool). */
export function costLabel(coins: number | null, materials?: Materials): string {
  const parts: string[] = []
  if (coins !== null) parts.push(`🪙 ${coins}`)
  const extra = materials ? describeMaterials(materials) : ''
  if (extra) parts.push(extra)
  return parts.join(' + ')
}

/**
 * How many units of `type` the piece in hand still needs after selling `units` of the
 * `owned` stock, or 0 when the sale leaves enough (or the piece doesn't use that resource).
 * Only a sale that turns enough into not enough counts: if the stock was already short,
 * selling it is no new loss to warn about.
 */
export function shortAfterSale(
  materials: Materials | undefined,
  type: ResourceType,
  owned: number,
  units: number
): number {
  const need = materials?.[type] ?? 0
  if (need <= 0 || owned < need) return 0
  const left = owned - Math.max(0, Math.min(units, owned))
  return left < need ? need - left : 0
}
