/**
 * World picker
 * What stands beside the holographic globe while the player chooses a world: the place that is
 * turned to face them, who lives there, what it takes to open it, and the way to go. The rest of
 * the screen is left clear, so the globe itself can be spun and its beacons clicked. Pure view.
 */

import '../styles/world-picker.css'
import { button, Dialog, el, icon } from '../kit'

export interface WorldCardView {
  id: string
  name: string
  description: string
  /** CSS colour of its land on the globe. */
  color: string
  state: 'here' | 'open' | 'locked'
  /** Who lives there, most common first, with their share of the founders (0..1). */
  founders: Array<{ name: string; share: number }>
  /** Reasons to go, a few words each. */
  facts: string[]
  /** What a locked place asks for. */
  steps: Array<{ label: string; done: boolean }>
  canUnlock: boolean
}

export interface WorldPickerView {
  worlds: WorldCardView[]
  chosen: string
}

export interface WorldPickerCallbacks {
  onChoose: (id: string) => void
  onStep: (direction: 1 | -1) => void
  onTravel: (id: string) => void
  onUnlock: (id: string) => void
  /** The globe was dragged sideways, in pixels. */
  onSpin: (dx: number) => void
  /** The view was clicked, in window pixels. */
  onPoint: (x: number, y: number) => void
  onClosed: () => void
}

/** The bar shows every kind of creature; only the commonest few are named under it. */
const NAMED_KINDS = 3
/** A press that moves less than this is a click, not a drag. */
const CLICK_SLOP_PX = 6

export class WorldPicker extends Dialog {
  private callbacks: WorldPickerCallbacks | null = null
  private signature = ''
  private readonly places = el('div', 'wp-places')
  private readonly card = el('div', 'wp-card')
  private press: { id: number; x: number; y: number; moved: number } | null = null

  constructor() {
    super({ id: 'world-picker', title: 'Choose a world', icon: 'online', seeThrough: true })
    this.body.append(this.card, this.places)
    this.overlay.addEventListener('pointerdown', (e) => this.onDown(e))
    // Turning the globe leaves the arrow keys with the board
    this.overlay.addEventListener('mousedown', (e) => {
      if (e.target === this.overlay) e.preventDefault()
    })
    this.overlay.addEventListener('pointermove', (e) => this.onMove(e))
    this.overlay.addEventListener('pointerup', (e) => this.onUp(e))
    this.overlay.addEventListener('pointercancel', () => {
      this.press = null
    })
    this.overlay.addEventListener('keydown', (e) => this.onKey(e))
  }

  public setCallbacks(callbacks: WorldPickerCallbacks): void {
    this.callbacks = callbacks
  }

  public render(view: WorldPickerView): void {
    const signature = JSON.stringify(view)
    if (signature === this.signature) return
    this.signature = signature
    const world = view.worlds.find((w) => w.id === view.chosen) ?? view.worlds[0]
    if (!world) return
    const focused = document.activeElement
    const refocus = focused instanceof HTMLElement ? focused.dataset.world : undefined
    this.overlay.style.setProperty('--world', world.color)
    this.places.replaceChildren(...view.worlds.map((w) => this.placeButton(w, w === world)))
    this.card.replaceChildren(...this.describe(world))
    if (refocus) {
      this.places.querySelector<HTMLElement>(`[data-world="${refocus}"]`)?.focus({
        preventScroll: true,
      })
    }
  }

  /** The way to go, for a controller's or the keyboard's one button. */
  public confirm(): void {
    this.card.querySelector<HTMLButtonElement>('.btn.main:not(:disabled)')?.click()
  }

  /** How much of the screen the board covers, so the globe can be framed in what is left. */
  public getBoard(): DOMRect {
    return (this.overlay.firstElementChild as HTMLElement).getBoundingClientRect()
  }

  protected override onClose(): void {
    this.press = null
    this.callbacks?.onClosed()
  }

