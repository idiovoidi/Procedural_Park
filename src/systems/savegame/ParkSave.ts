/**
 * ParkSave
 * Captures and restores the whole ranch: coins, food, the economy clock, roster, hub grid,
 * troughs, bins, resources, market demand and which wild creatures have been crated.
 *
 * It rides inside the existing world save (`WorldState.park`) so slots, export/import and
 * localStorage handling are reused. Nothing here touches the DOM or WebGL, so it can be
 * tested by round-tripping real systems.
 *
 * Restoring is defensive: each section is restored independently, so one corrupt section
 * loses only itself rather than the whole park. After a restore the economy "catches up"
 * for the time the player was away, up to the offline cap (GDD 13.2).
 */

import { GAME_CONFIG } from '@core/constants'
import type { ArenaSnapshot, ArenaSystem } from '@systems/arena'
import type { BreedingSnapshot, BreedingSystem } from '@systems/breeding'
import type { CareSnapshot, CareSystem } from '@systems/care'
import type { Codex, CodexSnapshot } from '@systems/codex'
import type { ContractBoard, ContractSnapshot } from '@systems/contracts'
import type { CurrencyManager } from '@systems/currency'
import type { SimClock, SimClockState } from '@systems/economy'
import type { FoodManager } from '@systems/food'
import { buildZoneFootprint } from '@systems/layout/park-sites'
import type { MapManager, MapSnapshot } from '@systems/maps'
import type { AutoSeller, AutoSellSnapshot, MarketSnapshot, MarketSystem } from '@systems/market'
import type { PenGrid, PenGridSnapshot } from '@systems/park'
import type { PhotoPay, PhotoPaySnapshot } from '@systems/photo'
import type {
  ProductionSnapshot,
  ProductionSystem,
  ResourceInventory,
  ResourceInventorySnapshot,
} from '@systems/production'
import {
  type ParkTierSnapshot,
  type ParkTierTracker,
  readParkStats,
  tierFor,
} from '@systems/progression'
import type { Roster, RosterSnapshot } from '@systems/roster'
import type {
  AssistantSnapshot,
  BreedersAssistant,
  StaffSnapshot,
  StaffSystem,
} from '@systems/staff'
import type { Railway, RailwaySnapshot } from '@systems/track'
import type { Arsenal, ArsenalSnapshot } from '@systems/weapons/arsenal'

export const PARK_SAVE_VERSION = 1

/** The live systems a save is read from and restored into. */
export interface ParkTargets {
  clock: SimClock
  roster: Roster
  grid: PenGrid
  care: CareSystem
  codex: Codex
  breeding: BreedingSystem
  production: ProductionSystem
  resources: ResourceInventory
  market: MarketSystem
  contracts?: ContractBoard
  autoSell?: AutoSeller
  maps?: MapManager
  /** The world whose creatures evolve: it knows how to read its own save. */
  kinlands?: { serialize(): unknown; restore(data: unknown): boolean }
  arena?: ArenaSystem
  staff?: StaffSystem
  assistant?: BreedersAssistant
  tier?: ParkTierTracker
  photoPay?: PhotoPay
  railway?: Railway
  arsenal?: Arsenal
  currency: CurrencyManager
  food: FoodManager
}

export interface ParkSave {
  version: typeof PARK_SAVE_VERSION
  /** Wall-clock time of the save (ms since epoch), used to work out time spent away. */
  savedAt: number
  coins: number
  food: Array<{ id: string; quantity: number }>
  clock: SimClockState
  roster: RosterSnapshot
  grid: PenGridSnapshot
  care: CareSnapshot
  /** Eggs in progress, parent cooldowns and known species. Absent in older saves. */
  breeding?: BreedingSnapshot
  /** Species met. Absent in older saves, where it is rebuilt from the roster. */
  codex?: CodexSnapshot
  production: ProductionSnapshot
  resources: ResourceInventorySnapshot
  market: MarketSnapshot
  /** Open contracts. Absent in older saves (the board then starts fresh). */
  contracts?: ContractSnapshot
  /** Auto-sell price floor. Absent in older saves. */
  autoSell?: AutoSellSnapshot
  /** Unlocked expeditions. Absent in older saves. */
  maps?: MapSnapshot
  /** The Kinlands, once opened. Absent in older saves, where they begin when first visited. */
  kinlands?: unknown
  /** Arena ladder progress. Absent in older saves. */
  arena?: ArenaSnapshot
  /** Keepers. Absent in older saves. */
  staff?: StaffSnapshot
  /** Breeders' assistants and their targets. Absent in older saves. */
  assistant?: AssistantSnapshot
  /** Highest park tier reached. Absent in older saves, where it is worked out from the park. */
  tier?: ParkTierSnapshot
  /** What each wild creature's photos have paid today. Absent in older saves. */
  photoPay?: PhotoPaySnapshot
  /** The park's one track. Absent in older saves, which get one round the land they own. */
  railway?: RailwaySnapshot
  /** Weapons owned, and wild creatures that died. Absent in older saves. */
  arsenal?: ArsenalSnapshot
  /** Genome seeds of wild creatures that have been crated, so they don't respawn. */
  capturedSeeds: number[]
}

