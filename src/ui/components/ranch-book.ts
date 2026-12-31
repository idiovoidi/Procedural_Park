/**
 * Ranch Book
 * The roster (every creature you own, no cap), the codex (every species you have met) and the
 * park's tier with what the next tier needs.
 * A pure view: it renders the data it is given and reports actions through callbacks. All text
 * goes in via textContent, since creature names can come from imported cards.
 *
 * Like the other panels it rebuilds its DOM only when the structure changes and otherwise
 * patches numbers in place, because care stats move every minute and a rebuild would reset
 * dropdowns and scrolling while the player is using them.
 */

import { button, Dialog, el, meter, setMeter, setText } from '../kit'

export interface PenOption {
  /** Pen id, or '' for "no pen". */
  value: string
  label: string
  enabled: boolean
}

export interface RosterRow {
  id: string
  name: string
  /** CSS colour taken from the creature's palette. */
  swatch: string
  description: string
  penId: string | null
  /** 0..100 */
  fullness: number
  happiness: number
  trust: number
  lineage: string
  value: number
  penOptions: PenOption[]
}

export interface CodexRow {
  speciesId: number
  name: string
  swatch: string
  found: string
  owned: boolean
  studied: boolean
  best: string
  /** What is known about it (only filled in once studied). */
  details: string[]
  /** What to do next to learn more, when not studied. */
  hint: string
}

/** One threshold of the next park tier. */
export interface ParkTierRow {
  label: string
  have: number
  need: number
}

export interface ParkTierView {
  tier: string
  /** Null at the top tier. */
  next: string | null
  rows: ParkTierRow[]
  /** What the next tier opens, in plain words (empty at the top). */
  opens: string[]
}

export interface RanchBookView {
  creatureCount: number
  speciesCount: number
  ownedSpeciesCount: number
  roster: RosterRow[]
  codex: CodexRow[]
  park: ParkTierView
}

export interface RanchBookCallbacks {
  onMove: (creatureId: string, penId: string | null) => void
  onRename: (creatureId: string) => void
  onStats: (creatureId: string) => void
  onOpenCards: () => void
}

type Tab = 'roster' | 'codex' | 'park'

const TABS: ReadonlyArray<readonly [Tab, string]> = [
  ['roster', 'Creatures'],
  ['codex', 'Species'],
  ['park', 'Park'],
]

interface RowRefs {
  fullness: HTMLElement
  happiness: HTMLElement
  trust: HTMLElement
  price: HTMLElement
}

export class RanchBook extends Dialog {
  private tabButtons = new Map<Tab, HTMLButtonElement>()
  private tab: Tab = 'roster'
  private callbacks: RanchBookCallbacks = {
    onMove: () => {},
    onRename: () => {},
    onStats: () => {},
    onOpenCards: () => {},
  }
  private lastView: RanchBookView | null = null
  private signature = ''
  private refs = new Map<string, RowRefs>()

  constructor() {
    super({ id: 'ranch-book', title: 'Ranch book', icon: 'book', size: 'wide' })
    const tabs = el('div', 'tabs')
    for (const [tab, label] of TABS) {
      const node = el('button', 'tab', label)
      node.type = 'button'
      node.addEventListener(
        'click',
        this.act(() => this.show(tab))
      )
      this.tabButtons.set(tab, node)
      tabs.append(node)
    }
    this.headerSide.append(
      tabs,
      button('Saved cards', {
        kind: 'quiet',
        onClick: this.act(() => this.callbacks.onOpenCards()),
      })
    )
  }

  public setCallbacks(callbacks: RanchBookCallbacks): void {
    this.callbacks = callbacks
  }

  protected override onOpen(): void {
    this.show(this.tab)
  }

  private show(tab: Tab): void {
    this.tab = tab
    this.signature = ''
    this.body.scrollTop = 0
    if (this.lastView) this.render(this.lastView)
  }

  public getTab(): Tab {
    return this.tab
  }

  /** Open on a given tab (for example the Park tab after a tier-up). */
  public openTab(tab: Tab): void {
    if (this.isOpen()) this.show(tab)
    else {
      this.tab = tab
      this.open()
    }
  }

  public render(view: RanchBookView): void {
    this.lastView = view
    if (!this.isOpen()) return

    for (const [tab, node] of this.tabButtons) {
      node.classList.toggle('active', tab === this.tab)
      node.setAttribute('aria-pressed', String(tab === this.tab))
    }

    const signature =
      this.tab === 'roster'
        ? `r|${JSON.stringify(view.roster.map((r) => [r.id, r.name, r.description, r.penId, r.lineage, r.penOptions]))}`
        : this.tab === 'codex'
          ? `c|${JSON.stringify(view.codex)}`
          : `p|${JSON.stringify(view.park)}`
    if (signature !== this.signature || this.body.childElementCount === 0) {
      this.signature = signature
      this.rebuild(view)
    }
    this.patch(view)
  }

  private patch(view: RanchBookView): void {
    if (this.tab !== 'roster') return
    for (const r of view.roster) {
      const ref = this.refs.get(r.id)
      if (!ref) continue
      for (const key of ['fullness', 'happiness', 'trust'] as const) setMeter(ref[key], r[key])
      setText(ref.price, `🪙 ${r.value}`)
    }
  }

