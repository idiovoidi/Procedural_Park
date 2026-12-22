/**
 * Map panel
 * Modal listing the hub and the expedition maps: what each holds, what it takes to unlock, and
 * buttons to unlock or travel. Pure view: it renders what it is given and reports clicks.
 */

import { button, Dialog, el, row } from '../kit'

export interface MapRowView {
  id: string
  name: string
  description: string
  /** What the founders there are like, e.g. "mostly aquatic · rarer founders". */
  note: string
  state: 'here' | 'open' | 'locked'
  /** Why it cannot be unlocked yet (empty when it can be). */
  lockReason: string
  unlockCost: number
  canUnlock: boolean
}

export interface MapPanelView {
  maps: MapRowView[]
}

export interface MapPanelCallbacks {
  onTravel: (mapId: string) => void
  onUnlock: (mapId: string) => void
}

export class MapPanel extends Dialog {
  private callbacks: MapPanelCallbacks = { onTravel: () => {}, onUnlock: () => {} }
  private lastView: MapPanelView | null = null
  private signature = ''

  constructor() {
    super({ id: 'map-panel', title: 'Travel', icon: 'maps' })
  }

  public setCallbacks(callbacks: MapPanelCallbacks): void {
    this.callbacks = callbacks
  }

  protected override onOpen(): void {
    if (this.lastView) this.render(this.lastView)
  }

  public render(view: MapPanelView): void {
    this.lastView = view
    if (!this.isOpen()) return
    const signature = view.maps
      .map((m) => `${m.id}:${m.state}:${m.lockReason}:${m.canUnlock}`)
      .join('|')
    if (signature === this.signature) return
    this.signature = signature

    this.body.replaceChildren(
      el(
        'p',
        'note',
        'Wild places have creatures you never meet at home. Your park keeps running while you are away, but you can only build at home.'
      ),
      ...view.maps.map((m) => this.mapRow(m))
    )
  }

  private mapRow(m: MapRowView): HTMLElement {
    const actions: HTMLElement[] = []
    if (m.state === 'here') actions.push(el('span', 'tag on', 'You are here'))
    if (m.state === 'open') {
      actions.push(
        button(m.id === 'hub' ? 'Return home' : 'Travel', {
          kind: 'main',
          onClick: this.act(() => this.callbacks.onTravel(m.id)),
        })
      )
    }
    if (m.state === 'locked') {
      if (m.lockReason) actions.push(el('span', 'row-detail', m.lockReason))
      actions.push(
        button(m.unlockCost > 0 ? `Unlock 🪙 ${m.unlockCost.toLocaleString('en-US')}` : 'Unlock', {
          disabled: !m.canUnlock,
          onClick: this.act(() => this.callbacks.onUnlock(m.id)),
        })
      )
    }
    const node = row(m.state === 'here' ? 'selected' : '', m.name, m.description, ...actions)
    node.dataset.map = m.id
    if (m.note) node.querySelector('.row-words')?.append(el('div', 'row-detail', m.note))
    return node
  }
}
