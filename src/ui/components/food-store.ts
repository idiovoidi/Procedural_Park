/**
 * Food shop
 * Buy food for the bag, one or ten at a time.
 */

import { balanceTag, button, Dialog, el, row } from '../kit'

export interface StoreItem {
  id: string
  name: string
  icon: string
  description: string
  price: number
  rarity: 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary'
}

const BULK = 10

export class FoodStore extends Dialog {
  private balanceTag = balanceTag()
  private onPurchaseCallback: ((itemId: string, price: number) => boolean) | null = null
  private balance = 0
  private items: StoreItem[] = []
  private buttons: Array<{ node: HTMLButtonElement; cost: number }> = []

  constructor() {
    super({ id: 'food-store', title: 'Food shop', icon: 'shop' })
    this.headerSide.append(this.balanceTag.node)
  }

  public setOnPurchase(callback: (itemId: string, price: number) => boolean): void {
    this.onPurchaseCallback = callback
  }

  /** Update the balance, and which items it covers. */
  public updateBalance(balance: number): void {
    this.balance = balance
    this.balanceTag.set(balance)
    for (const { node, cost } of this.buttons) node.disabled = balance < cost
  }

  public loadItems(items: StoreItem[]): void {
    this.items = items
    this.buttons = []
    if (items.length === 0) {
      this.body.replaceChildren(el('p', 'note', 'The shop has nothing in today.'))
      return
    }
    this.body.replaceChildren(
      el('p', 'note', 'Feed wild creatures to win their trust, and stock your troughs with it.'),
      ...this.items.map((item) => {
        const buy = (count: number) => {
          const cost = item.price * count
          const node = button(
            `Buy ${count === 1 ? '' : `${count} `}🪙 ${cost.toLocaleString('en-US')}`,
            {
              disabled: this.balance < cost,
              onClick: this.act(() => this.buy(item, count)),
            }
          )
          this.buttons.push({ node, cost })
          return node
        }
        const node = row('store-item', item.name, item.description, buy(1), buy(BULK))
        node.dataset.itemId = item.id
        node.prepend(el('span', 'pic', item.icon))
        node
          .querySelector('.row-name')
          ?.append(el('span', `kind rarity-${item.rarity}`, item.rarity))
        return node
      })
    )
  }

  private buy(item: StoreItem, count: number): void {
    for (let i = 0; i < count; i++) {
      if (!this.onPurchaseCallback?.(item.id, item.price)) return
    }
  }

  public isStoreOpen(): boolean {
    return this.isOpen()
  }
}
