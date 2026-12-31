/**
 * Stocking a pen with food
 * `stockPen` is the player's Stock action: food its residents eat well goes from the bag into
 * the pen (troughs first, then hoppers), best match first. `keepStocked` is a keeper's round: a
 * mix that feeds everyone living there, from the bag and then from the store.
 */

import { GAME_CONFIG } from '@core/constants'
import { getCreatureEconomyProfile, getFoodPerCycle } from '@systems/economy'
import type { OwnedCreature } from '@systems/roster'
import type { CareSystem } from './CareSystem'

/** The player's Stock action uses foods a resident digests at least this well. */
export const STOCK_MIN_EFFICIENCY = 0.5
/** A keeper buys whatever feeds a resident cheapest, down to the worst match it will eat. */
const KEEPER_MIN_EFFICIENCY = GAME_CONFIG.ECONOMY.CARE.MIN_TROUGH_EFFICIENCY
/** A keeper aims to leave this many cycles of food in the pen. */
export const BUY_CYCLES_AHEAD = 10

/** A pen should hold food for at least this many cycles. */
const LEAST_CYCLES_HELD = 3

export interface FoodBag {
  getInventory(): Array<{ id: string; quantity: number }>
  removeFood(foodId: string, quantity: number): boolean
  /** Take food back. Left out, food cleared from a pen is gone. */
  addFood?(foodId: string, quantity: number): boolean
}

export interface StoreShelf {
  /** Price of one serving, or undefined if the store does not sell it. */
  priceOf(foodId: string): number | undefined
  /** Pay for servings; false if the player cannot afford them. */
  pay(coins: number): boolean
}

export interface StockResult {
  /** Servings taken from the bag, by food. */
  fromBag: Record<string, number>
  /** Servings bought at the store, by food. */
  bought: Record<string, number>
  coinsSpent: number
}

type Resident = Pick<OwnedCreature, 'genome'>

/** The foods a creature eats well, or its best one if none suits it that well, best first. */
function goodFoods({ genome }: Resident, least: number) {
  const { diet } = getCreatureEconomyProfile(genome)
  const good = diet.filter((d) => d.efficiency >= least)
  return good.length > 0 ? good : diet.slice(0, 1)
}

/** Foods the pen's residents eat well, best first. */
export function wantedFoods(
  residents: ReadonlyArray<Resident>,
  least = STOCK_MIN_EFFICIENCY
): string[] {
  const wanted = new Map<string, number>()
  for (const c of residents) {
    for (const d of goodFoods(c, least)) {
      wanted.set(d.foodId, Math.max(wanted.get(d.foodId) ?? 0, d.efficiency))
    }
  }
  return [...wanted].sort((a, b) => b[1] - a[1]).map(([id]) => id)
}

export function stockPen(
  care: CareSystem,
  residents: ReadonlyArray<Resident>,
  penId: string,
  bag: FoodBag
): StockResult {
  const result: StockResult = { fromBag: {}, bought: {}, coinsSpent: 0 }
  if (residents.length === 0 || care.getTroughCapacity(penId) === 0) return result
  for (const foodId of wantedFoods(residents)) {
    fromBag(care, penId, bag, foodId, Number.POSITIVE_INFINITY, result)
  }
  return result
}

/**
 * Keep a pen stocked for the next few cycles. Each resident gets a food that suits it: one
 * that is in the bag, else the one that feeds it cheapest from the store. When the pen can't hold it
 * all, every food gets the same share of the room, and what is over its share (or what nobody
 * living there will eat, left by past residents) goes back in the bag: one food filling the
 * trough would leave the others hungry beside it.
 */
