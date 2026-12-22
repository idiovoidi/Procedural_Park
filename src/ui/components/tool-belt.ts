/**
 * Tool belt
 * The two bars of the play screen. Along the bottom, what the player does with their hands (feed,
 * bait, photograph, build); along the top, the menus that run the park (market, breeding,
 * contracts). Every slot shows its key, so everything is reachable with a mouse or a thumb and
 * learnable for the keyboard. Also holds the pen inspector: a card on the pen being looked into.
 * Pure view: all text is set as text.
 */

import { el, type IconName, icon, meter } from '../kit'

export interface ToolBeltSlot {
  id: string
  icon: IconName
  label: string
  /** Key shown on the slot ("F", "J", ...). */
  key: string
  /** What it does, for the hover text. */
  about: string
  /** Draw a divider before this slot. */
  gap?: boolean
}

export interface PenInspectorRow {
  name: string
  /** 0..100 bars. */
  fullness: number
  happiness: number
  /** Share (0..1) of what it needs from the pen. */
  quality: number
  /** How the pen suits its temperament (bonus earned or what is missing), if it has a preference. */
  temperament?: string | null
}

export interface PenInspectorFact {
  label: string
  value: string
  /** 0..100 when the fact is a store filling up or running down. */
  share?: number
  tone?: 'good' | 'warn' | 'bad' | 'plain'
}

export interface PenInspectorView {
  title: string
  summary: string
  facts: PenInspectorFact[]
  /** What is wrong with the pen, as short sentences. */
  problems: string[]
  rows: PenInspectorRow[]
}

/** Residents listed on the card; the rest are counted. */
const MAX_ROWS = 5

export class ToolBelt {
  private belt: HTMLDivElement
  private nav: HTMLElement
  private inspector: HTMLDivElement
  private slots = new Map<string, HTMLButtonElement>()
  private onUse: (id: string) => void = () => {}
  private lastInspector = ''

  constructor() {
    this.belt = el('div')
    this.belt.id = 'tool-belt'
    this.belt.setAttribute('role', 'toolbar')
    this.belt.setAttribute('aria-label', 'Actions')
    this.nav = document.getElementById('park-nav') ?? el('nav')
    this.inspector = el('div')
    this.inspector.id = 'pen-inspector'
    document.body.append(this.belt, this.inspector)
  }

  public setOnUse(callback: (id: string) => void): void {
    this.onUse = callback
  }

  /** Fill the bottom bar with field actions and the top bar with menus. */
  public setSlots(actions: readonly ToolBeltSlot[], menus: readonly ToolBeltSlot[]): void {
    this.slots.clear()
    this.belt.replaceChildren(...actions.flatMap((s) => this.makeSlot(s)))
    this.nav.replaceChildren(...menus.flatMap((s) => this.makeSlot(s)))
  }

  private makeSlot(slot: ToolBeltSlot): HTMLElement[] {
    const node = el('button', 'tb-slot')
    node.type = 'button'
    node.dataset.tool = slot.id
    node.title = slot.key ? `${slot.about} (${slot.key})` : slot.about
    node.setAttribute('aria-label', slot.key ? `${slot.label} (${slot.key})` : slot.label)
    node.setAttribute('aria-pressed', 'false')
    node.append(icon(slot.icon), el('span', 'tb-label', slot.label))
    if (slot.key) node.append(el('span', 'tb-key', slot.key))
    node.addEventListener('click', () => this.onUse(slot.id))
    this.slots.set(slot.id, node)
    return slot.gap ? [el('span', 'tb-gap'), node] : [node]
  }

  /** Show a picture (the food in hand) in place of a slot's icon, or its own icon with null. */
  public setPicture(id: string, fallback: IconName, picture: string | null): void {
    const slot = this.slots.get(id)
    const first = slot?.firstElementChild
    if (!slot || !first) return
    const shown = first.classList.contains('tb-food') ? first.textContent : null
    if (shown === picture) return
    first.replaceWith(picture ? el('span', 'tb-food', picture) : icon(fallback))
  }

  public setActive(ids: ReadonlySet<string>): void {
    for (const [id, node] of this.slots) {
      node.classList.toggle('active', ids.has(id))
      node.setAttribute('aria-pressed', String(ids.has(id)))
    }
  }

  public setVisible(visible: boolean): void {
    this.belt.style.display = visible ? '' : 'none'
    this.nav.style.display = visible ? '' : 'none'
    if (!visible) this.inspector.style.display = 'none'
  }

  /** Show a description of the pen being looked into, or hide the card with null. */
  public setPen(view: PenInspectorView | null): void {
    const signature = view ? JSON.stringify(view) : ''
    if (signature === this.lastInspector) return
    this.lastInspector = signature
    if (!view) {
      this.inspector.style.display = 'none'
      return
    }
    const title = el('div', 'pi-title', view.title)
    title.append(el('small', undefined, view.summary))
    const facts = el('div', 'pi-facts')
    for (const f of view.facts) {
      facts.append(
        el('span', undefined, f.label),
        f.share === undefined ? el('span') : meter(f.share, f.tone ?? 'plain'),
        el('b', undefined, f.value)
      )
    }
    this.inspector.replaceChildren(title, facts)
    for (const p of view.problems) {
      const line = el('div', 'pi-problem')
      line.append(icon('warn'), el('span', undefined, p))
      this.inspector.append(line)
    }
    for (const r of view.rows.slice(0, MAX_ROWS)) {
      const node = el('div', 'pi-row')
      const top = el('div', 'pi-row-top')
      top.append(
        el('span', undefined, r.name),
        el('span', undefined, `${Math.round(r.quality * 100)}% suited`)
      )
      const bars = el('div', 'pi-bars')
      bars.append('Fed', meter(r.fullness), 'Mood', meter(r.happiness))
      node.append(top, bars)
      if (r.temperament) node.append(el('div', 'pi-temper', r.temperament))
      this.inspector.append(node)
    }
    const more = view.rows.length - MAX_ROWS
    if (more > 0) this.inspector.append(el('div', 'pi-row', `and ${more} more`))
    this.inspector.style.display = 'block'
  }
}
