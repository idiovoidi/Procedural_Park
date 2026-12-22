/**
 * Build HUD
 * The bar shown while building. Tabs of pieces, each with a picture, its price and its number
 * key; a line on what the piece in hand is for; and undo, redo, remove, the view switch and Done
 * always in the same place. A tag beside the pointer says what a click would do and cost.
 * Pure view: all text is set as text.
 */

import { button, el, type IconName, icon, isIcon, keyCap, setText } from '../kit'

export interface BuildHudItem {
  id: string
  /** Name of the icon to draw. */
  icon: string
  label: string
  /** Price as shown under the label, e.g. "🪙 20 + 2 fibre". */
  cost: string
  /** False when the player can't pay for one right now. */
  affordable: boolean
  /** Why it can't be built yet ("Opens at the Curator tier"), or null. */
  lock: string | null
}

export interface BuildHudView {
  tabs: ReadonlyArray<{ id: string; label: string }>
  /** The tab on show and its pieces. */
  tab: string
  items: readonly BuildHudItem[]
  /** The piece in hand, or "remove". */
  active: string
  title: string
  about: string
  /** What the player carries of the materials the piece needs, e.g. "You have 24 fibre." */
  stock: string
  canUndo: boolean
  canRedo: boolean
  above: boolean
}

export interface BuildHudCallbacks {
  onSelect: (itemId: string) => void
  onTab: (tabId: string) => void
  onRemove: () => void
  onUndo: () => void
  onRedo: () => void
  onToggleView: () => void
  onDone: () => void
}

export type StatusTone = 'good' | 'bad' | 'neutral'

const HELP_ABOVE: ReadonlyArray<[string, string]> = [
  ['WASD', 'move'],
  ['Q E', 'turn'],
  ['Wheel', 'zoom'],
  ['Right-click', 'remove'],
  ['C', 'build on foot'],
]
const HELP_WALK: ReadonlyArray<[string, string]> = [
  ['Click', 'build'],
  ['Right-click', 'remove'],
  ['Wheel', 'change piece'],
  ['C', 'view from above'],
]
const HELP_TOUCH: ReadonlyArray<[string, string]> = [
  ['Tap or drag', 'build'],
  ['Two fingers', 'move, zoom and turn'],
]

/** Room (px) the tag needs between its anchor and the bar. */
const TAG_CLEARANCE = 64

export class BuildHud {
  private root: HTMLDivElement
  private tag: HTMLDivElement
  private tabs = el('div', 'tabs')
  private pieces = el('div', 'bh-pieces')
  private about = el('div', 'bh-about')
  private help = el('div', 'bh-help')
  private undo: HTMLButtonElement
  private redo: HTMLButtonElement
  private remove: HTMLButtonElement
  private viewSwitch: HTMLButtonElement
  private callbacks: BuildHudCallbacks | null = null
  private lastView = ''
  private lastStatus = ''
  private touch = false

  constructor() {
    this.root = el('div')
    this.root.id = 'build-hud'
    this.root.style.display = 'none'

    const tool = (name: IconName, label: string, key: string, act: () => void) => {
      const node = button(label, {
        icon: name,
        kind: 'quiet',
        title: key ? `${label} (${key})` : label,
        onClick: act,
      })
      node.setAttribute('aria-label', label)
      return node
    }
    this.undo = tool('undo', 'Undo', 'Ctrl+Z', () => this.callbacks?.onUndo())
    this.redo = tool('redo', 'Redo', 'Ctrl+Y', () => this.callbacks?.onRedo())
    this.remove = tool('remove', 'Remove', 'X', () => this.callbacks?.onRemove())
    this.remove.dataset.tool = 'remove'
    this.viewSwitch = tool('walk', 'On foot', 'C', () => this.callbacks?.onToggleView())
    const done = button('Done', { kind: 'main', title: 'Leave build mode (J)' })
    done.classList.add('bh-done')
    done.addEventListener('click', () => this.callbacks?.onDone())

    const top = el('div', 'bh-top')
    const tools = el('div', 'bh-tools')
    tools.append(this.undo, this.redo, this.remove, this.viewSwitch, done)
    top.append(this.tabs, tools)
    const foot = el('div', 'bh-foot')
    foot.append(this.about, this.help)
    this.root.append(top, this.pieces, foot)

    this.tag = el('div', 'bh-status hidden')
    this.tag.id = 'build-tag'
    this.tag.setAttribute('role', 'status')
    this.root.append(this.tag)
    document.body.append(this.root)
    // The touch buttons sit on top of the bar, however tall it is on this screen.
    if ('ResizeObserver' in window) {
      new ResizeObserver(() => {
        const height = this.root.offsetHeight
        if (height) document.documentElement.style.setProperty('--build-bar', `${height}px`)
      }).observe(this.root)
    }
  }