export type ParkSection =
  | 'coins'
  | 'food'
  | 'roster'
  | 'grid'
  | 'care'
  | 'breeding'
  | 'codex'
  | 'production'
  | 'resources'
  | 'market'
  | 'contracts'
  | 'autosell'
  | 'maps'
  | 'kinlands'
  | 'arena'
  | 'staff'
  | 'assistant'
  | 'tier'
  | 'photoPay'
  | 'railway'
  | 'arsenal'
  | 'clock'
  | 'captured'

export interface ParkRestoreResult {
  /** False when the data was not a usable park save at all (nothing was changed). */
  ok: boolean
  restored: ParkSection[]
  failed: ParkSection[]
  /** Economy ticks simulated to cover the time spent away. */
  offlineTicks: number
  /** Seconds the player was away, before the cap. */
  awaySeconds: number
  capturedSeeds: number[]
}

const MAX_FOOD_STACK = 9999

export function capturePark(
  t: ParkTargets,
  capturedSeeds: Iterable<number>,
  now: number = Date.now()
): ParkSave {
  return {
    version: PARK_SAVE_VERSION,
    savedAt: now,
    coins: t.currency.getBalance(),
    food: t.food.getInventory().map((item) => ({ id: item.id, quantity: item.quantity })),
    clock: t.clock.getState(),
    roster: t.roster.serialize(),
    grid: t.grid.serialize(),
    care: t.care.serialize(),
    breeding: t.breeding.serialize(),
    codex: t.codex.serialize(),
    production: t.production.serialize(),
    resources: t.resources.serialize(),
    market: t.market.serialize(),
    contracts: t.contracts?.serialize(),
    autoSell: t.autoSell?.serialize(),
    maps: t.maps?.serialize(),
    kinlands: t.kinlands?.serialize(),
    arena: t.arena?.serialize(),
    staff: t.staff?.serialize(),
    assistant: t.assistant?.serialize(),
    tier: t.tier?.serialize(),
    photoPay: t.photoPay?.serialize(),
    railway: t.railway?.serialize(),
    arsenal: t.arsenal?.serialize(),
    capturedSeeds: [...capturedSeeds],
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Restore a park from saved data. Returns what was restored and how many economy ticks were
 * simulated for the time the player was away.
 */
export function restorePark(
  t: ParkTargets,
  data: unknown,
  now: number = Date.now()
): ParkRestoreResult {
  const result: ParkRestoreResult = {
    ok: false,
    restored: [],
    failed: [],
    offlineTicks: 0,
    awaySeconds: 0,
    capturedSeeds: [],
  }
  if (!isRecord(data) || data.version !== PARK_SAVE_VERSION) return result
  result.ok = true

  const section = (name: ParkSection, run: () => boolean) => {
    try {
      if (run()) result.restored.push(name)
      else result.failed.push(name)
    } catch {
      result.failed.push(name)
    }
  }

  section('coins', () => {
    const coins = data.coins
    if (typeof coins !== 'number' || !Number.isFinite(coins) || coins < 0) return false
    t.currency.setBalance(Math.floor(coins))
    return true
  })

  section('food', () => {
    if (!Array.isArray(data.food)) return false
    t.food.clear()
    for (const entry of data.food) {
      if (!isRecord(entry) || typeof entry.id !== 'string') continue
      const qty = entry.quantity
      if (typeof qty === 'number' && Number.isInteger(qty) && qty > 0) {
        t.food.addFood(entry.id, Math.min(qty, MAX_FOOD_STACK))
      }
    }
    return true
  })

  // Roster and grid first: care/production state refers to pen and creature ids.
  section('roster', () => t.roster.restore(data.roster).valid)
  section('grid', () => t.grid.restore(data.grid))
  // The railway keeps its shape; without a usable one, it goes round the land just restored.
  if (t.railway) {
    const railway = t.railway
    if (data.railway !== undefined) section('railway', () => railway.restore(data.railway))
    if (!result.restored.includes('railway')) {
      railway.layRound(buildZoneFootprint(t.grid.getBounds()))
    }
  }
  section('care', () => t.care.restore(data.care))
  // Older saves have no breeding section: that is not a failure, there is simply nothing to restore.
  if (data.breeding !== undefined) section('breeding', () => t.breeding.restore(data.breeding))
  // The codex: restore it, or for an older save learn the species from the restored roster.
  if (data.codex !== undefined) {
    section('codex', () => t.codex.restore(data.codex))
  } else {
    t.codex.restore({ version: 1, nextOrder: 1, entries: [] })
    t.codex.ingestRoster(t.roster)
  }
  section('production', () => t.production.restore(data.production))
  section('resources', () => t.resources.restore(data.resources))
  section('market', () => t.market.restore(data.market))
  if (data.staff !== undefined && t.staff) {
    const staff = t.staff
    section('staff', () => staff.restore(data.staff))
  }
  if (data.assistant !== undefined && t.assistant) {
    const assistant = t.assistant
    section('assistant', () => assistant.restore(data.assistant))
  }
  if (data.arena !== undefined && t.arena) {
    const arena = t.arena
    section('arena', () => arena.restore(data.arena))
  }
  if (data.maps !== undefined && t.maps) {
    const maps = t.maps
    section('maps', () => maps.restore(data.maps))
  }
  // After the maps, which say whether it is open, and before the clock, which makes it catch up
  if (t.kinlands) {
    const { kinlands } = t
    if (data.kinlands !== undefined) section('kinlands', () => kinlands.restore(data.kinlands))
    else kinlands.restore(undefined)
  }
  if (data.autoSell !== undefined && t.autoSell) {
    const seller = t.autoSell
    section('autosell', () => seller.restore(data.autoSell))
  }
  if (data.contracts !== undefined && t.contracts) {
    const board = t.contracts
    section('contracts', () => board.restore(data.contracts))
  }
  if (t.photoPay) {
    const pay = t.photoPay
    if (data.photoPay !== undefined) section('photoPay', () => pay.restore(data.photoPay))
    else pay.restore({ version: 1, day: 0, paid: [] })
  }

  // An older save has no weapons yet: back to what everyone starts with
  if (t.arsenal) {
    const arsenal = t.arsenal
    if (data.arsenal !== undefined) section('arsenal', () => arsenal.restore(data.arsenal))
    else arsenal.restore(null)
  }

  section('captured', () => {
    if (!Array.isArray(data.capturedSeeds)) return false
    result.capturedSeeds = data.capturedSeeds.filter(
      (seed): seed is number => typeof seed === 'number' && Number.isFinite(seed)
    )
    return true
  })

  // The clock last, so catching up drives every system that was just restored.
  section('clock', () => {
    const clock = data.clock as Partial<SimClockState> | undefined
    if (!isRecord(clock)) return false
    t.clock.restore(clock)
    t.breeding.syncTick(t.clock.getTick())

    const savedAt = data.savedAt
    if (typeof savedAt === 'number' && Number.isFinite(savedAt) && now > savedAt) {
      result.awaySeconds = (now - savedAt) / 1000
      result.offlineTicks = t.clock.fastForward(result.awaySeconds)
    }
    return true
  })

  // The park tier after everything else, so an older save (or one saved before a threshold was
  // met) gets the tier the restored park has earned. Restored quietly: loading is not a promotion.
  if (t.tier) {
    const tracker = t.tier
    tracker.reset()
    if (data.tier !== undefined) section('tier', () => tracker.restore(data.tier))
    const earned = tierFor(readParkStats(t))
    if (earned > tracker.getIndex()) tracker.restore({ version: 1, reached: earned })
  }

  return result
}

/** Minutes the player was away, rounded, for a "welcome back" message. */
export function awayMinutes(result: Pick<ParkRestoreResult, 'awaySeconds'>): number {
  const cap = GAME_CONFIG.ECONOMY.OFFLINE_CAP_SECONDS
  return Math.round(Math.min(result.awaySeconds, cap) / 60)
}