  private describe(world: WorldCardView): HTMLElement[] {
    const head = el('div', 'wp-head')
    const step = (direction: 1 | -1, label: string) => {
      const b = button(direction < 0 ? '‹' : '›', {
        kind: 'quiet',
        title: label,
        onClick: this.act(() => this.callbacks?.onStep(direction)),
      })
      b.classList.add('wp-step')
      b.setAttribute('aria-label', label)
      return b
    }
    head.append(step(-1, 'Previous world'), el('h3', undefined, world.name), step(1, 'Next world'))
    const nodes: HTMLElement[] = [head, el('p', 'wp-about', world.description)]

    if (world.founders.length > 0) {
      const bar = el('div', 'wp-mix')
      bar.setAttribute('role', 'img')
      const words = world.founders.map((f) => `${f.name} ${Math.round(f.share * 100)}%`).join(', ')
      bar.setAttribute('aria-label', words)
      const names = el('div', 'wp-mix-names')
      for (const [i, f] of world.founders.entries()) {
        const part = el('i')
        part.style.flexGrow = String(f.share)
        part.dataset.kind = f.name
        bar.append(part)
        if (i >= NAMED_KINDS) continue
        const name = el('span', undefined, f.name)
        name.dataset.kind = f.name
        names.append(name)
      }
      nodes.push(bar, names)
    }
    if (world.facts.length > 0) {
      const facts = el('ul', 'wp-facts')
      for (const fact of world.facts) facts.append(el('li', undefined, fact))
      nodes.push(facts)
    }

    if (world.state === 'locked') {
      const steps = el('ul', 'wp-steps')
      for (const s of world.steps) {
        const line = el('li', s.done ? 'done' : '')
        line.append(icon(s.done ? 'check' : 'lock'), el('span', undefined, s.label))
        steps.append(line)
      }
      nodes.push(steps)
      nodes.push(
        button('Open this world', {
          kind: 'main',
          icon: 'lock',
          disabled: !world.canUnlock,
          onClick: this.act(() => this.callbacks?.onUnlock(world.id)),
        })
      )
    } else if (world.state === 'here') {
      nodes.push(el('span', 'tag on', 'You are here'))
    } else {
      nodes.push(
        button(`Travel to ${world.name}`, {
          kind: 'main',
          icon: 'maps',
          onClick: this.act(() => this.callbacks?.onTravel(world.id)),
        })
      )
    }
    return nodes
  }

  private placeButton(world: WorldCardView, chosen: boolean): HTMLButtonElement {
    const node = el('button', `wp-place ${world.state}${chosen ? ' chosen' : ''}`)
    node.type = 'button'
    node.dataset.world = world.id
    node.style.setProperty('--own', world.color)
    node.setAttribute('aria-pressed', String(chosen))
    node.append(
      world.state === 'locked' ? icon('lock') : el('i'),
      el('span', undefined, world.name)
    )
    node.addEventListener(
      'click',
      this.act(() => this.callbacks?.onChoose(world.id))
    )
    return node
  }

  // ---- The globe behind -----------------------------------------------------------------------

  private onDown(e: PointerEvent): void {
    if (e.target !== this.overlay) return
    this.press = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 }
    try {
      this.overlay.setPointerCapture(e.pointerId)
    } catch {
      // The pointer has already gone
    }
  }

  private onMove(e: PointerEvent): void {
    if (this.press?.id !== e.pointerId) return
    const dx = e.clientX - this.press.x
    this.press.moved += Math.hypot(dx, e.clientY - this.press.y)
    this.press.x = e.clientX
    this.press.y = e.clientY
    if (this.press.moved > CLICK_SLOP_PX) this.callbacks?.onSpin(dx)
  }

  private onUp(e: PointerEvent): void {
    if (this.press?.id !== e.pointerId) return
    if (this.press.moved <= CLICK_SLOP_PX) this.callbacks?.onPoint(e.clientX, e.clientY)
    this.press = null
  }

  private onKey(e: KeyboardEvent): void {
    const direction = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
    if (direction !== 0) this.callbacks?.onStep(direction)
    else if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) this.confirm()
    else return
    e.preventDefault()
    e.stopPropagation()
  }
}