  public setCallbacks(callbacks: BuildHudCallbacks): void {
    this.callbacks = callbacks
  }

  public setTouch(touch: boolean): void {
    this.touch = touch
    this.lastView = ''
  }

  public render(view: BuildHudView): void {
    const signature = JSON.stringify(view)
    if (signature === this.lastView) return
    this.lastView = signature

    this.tabs.replaceChildren(
      ...view.tabs.map((t, i) => {
        const node = el('button', t.id === view.tab ? 'tab active' : 'tab', t.label)
        node.type = 'button'
        node.dataset.tab = t.id
        node.title = `${t.label} (Shift+${i + 1})`
        node.setAttribute('aria-pressed', String(t.id === view.tab))
        node.addEventListener('click', () => this.callbacks?.onTab(t.id))
        return node
      })
    )

    this.pieces.replaceChildren(
      ...view.items.map((item, i) => {
        const node = el('button', 'bh-piece')
        node.type = 'button'
        node.dataset.piece = item.id
        node.classList.toggle('active', item.id === view.active)
        node.classList.toggle('locked', item.lock !== null)
        node.classList.toggle('dear', !item.affordable && item.lock === null)
        node.setAttribute('aria-pressed', String(item.id === view.active))
        if (item.lock) node.title = item.lock
        node.append(
          el('span', 'bh-key', String(i + 1)),
          icon(item.lock ? 'lock' : isIcon(item.icon) ? item.icon : 'build'),
          el('span', 'bh-label', item.label),
          el('span', 'bh-cost', item.cost)
        )
        node.addEventListener('click', () => this.callbacks?.onSelect(item.id))
        return node
      })
    )

    this.about.replaceChildren(el('b', undefined, view.title), ` ${view.about}`)
    if (view.stock) this.about.append(' ', el('span', 'bh-stock', view.stock))

    const help = this.touch ? HELP_TOUCH : view.above ? HELP_ABOVE : HELP_WALK
    this.help.replaceChildren(
      ...help.map(([key, what]) => {
        const node = el('span')
        node.append(keyCap(key), ` ${what}`)
        return node
      })
    )

    this.undo.disabled = !view.canUndo
    this.redo.disabled = !view.canRedo
    this.remove.classList.toggle('active', view.active === 'remove')
    this.remove.setAttribute('aria-pressed', String(view.active === 'remove'))
    this.viewSwitch.replaceChildren(
      icon(view.above ? 'walk' : 'above'),
      el('span', undefined, view.above ? 'On foot' : 'From above')
    )
  }

  /** What a click would do right now; empty hides the tag. Ignores repeats, so call it freely. */
  public setStatus(text: string, tone: StatusTone): void {
    const signature = `${tone}|${text}`
    if (signature === this.lastStatus) return
    this.lastStatus = signature
    setText(this.tag, text)
    this.tag.className = `bh-status ${tone}`
    this.tag.classList.toggle('hidden', text === '')
  }

  /** Put the tag beside the pointer, or back under the crosshair with null. */
  public moveStatus(at: { x: number; y: number } | null): void {
    // The bar is scaled by the interface size, and the pointer's position is not.
    const place = (v: number) => `calc(${Math.round(v)}px / var(--ui-scale, 1))`
    this.tag.style.left = at ? place(at.x) : '50%'
    // Never over the bar: it would hide the buttons there.
    const low = this.root.getBoundingClientRect().top - TAG_CLEARANCE
    this.tag.style.top = at ? place(Math.min(at.y, low)) : '50%'
  }

  public show(): void {
    this.root.style.display = ''
  }

  public hide(): void {
    this.root.style.display = 'none'
  }

  public isVisible(): boolean {
    return this.root.style.display !== 'none'
  }
}
