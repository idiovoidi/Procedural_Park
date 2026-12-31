/**
 * Map manager (GDD 10.1)
 * Which map the player is on, which expeditions are unlocked, and what it takes to unlock one.
 * The hub is always open. Unlocking is a one-off purchase that also needs enough species in
 * the codex and the map's park tier; travelling only needs the map to be unlocked. This class is
 * the rules: swapping the terrain and wild creatures on screen is done by whoever listens to
 * `onTravel`.
 */

import { GAME_CONFIG } from '@core/constants'
import { EXPEDITION_MAPS, getMapDef, HUB_ID, type MapDef } from './maps'

export interface UnlockContext {
  /** Species the player owns (the codex's owned count). */
  ownedSpecies: number
  /**
   * The park tier index reached (0 = Settler). Each map opens at the tier in its `unlock.tier`.
   * Left out, the tier gate is not checked (tests and tools that don't model tiers).
   */
  tier?: number
}

/** The tier index a map opens at, and the tier's name. */
function mapTier(def: MapDef): { index: number; name: string } {
  const index = GAME_CONFIG.PARK_TIERS.findIndex((t) => t.id === def.unlock.tier)
  return index < 0 ? { index: 0, name: '' } : { index, name: GAME_CONFIG.PARK_TIERS[index].name }
}

export interface MapWallet {
  canAfford(amount: number): boolean
  removeMoney(amount: number, reason?: string): boolean
}

export interface MapSnapshot {
  version: 1
  current: string
  unlocked: string[]
}

export type UnlockCheck = { ok: true } | { ok: false; reason: string }

type TravelListener = (mapId: string, previous: string) => void

export class MapManager {
  private current: string = HUB_ID
  private unlocked = new Set<string>()
  /** Founders crated on the current trip (reset by travelling). */
  private tripCrates = 0
  private travelListeners = new Set<TravelListener>()
  private changeListeners = new Set<() => void>()

  public getCurrentId(): string {
    return this.current
  }

  public isAtHub(): boolean {
    return this.current === HUB_ID
  }

  /** The map being visited, or undefined at the hub. */
  public getCurrentDef(): MapDef | undefined {
    return getMapDef(this.current)
  }

  public isUnlocked(id: string): boolean {
    return id === HUB_ID || this.unlocked.has(id)
  }

  public getMaps(): readonly MapDef[] {
    return EXPEDITION_MAPS
  }

  /** Whether another founder fits in the crates. There is no limit at the hub. */
  public canCrate(): boolean {
    return this.isAtHub() || this.tripCrates < GAME_CONFIG.MAPS.CRATE_CARRY_CAPACITY
  }

  public getTripCrates(): number {
    return this.tripCrates
  }

  /** Note a founder crated on this trip (a no-op at the hub). */
  public recordCrate(): void {
    if (!this.isAtHub()) this.tripCrates++
    this.notifyChange()
  }

  /** Whether the player may pay to unlock a map now, and if not, why. */
  public checkUnlock(id: string, wallet: MapWallet, ctx: UnlockContext): UnlockCheck {
    const def = getMapDef(id)
    if (!def) return { ok: false, reason: 'Unknown map' }
    if (this.isUnlocked(id)) return { ok: false, reason: 'Already unlocked' }
    const tier = mapTier(def)
    if (ctx.tier !== undefined && ctx.tier < tier.index) {
      return { ok: false, reason: `Opens at the ${tier.name} park tier` }
    }
    if (ctx.ownedSpecies < def.unlock.ownedSpecies) {
      return {
        ok: false,
        reason: `Needs ${def.unlock.ownedSpecies} species in your codex (you have ${ctx.ownedSpecies})`,
      }
    }
    if (!wallet.canAfford(def.unlock.coins)) {
      return { ok: false, reason: `Costs ${def.unlock.coins} coins` }
    }
    return { ok: true }
  }

  /** Everything a locked map asks for, each with whether it is met. */
  public getUnlockSteps(
    id: string,
    wallet: MapWallet,
    ctx: UnlockContext
  ): Array<{ label: string; done: boolean }> {
    const def = getMapDef(id)
    if (!def || this.isUnlocked(id)) return []
    const { coins, ownedSpecies } = def.unlock
    const tier = mapTier(def)
    const steps: Array<{ label: string; done: boolean }> = []
    if (tier.index > 0) {
      steps.push({ label: `${tier.name} park rank`, done: (ctx.tier ?? tier.index) >= tier.index })
    }
    if (ownedSpecies > 0) {
      const have = Math.min(ctx.ownedSpecies, ownedSpecies)
      steps.push({
        label: `${ownedSpecies} species owned (${have} so far)`,
        done: have >= ownedSpecies,
      })
    }
    if (coins > 0) {
      steps.push({ label: `🪙 ${coins.toLocaleString('en-US')}`, done: wallet.canAfford(coins) })
    }
    return steps
  }

  public unlock(id: string, wallet: MapWallet, ctx: UnlockContext): UnlockCheck {
    const check = this.checkUnlock(id, wallet, ctx)
    if (!check.ok) return check
    const def = getMapDef(id) as MapDef
    if (def.unlock.coins > 0 && !wallet.removeMoney(def.unlock.coins, `Unlocked ${def.name}`)) {
      return { ok: false, reason: `Costs ${def.unlock.coins} coins` }
    }
    this.unlocked.add(id)
    this.notifyChange()
    return { ok: true }
  }

  /** Go to a map (or back to the hub). Fails if it is unknown or locked. */
  public travel(id: string): boolean {
    if (id === this.current) return false
    if (id !== HUB_ID && !getMapDef(id)) return false
    if (!this.isUnlocked(id)) return false
    const previous = this.current
    this.current = id
    this.tripCrates = 0
    for (const listener of this.travelListeners) listener(id, previous)
    this.notifyChange()
    return true
  }

  public onTravel(listener: TravelListener): () => void {
    this.travelListeners.add(listener)
    return () => {
      this.travelListeners.delete(listener)
    }
  }

  public onChange(listener: () => void): () => void {
    this.changeListeners.add(listener)
    return () => {
      this.changeListeners.delete(listener)
    }
  }

  private notifyChange(): void {
    for (const listener of this.changeListeners) listener()
  }

  // ---- Save / load --------------------------------------------------------------------------

  /** The current map is not saved: a reload always starts at the hub. */
  public serialize(): MapSnapshot {
    return { version: 1, current: HUB_ID, unlocked: [...this.unlocked] }
  }

  public restore(snapshot: unknown): boolean {
    const s = snapshot as Partial<MapSnapshot> | null
    if (!s || s.version !== 1 || !Array.isArray(s.unlocked)) return false
    this.unlocked = new Set(
      s.unlocked.filter((id): id is string => typeof id === 'string' && Boolean(getMapDef(id)))
    )
    this.current = HUB_ID
    this.notifyChange()
    return true
  }
}
