/**
 * Market Panel
 * Modal for selling resources and creatures. Pure view: it renders the data it is given and
 * reports clicks through callbacks, so it holds no game logic.
 *
 * Text is always set with textContent (never innerHTML) because creature names can come
 * from imported cards.
 */

import { balanceTag, button, Dialog, el, meter, row, setMeter, setText } from '../kit'

export interface MarketResourceRow {
  type: string
  label: string
  icon: string
  owned: number
  /** How many units can be held (raised by silos). */
  capacity: number
  /** Coins the next unit would fetch. */
  unitPrice: number
  /** 0..1 */
  demand: number
}

export interface MarketCreatureRow {
  id: string
  name: string
  /** e.g. "aerial · rare · adult" */
  description: string
  value: number
}

export interface MarketView {
  balance: number
  resources: MarketResourceRow[]
  creatures: MarketCreatureRow[]
  /** The auto-sell valve: only shown once one is built. */
  autoSell: { available: boolean; floor: number }
}

export interface MarketPanelCallbacks {
  onSellResource: (type: string, units: number) => void
  onSellAllResources: () => void
  onSellCreature: (id: string) => void
  /** Move the auto-sell price floor up (+1) or down (-1) one step. */
  onNudgeFloor: (direction: 1 | -1) => void
}

const CONFIRM_MS = 3000

interface ResourceRefs {
  detail: HTMLElement
  price: HTMLElement
  demand: HTMLElement
  sellOne: HTMLButtonElement
  sellMax: HTMLButtonElement
}

export class MarketPanel extends Dialog {
  private balance = balanceTag()
  private callbacks: MarketPanelCallbacks = {
    onSellResource: () => {},
    onSellAllResources: () => {},
    onSellCreature: () => {},
    onNudgeFloor: () => {},
  }
  /** Creature id awaiting a confirming second click, and when that offer lapses. */
  private pendingSale: { id: string; timer: ReturnType<typeof setTimeout> } | null = null
  private lastView: MarketView | null = null
  /**
   * What the rows on screen were built from. While it is unchanged, `render` only patches
   * values in place: the market ticks every second, and rebuilding the DOM that often would
   * swallow clicks.
   */
  private signature = ''
  private sellAll: HTMLButtonElement | null = null
  private floor: HTMLElement | null = null
  private resources = new Map<string, ResourceRefs>()
  private prices = new Map<string, HTMLElement>()

  constructor() {
    super({ id: 'market-panel', title: 'Market', icon: 'market' })
    this.headerSide.append(this.balance.node)
  }

  public setCallbacks(callbacks: MarketPanelCallbacks): void {
    this.callbacks = callbacks
  }

  protected override onOpen(): void {
    if (this.lastView) this.render(this.lastView)
  }

  protected override onClose(): void {
    this.cancelPendingSale()
  }

  private cancelPendingSale(): void {
    if (this.pendingSale) clearTimeout(this.pendingSale.timer)
    this.pendingSale = null
  }

  /** Redraw from fresh data. Cheap enough to call on every change while the panel is open. */
  public render(view: MarketView): void {
    this.lastView = view
    this.balance.set(view.balance)
    if (!this.isOpen()) return

    const signature = [
      this.pendingSale?.id ?? '',
      view.autoSell.available ? 'valve' : 'no-valve',
      ...view.creatures.map((c) => `${c.id}:${c.name}:${c.description}`),
    ].join('|')
    if (signature !== this.signature || this.body.childElementCount === 0) {
      this.signature = signature
      this.body.replaceChildren(...this.buildResources(view), ...this.buildCreatures(view))
    }
    this.patch(view)
  }

  /** Update numbers and enabled states without touching the DOM structure. */
  private patch(view: MarketView): void {
    if (this.sellAll) this.sellAll.disabled = view.resources.every((r) => r.owned === 0)
    if (this.floor) this.floor.textContent = `${Math.round(view.autoSell.floor * 100)}%`
    for (const r of view.resources) {
      const ref = this.resources.get(r.type)
      if (!ref) continue
      ref.detail.textContent = `${r.owned} of ${r.capacity}`
      setText(ref.price, `🪙 ${r.unitPrice.toFixed(1)} each`)
      setMeter(ref.demand, r.demand * 100)
      ref.demand.title = `Demand ${Math.round(r.demand * 100)}%: it falls as you sell and recovers`
      ref.sellOne.disabled = r.owned < 1
      ref.sellMax.disabled = r.owned < 1
    }
    for (const c of view.creatures) {
      const price = this.prices.get(c.id)
      if (price) setText(price, `🪙 ${c.value}`)
    }
  }

  private buildResources(view: MarketView): HTMLElement[] {
    this.resources.clear()
    this.sellAll = button('Sell all output', {
      onClick: this.act(() => this.callbacks.onSellAllResources()),
    })
    const head = el('div', 'section-head')
    head.append(el('h3', undefined, 'What your pens made'), this.sellAll)
    const nodes: HTMLElement[] = [head]

    for (const r of view.resources) {
      const owned = (units: () => number) =>
        this.act(() => this.callbacks.onSellResource(r.type, units()))
      const price = el('span', 'price')
      const demand = meter(r.demand * 100)
      const sellOne = button('Sell 1', { onClick: owned(() => 1) })
      const sellMax = button('Sell all', {
        onClick: owned(
          () => this.lastView?.resources.find((x) => x.type === r.type)?.owned ?? r.owned
        ),
      })
      const node = row('market-resource', r.label, ' ', demand, price, sellOne, sellMax)
      node.prepend(el('span', 'pic', r.icon))
      this.resources.set(r.type, {
        detail: node.querySelector('.row-detail') as HTMLElement,
        price,
        demand,
        sellOne,
        sellMax,
      })
      nodes.push(node)
    }

    this.floor = null
    if (view.autoSell.available) {
      const nudge = (label: string, title: string, direction: 1 | -1) =>
        button(label, { title, onClick: this.act(() => this.callbacks.onNudgeFloor(direction)) })
      this.floor = el('span', 'price')
      nodes.push(
        row(
          '',
          'Auto-sell valve',
          'Sells every minute while the price is at least this share of normal',
          nudge('−', 'Sell at a lower price', -1),
          this.floor,
          nudge('+', 'Wait for a better price', 1)
        )
      )
    }
    return nodes
  }

  private buildCreatures(view: MarketView): HTMLElement[] {
    this.prices.clear()
    const nodes: HTMLElement[] = [el('h3', undefined, 'Your creatures')]
    if (view.creatures.length === 0) {
      nodes.push(el('p', 'note', 'You have no creatures to sell.'))
      return nodes
    }
    for (const c of view.creatures) {
      const price = el('span', 'price', `🪙 ${c.value}`)
      this.prices.set(c.id, price)
      const confirming = this.pendingSale?.id === c.id
      const sell = button(confirming ? 'Sell for good?' : 'Sell', {
        kind: confirming ? 'danger' : undefined,
        onClick: this.act(() => this.askThenSell(c.id)),
      })
      nodes.push(row('', c.name, c.description, price, sell))
    }
    return nodes
  }

  /** Selling a creature can't be undone, so the first click only asks. */
  private askThenSell(id: string): void {
    if (this.pendingSale?.id === id) {
      this.cancelPendingSale()
      this.callbacks.onSellCreature(id)
      return
    }
    this.cancelPendingSale()
    this.pendingSale = {
      id,
      timer: setTimeout(() => {
        this.pendingSale = null
        if (this.lastView) this.render(this.lastView)
      }, CONFIRM_MS),
    }
    if (this.lastView) this.render(this.lastView)
  }
}