export function keepStocked(
  care: CareSystem,
  residents: ReadonlyArray<Resident>,
  penId: string,
  bag: FoodBag,
  shelf: StoreShelf
): StockResult {
  const result: StockResult = { fromBag: {}, bought: {}, coinsSpent: 0 }
  const capacity = care.getTroughCapacity(penId) + care.getHopperCapacity(penId)
  if (residents.length === 0 || care.getTroughCapacity(penId) === 0) return result

  const have = (id: string) =>
    (care.getTroughFood(penId)[id] ?? 0) + (care.getHopperFood(penId)[id] ?? 0)
  const sum = (list: Map<string, number>) => [...list.values()].reduce((a, b) => a + b, 0)
  const owned = new Map(bag.getInventory().map((i) => [i.id, Math.floor(i.quantity)]))
  for (const id of stored(care, penId)) owned.set(id, (owned.get(id) ?? 0) + have(id))
  let target = shoppingList(residents, owned, shelf, KEEPER_MIN_EFFICIENCY)
  // A poor match takes many servings: in a pen too small to hold them, buy better food instead.
  if ((sum(target) / BUY_CYCLES_AHEAD) * LEAST_CYCLES_HELD > capacity) {
    target = shoppingList(residents, owned, shelf, STOCK_MIN_EFFICIENCY)
  }
  const total = sum(target)
  const share = Math.min(1, capacity / Math.max(1, total))
  for (const [id, need] of target) target.set(id, need * share)

  const wanted = new Set(wantedFoods(residents, KEEPER_MIN_EFFICIENCY))
  const missing = [...target].reduce((n, [id, need]) => n + Math.max(0, need - have(id)), 0)
  let short = missing - roomFor(care, penId)
  for (const id of new Set([...stored(care, penId), ...target.keys()])) {
    const over = have(id) - (target.get(id) ?? 0)
    const surplus = wanted.has(id) ? Math.min(over, short) : over
    if (surplus < 1) continue
    const taken = Math.floor(care.takeOut(penId, id, Math.floor(surplus)))
    if (taken > 0) bag.addFood?.(id, taken)
    short -= taken
  }

  for (const [id, need] of target) {
    fromBag(care, penId, bag, id, need - have(id), result)
    const price = shelf.priceOf(id)
    if (price === undefined) continue
    let qty = Math.floor(Math.min(need - have(id), roomFor(care, penId)))
    // Short of coins: as much as they stretch to.
    while (qty > 0 && !shelf.pay(qty * price)) qty = Math.floor(qty / 2)
    if (qty <= 0) continue
    result.bought[id] = care.stock(penId, id, qty)
    result.coinsSpent += qty * price
  }
  // No coins for all of that: whatever is in the bag that they will eat at all.
  if (care.getTroughTotal(penId) < 1) {
    for (const id of wanted) fromBag(care, penId, bag, id, Infinity, result)
  }
  return result
}

/**
 * Servings of each food the residents will eat over the next few cycles, choosing for each the
 * one that costs least. Food that already lies in the pen or the bag is free, but only when there
 * is enough of it (a few leftovers must not talk a keeper into buying more of something dear) and
 * once those it is bought for have had theirs: one creature's fish is no gift to its neighbour.
 */
function shoppingList(
  residents: ReadonlyArray<Resident>,
  owned: ReadonlyMap<string, number>,
  shelf: StoreShelf,
  least: number
): Map<string, number> {
  const meals = residents.map((c) => {
    const options = goodFoods(c, least).map((d) => {
      const servings = getFoodPerCycle(c.genome, d.efficiency) * BUY_CYCLES_AHEAD
      return { id: d.foodId, servings, cost: servings * (shelf.priceOf(d.foodId) ?? Infinity) }
    })
    const [staple] = [...options].sort((a, b) => a.cost - b.cost || a.servings - b.servings)
    return { options, staple }
  })
  const free = new Map(owned)
  const take = (id: string, servings: number) => free.set(id, (free.get(id) ?? 0) - servings)
  for (const { staple } of meals) take(staple.id, staple.servings)

  const list = new Map<string, number>()
  for (const { options, staple } of meals) {
    // Its own staple if there is enough of that for everyone, else a food there is plenty of
    const spare = options.filter((o) => (free.get(o.id) ?? 0) >= o.servings)
    const meal = (free.get(staple.id) ?? 0) >= 0 ? staple : (spare[0] ?? staple)
    if (meal !== staple) {
      take(meal.id, meal.servings)
      take(staple.id, -staple.servings)
    }
    list.set(meal.id, (list.get(meal.id) ?? 0) + meal.servings)
  }
  return list
}

/** Move up to `most` whole servings of a food from the bag into the pen. */
function fromBag(
  care: CareSystem,
  penId: string,
  bag: FoodBag,
  foodId: string,
  most: number,
  result: StockResult
): void {
  const item = bag.getInventory().find((i) => i.id === foodId)
  if (!item) return
  // Whole servings only: the bag never ends up with fractions of a serving.
  const qty = Math.floor(Math.min(item.quantity, most, roomFor(care, penId)))
  if (qty <= 0) return
  const accepted = care.stock(penId, foodId, qty)
  if (accepted > 0 && bag.removeFood(foodId, accepted)) result.fromBag[foodId] = accepted
}

/** Servings the pen can still take (troughs plus hoppers). */
const roomFor = (care: CareSystem, penId: string): number =>
  care.getTroughCapacity(penId) +
  care.getHopperCapacity(penId) -
  care.getTroughTotal(penId) -
  care.getHopperTotal(penId)

/** The foods lying in the pen now. */
const stored = (care: CareSystem, penId: string): string[] => [
  ...Object.keys(care.getTroughFood(penId)),
  ...Object.keys(care.getHopperFood(penId)),
]
