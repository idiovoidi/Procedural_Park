/**
 * AwayPurse
 * What the park's employees pay from. While the player is here it is simply their wallet. While
 * they are away (the game closed, or asleep in a background tab) the team lives within the
 * park's means: it sells goods, just enough to cover food and wages, and leaves most of the
 * coins and goods the player had alone. So a park that earns its keep is still fed after days,
 * and one that doesn't still has coins to come back to.
 */

import { GAME_CONFIG } from '@core/constants'
import type { ResourceType } from '@systems/economy'
import { RESOURCE_TYPES } from '@systems/production'
import type { StaffWallet } from './StaffSystem'

const SHARE = GAME_CONFIG.ECONOMY.AWAY.STAFF_SHARE

interface Purse extends StaffWallet {
  getBalance(): number
  onBalanceChange(listener: (balance: number) => void): unknown
}

interface GoodsMarket {
  getUnitPrice(type: ResourceType): number
  sellResource(type: ResourceType, units: number): { coins: number } | null
}

interface GoodsStore {
  get(type: ResourceType): number
}

/** What came in and went out while the player was away, in coins. */
export interface AwayReport {
  earned: number
  food: number
  wages: number
}

export class AwayPurse implements StaffWallet {
  private readonly wallet: Purse
  private readonly market: GoodsMarket
  private readonly goods: GoodsStore
  private away = false
  private report: AwayReport = { earned: 0, food: 0, wages: 0 }
  /** Coins the player left, and how few the team may let them drop to. */
  private left = 0
  private floor = 0
  /** Units of each good the team leaves in the store. */
  private kept = new Map<ResourceType, number>()
  /** Coins the team's own sales have brought in. */
  private sold = 0
  private balance = 0

  constructor(wallet: Purse, market: GoodsMarket, goods: GoodsStore) {
    this.wallet = wallet
    this.market = market
    this.goods = goods
    wallet.onBalanceChange((balance) => {
      if (this.away) this.report.earned += Math.max(0, balance - this.balance)
      this.balance = balance
    })
  }

  /** The player has gone: from here on the team keeps to its share. */
  public leave(): void {
    this.away = true
    this.report = { earned: 0, food: 0, wages: 0 }
    this.balance = this.wallet.getBalance()
    this.left = this.balance
    this.floor = Math.ceil(this.balance * (1 - SHARE))
    this.sold = 0
    for (const type of RESOURCE_TYPES) {
      this.kept.set(type, Math.ceil(this.goods.get(type) * (1 - SHARE)))
    }
  }

  /** The player is back. */
  public back(): void {
    this.away = false
  }

  /** How the last time away went. */
  public getReport(): Readonly<AwayReport> {
    return this.report
  }

  public canAfford(amount: number): boolean {
    if (!this.away) return this.wallet.canAfford(amount)
    this.raise(amount)
    return this.wallet.getBalance() - amount >= this.floor
  }

  public removeMoney(amount: number, reason?: string): boolean {
    if (!this.canAfford(amount) || !this.wallet.removeMoney(amount, reason)) return false
    if (this.away) this.report[reason === 'Food' ? 'food' : 'wages'] += amount
    return true
  }

  /** Sell goods, the most plentiful first, so this bill doesn't come out of the player's coins. */
  private raise(amount: number): void {
    const short = () =>
      Math.min(
        this.report.food + this.report.wages + amount - this.sold,
        this.left + amount - this.wallet.getBalance()
      )
    const spare = (type: ResourceType) => this.goods.get(type) - (this.kept.get(type) ?? 0)
    const order = RESOURCE_TYPES.filter((t) => spare(t) > 0).sort((a, b) => spare(b) - spare(a))
    for (const type of order) {
      // Every unit sold lowers the price, so it can take a second go.
      while (short() > 0 && spare(type) > 0) {
        const units = Math.min(spare(type), Math.ceil(short() / this.market.getUnitPrice(type)))
        const sale = this.market.sellResource(type, units)
        if (!sale) break
        this.sold += sale.coins
      }
    }
  }
}
