/**
 * Creature stats
 * Everything there is to know about one creature on one board: its picture, how it is doing, what
 * it is worth, how it wants to live, how it fights and who its family is. A pure view: it draws
 * the page it is given and reports presses. All text goes in as text, since creature names can
 * come from imported cards.
 */

import type { Genome } from '@systems/creatures/genome'
import { button, Dialog, el, meter, setText } from '../kit'
import { CreaturePortrait } from './creature-portrait'
import './creature-stats.css'
import { goodsIcon } from './goods-icons'

type Tone = 'good' | 'warn' | 'bad' | 'plain'

/** A bar with its name before it and its figure after it. */
export interface StatBar {
  label: string
  /** 0..100 */
  share: number
  text: string
  tone?: Tone
}

/** A fact in large type. */
export interface StatTile {
  label: string
  value: string
  detail?: string
  /** A food or resource whose picture stands before the value. */
  goods?: string
}

export type StatRow =
  | { kind: 'fact'; label: string; value: string; tone?: Tone }
  | ({ kind: 'bar' } & StatBar)
  /** Foods, each with its picture. */
  | { kind: 'goods'; label: string; goods: Array<{ id: string; name: string }> }
  /** Another creature: a press opens its page. */
  | { kind: 'link'; label: string; links: Array<{ id: string; name: string }>; rest?: string }

export interface StatSection {
  title: string
  rows: StatRow[]
  tags?: string[]
  /** Short bars, two to a line. */
  paired?: boolean
  /** What to do to learn more, in marker yellow. */
  hint?: string
}

export interface CreatureStatsView {
  /** Tells one creature from another. */
  key: string
  name: string
  /** Whose it is: "Yours", "Wild". */
  whose: string
  rarity: string
  /** Under the picture: species and life stage. */
  about: string[]
  genome: Genome
  bars: StatBar[]
  tiles: StatTile[]
  sections: StatSection[]
  /** The lab's creature can be swapped for a new one. */
  canReroll: boolean
  /** Opened from the Ranch Book, so there is a way back to it. */
  fromBook: boolean
}

export interface CreatureStatsCallbacks {
  onShow: (creatureId: string) => void
  onReroll: () => void
  onBack: () => void
  onClosed: () => void
}

export class CreatureStats extends Dialog {
  private readonly portrait = new CreaturePortrait()
  private readonly about = el('div', 'cs-about')
  private readonly main = el('div', 'cs-main')
  private readonly sections = el('div', 'cs-sections')
  private readonly callbacks: CreatureStatsCallbacks
  private drawn = ''
  private key = ''

  constructor(callbacks: CreatureStatsCallbacks) {
    super({ id: 'creature-stats', title: 'Creature stats', icon: 'paw', size: 'wide' })
    this.callbacks = callbacks
    const side = el('div', 'cs-side')
    side.append(this.portrait.node, this.about)
    const top = el('div', 'cs-top')
    top.append(side, this.main)
    this.body.append(top, this.sections)
  }

  protected override onClose(): void {
    this.portrait.stop()
    this.callbacks.onClosed()
  }

  public render(view: CreatureStatsView): void {
    if (view.key !== this.key) {
      this.key = view.key
      this.body.scrollTop = 0
      this.portrait.show(view.genome, `Picture of ${view.name}`)
    }
    this.portrait.start()

    // It is asked to draw every second; most seconds nothing has changed.
    const { genome: _, ...words } = view
    const drawing = JSON.stringify(words)
    if (drawing === this.drawn) return
    this.drawn = drawing
    const focused = (document.activeElement as HTMLElement | null)?.dataset.cs

    this.setTitle(view.name)
    this.headerSide.replaceChildren(
      el('span', `cs-rarity rarity-${view.rarity}`, view.rarity),
      el('span', 'tag cs-whose', view.whose),
      ...(view.fromBook ? [this.press('book', 'Ranch book', () => this.callbacks.onBack())] : [])
    )
    this.about.replaceChildren(
      ...view.about.map((line, i) => el('div', i === 0 ? 'row-name' : 'row-detail', line)),
      ...(view.canReroll
        ? [this.press('reroll', 'Grow a new one', () => this.callbacks.onReroll())]
        : [])
    )
    const bars = el('div', 'cs-bars')
    for (const b of view.bars) bars.append(...barCells(b))
    const tiles = el('div', 'cs-tiles')
    for (const t of view.tiles) {
      const tile = el('div', 'cs-tile')
      const value = el('b', undefined, t.value)
      const picture = t.goods && goodsIcon(t.goods)
      if (picture) value.prepend(picture)
      tile.append(el('span', undefined, t.label), value)
      if (t.detail) tile.append(el('small', undefined, t.detail))
      tiles.append(tile)
    }
    const [first, ...rest] = view.sections.map((s) => this.section(s))
    this.main.replaceChildren(...(view.bars.length > 0 ? [bars] : []), tiles, first)
    this.sections.replaceChildren(...rest)

    if (focused) this.overlay.querySelector<HTMLElement>(`[data-cs="${focused}"]`)?.focus()
  }

  private press(id: string, label: string, action: () => void): HTMLButtonElement {
    const node = button(label, { kind: 'quiet', onClick: this.act(action) })
    node.dataset.cs = id
    return node
  }

  private section(s: StatSection): HTMLElement {
    const node = el('section')
    node.append(el('h3', undefined, s.title))
    const grid = el('div', s.paired ? 'cs-rows cs-paired' : 'cs-rows')
    for (const r of s.rows) {
      if (r.kind === 'bar') {
        grid.append(...barCells(r))
        continue
      }
      const value = el(
        'div',
        `cs-value ${r.kind === 'fact' && r.tone ? `cs-${r.tone}` : ''}`.trim()
      )
      if (r.kind === 'fact') setText(value, r.value)
      else if (r.kind === 'goods') {
        value.classList.add('cs-goods')
        for (const g of r.goods) {
          const one = el('span')
          one.append(goodsIcon(g.id) ?? '', g.name)
          value.append(one)
        }
      } else {
        r.links.forEach((link, i) => {
          if (i > 0) value.append(', ')
          const name = el('button', 'cs-link', link.name)
          name.type = 'button'
          name.dataset.cs = link.id
          name.addEventListener(
            'click',
            this.act(() => this.callbacks.onShow(link.id))
          )
          value.append(name)
        })
        if (r.rest) value.append(r.links.length > 0 ? `, ${r.rest}` : r.rest)
      }
      grid.append(el('div', 'cs-label', r.label), value)
    }
    if (s.rows.length > 0) node.append(grid)
    if (s.tags?.length) {
      const tags = el('div', 'cs-tags')
      tags.append(...s.tags.map((t) => el('span', 'tag', t)))
      node.append(tags)
    }
    if (s.hint) node.append(el('p', 'cs-hint', s.hint))
    return node
  }
}

function barCells(b: StatBar): HTMLElement[] {
  const value = el('div', 'cs-bar')
  value.append(meter(b.share, b.tone), el('b', undefined, b.text))
  return [el('div', 'cs-label', b.label), value]
}
