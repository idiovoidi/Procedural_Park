/**
 * Food bag
 * A tray over the tool belt with the food being carried. The one picked is what F feeds and what
 * bait is made of. Picking the same one again puts it away.
 */

import type { FoodItem } from '@systems/food'
import { el } from '../kit'
import { UIComponentBase } from './UIComponentBase'

export class FoodInventory extends UIComponentBase {
  protected displayStyle = 'block'
  private onFoodSelect?: (foodId: string | null) => void
  private selectedFoodId: string | null = null
  private items: FoodItem[] = []
  // `declare` emits no initializer, which would reset what createContainer sets (super runs first).
  private declare list: HTMLDivElement

  protected createContainer(): HTMLDivElement {
    const container = el('div')
    container.id = 'food-inventory'
    container.style.display = 'none'
    const title = el('div', 'bag-title', 'Food bag')
    title.append(el('small', undefined, 'Pick one, then walk up to a creature and press F'))
    this.list = el('div', 'bag-items')
    container.append(title, this.list)
    return container
  }

  public updateInventory(items: FoodItem[]): void {
    this.items = items
    this.list.replaceChildren(
      ...items.map((item) => {
        const node = el('button', 'food-item')
        node.type = 'button'
        node.dataset.foodId = item.id
        node.title = item.description
        node.disabled = item.quantity === 0
        const selected = this.selectedFoodId === item.id
        node.classList.toggle('selected', selected)
        node.setAttribute('aria-pressed', String(selected))
        node.append(
          el('span', 'pic', item.icon),
          el('span', undefined, item.name),
          el('b', undefined, item.quantity === 0 ? 'none' : `× ${item.quantity}`)
        )
        node.addEventListener('click', () => {
          this.audioCallbacks.onClick?.()
          this.selectFood(item.id)
        })
        return node
      })
    )
  }

  private selectFood(foodId: string): void {
    this.selectedFoodId = this.selectedFoodId === foodId ? null : foodId
    this.updateInventory(this.items)
    this.onFoodSelect?.(this.selectedFoodId)
  }

  public setSelectedFood(foodId: string | null): void {
    if (foodId === this.selectedFoodId) return
    this.selectedFoodId = foodId
    this.updateInventory(this.items)
  }

  public setOnFoodSelect(callback: (foodId: string | null) => void): void {
    this.onFoodSelect = callback
  }
}
