/**
 * Your profile: the avatar friends see, photo records and what is in the bag.
 */

import type { PlayerProgress } from '@systems/state'
import { Dialog, el } from '../kit'
import { AvatarPreview } from './avatar-preview'

export interface InventoryItem {
  id: string
  name: string
  icon: string
  description: string
  quantity: number
  rarity: 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary'
}

export class PlayerStats extends Dialog {
  /** Built on first open: it holds a WebGL renderer of its own. */
  private avatar: AvatarPreview | null = null
  private inventory: InventoryItem[] = []
  private side = el('div', 'profile-side')
  private stats = el('dl', 'facts')
  private tiers = el('div', 'tier-counts')
  private bag = el('div', 'bag-grid')

  constructor() {
    super({ id: 'player-stats-modal', title: 'Your profile', icon: 'profile', size: 'wide' })
    const main = el('div', 'profile-main')
    main.append(
      el('h3', undefined, 'Photographed, by rarity'),
      this.tiers,
      el('h3', undefined, 'In your bag'),
      this.bag
    )
    this.side.append(this.stats)
    const columns = el('div', 'profile')
    columns.append(this.side, main)
    this.body.append(columns)
  }

  protected override onOpen(): void {
    if (!this.avatar) {
      this.avatar = new AvatarPreview(268)
      this.side.prepend(this.avatar.canvas)
    }
    this.avatar.start(() => this.isOpen())
  }

  public updateStats(progress: PlayerProgress): void {
    const hours = Math.floor(progress.playTime / 3600)
    const minutes = Math.floor((progress.playTime % 3600) / 60)
    const facts: Array<[string, string | number]> = [
      ['Photos', progress.photoCount],
      ['Total score', progress.totalScore.toLocaleString('en-US')],
      ['Best score', progress.bestScore],
      ['Discovered', progress.creaturesDiscovered.size],
      ['Played', `${hours} h ${minutes} min`],
    ]
    this.stats.replaceChildren(
      ...facts.flatMap(([name, value]) => [
        el('dt', undefined, name),
        el('dd', undefined, String(value)),
      ])
    )
    this.tiers.replaceChildren(
      ...Object.entries(progress.rarityTiers).map(([tier, count]) => {
        const node = el('div', 'tier-count')
        node.append(el('b', undefined, String(count)), el('span', `rarity-${tier}`, tier))
        return node
      })
    )
  }

  public setInventory(items: InventoryItem[]): void {
    this.inventory = items
    this.renderInventory()
  }

  public addInventoryItem(item: InventoryItem): void {
    const existing = this.inventory.find((i) => i.id === item.id)
    if (existing) existing.quantity += item.quantity
    else this.inventory.push(item)
    this.renderInventory()
  }

  private renderInventory(): void {
    if (this.inventory.length === 0) {
      this.bag.replaceChildren(el('p', 'note', 'Nothing yet.'))
      return
    }
    this.bag.replaceChildren(
      ...this.inventory.map((item) => {
        const node = el('div', 'bag-item')
        node.title = item.description
        node.append(el('span', 'pic', item.icon), el('span', undefined, item.name))
        if (item.quantity > 1) node.append(el('b', undefined, String(item.quantity)))
        return node
      })
    )
  }
}
