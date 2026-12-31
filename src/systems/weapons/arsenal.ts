import { FIRST_WEAPON, WEAPON_IDS, WEAPONS, type WeaponId } from '@core/constants/weapon-config'

export interface ArsenalSnapshot {
  version: 1
  owned: string[]
  /** Genome seeds of wild creatures that died, and the economy tick another one turns up. */
  gone: Array<[seed: number, until: number]>
}

/**
 * What outlives a visit: the weapons the player owns, and which wild creatures they killed. The
 * only part of the weapons that loads with the game, because saves need it at once.
 */
export class Arsenal {
  private readonly owned = new Set<WeaponId>([FIRST_WEAPON])
  private readonly gone = new Map<number, number>()

  public has(id: WeaponId): boolean {
    return this.owned.has(id)
  }

  public add(id: WeaponId): void {
    this.owned.add(id)
  }

  /** In the order of the kit bar. */
  public list(): WeaponId[] {
    return WEAPON_IDS.filter((id) => this.owned.has(id))
  }

  /** A wild creature died at economy tick `now`. */
  public lose(seed: number, now: number): void {
    this.gone.set(seed, now + WEAPONS.DEATH.GONE_TICKS)
  }

  /** Whether the creature with this seed is dead and nothing has taken its place yet. */
  public isGone(seed: number, now: number): boolean {
    const until = this.gone.get(seed)
    if (until === undefined) return false
    if (now < until) return true
    this.gone.delete(seed)
    return false
  }

  public serialize(): ArsenalSnapshot {
    return { version: 1, owned: this.list(), gone: [...this.gone] }
  }

  /** Bad entries are left out one by one. False (and as new) if there was nothing usable. */
  public restore(data: unknown): boolean {
    this.owned.clear()
    this.owned.add(FIRST_WEAPON)
    this.gone.clear()
    const { version, owned, gone } = (data ?? {}) as Partial<Record<keyof ArsenalSnapshot, unknown>>
    if (version !== 1 || !Array.isArray(owned)) return false
    for (const id of WEAPON_IDS) if (owned.includes(id)) this.owned.add(id)
    for (const entry of Array.isArray(gone) ? gone : []) {
      const [seed, until] = Array.isArray(entry) ? entry : []
      if (Number.isFinite(seed) && Number.isFinite(until)) this.gone.set(seed, until)
    }
    return true
  }
}