  private rebuild(view: RanchBookView): void {
    this.refs.clear()
    const nodes =
      this.tab === 'park'
        ? this.parkRows(view.park)
        : this.tab === 'roster'
          ? this.rosterRows(view)
          : this.codexRows(view)
    this.body.replaceChildren(...nodes)
  }

  private rosterRows(view: RanchBookView): HTMLElement[] {
    if (view.roster.length === 0) {
      return [
        el(
          'p',
          'note',
          'You do not own any creatures yet. Feed a wild creature (F) until it trusts you, then crate it (Y).'
        ),
      ]
    }
    const count = `${view.creatureCount} creature${view.creatureCount === 1 ? '' : 's'}`
    return [
      el('p', 'note', `${count}. Click a name to change it.`),
      ...view.roster.map((r) => this.rosterRow(r)),
    ]
  }

  private codexRows(view: RanchBookView): HTMLElement[] {
    if (view.codex.length === 0) {
      return [
        el(
          'p',
          'note',
          'Nothing here yet. Photograph a creature (T), or crate or breed one, to add its species.'
        ),
      ]
    }
    return [
      el('p', 'note', `${view.speciesCount} species met, ${view.ownedSpeciesCount} of them owned.`),
      ...view.codex.map((r) => this.codexRow(r)),
    ]
  }

  private swatch(color: string): HTMLElement {
    const node = el('span', 'swatch')
    node.style.background = color
    return node
  }

  private rosterRow(r: RosterRow): HTMLElement {
    const name = el('button', 'row-name rb-rename', r.name)
    name.type = 'button'
    name.title = 'Rename'
    name.addEventListener(
      'click',
      this.act(() => this.callbacks.onRename(r.id))
    )
    const bars = el('div', 'bars')
    const refs: RowRefs = {
      fullness: meter(r.fullness),
      happiness: meter(r.happiness),
      trust: meter(r.trust),
      price: el('span', 'price'),
    }
    for (const [key, label] of [
      ['fullness', 'Fed'],
      ['happiness', 'Mood'],
      ['trust', 'Trust'],
    ] as const) {
      const pair = el('span', undefined, label)
      pair.append(refs[key])
      bars.append(pair)
    }
    this.refs.set(r.id, refs)

    const words = el('div', 'row-words')
    words.append(name, el('div', 'row-detail', `${r.description}, ${r.lineage}`), bars)

    const select = el('select')
    select.setAttribute('aria-label', `Pen for ${r.name}`)
    for (const o of r.penOptions) {
      const option = new Option(o.label, o.value)
      option.disabled = !o.enabled
      select.append(option)
    }
    select.value = r.penId ?? ''
    select.addEventListener(
      'change',
      this.act(() => this.callbacks.onMove(r.id, select.value || null))
    )
    const side = el('div', 'row-side')
    const stats = button('Stats', {
      icon: 'paw',
      kind: 'quiet',
      onClick: this.act(() => this.callbacks.onStats(r.id)),
    })
    stats.setAttribute('aria-label', `Stats of ${r.name}`)
    const top = el('div', 'rb-top')
    top.append(refs.price, stats)
    side.append(top, select)

    const node = el('div', 'row rb-row')
    node.append(this.swatch(r.swatch), words, side)
    return node
  }

  private codexRow(r: CodexRow): HTMLElement {
    const name = el('div', 'row-name', r.name)
    if (r.owned) name.append(el('span', 'tag on', 'Owned'))
    name.append(el('span', 'tag', r.found))
    const words = el('div', 'row-words')
    words.append(name, el('div', 'row-detail', `Best: ${r.best}`))
    for (const line of r.studied ? r.details : [r.hint]) {
      words.append(el('div', r.studied ? 'rb-fact' : 'rb-hint', line))
    }
    const node = el('div', 'row rb-row')
    node.append(this.swatch(r.swatch), words)
    return node
  }

  private parkRows(park: ParkTierView): HTMLElement[] {
    const nodes: HTMLElement[] = [el('p', 'park-rank', `${park.tier} park`)]
    if (!park.next) {
      nodes.push(el('p', 'note', 'This is the top rank.'))
      return nodes
    }
    nodes.push(el('p', 'note', `Reach all of these to become a ${park.next} park.`))
    const fmt = (n: number) => n.toLocaleString('en-US')
    for (const r of park.rows) {
      const share = r.need > 0 ? Math.min(1, r.have / r.need) : 1
      const goal = el('div', 'goal')
      goal.append(
        el('span', undefined, r.label),
        meter(share * 100, share >= 1 ? 'good' : 'plain'),
        el('span', 'price', `${fmt(Math.min(r.have, r.need))} of ${fmt(r.need)}`)
      )
      nodes.push(goal)
    }
    if (park.opens.length > 0) {
      nodes.push(el('h3', undefined, `A ${park.next} park opens`))
      const list = el('ul')
      list.append(...park.opens.map((o) => el('li', undefined, o)))
      nodes.push(list)
    }
    nodes.push(
      el('p', 'note', 'A rank is never lost, even if you sell creatures or pull down pens.')
    )
    return nodes
  }
}
