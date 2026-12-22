/**
 * Small DOM helpers shared by every panel. Text always goes in as text, never as HTML, because
 * creature names can come from imported cards.
 */

import { type IconName, icon, isIcon } from './icons'

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) setText(node, text)
  return node
}

const COIN = '🪙'

/** Set an element's text, drawing each 🪙 as the game's own coin. */
export function setText(node: Element, text: string): void {
  if (!text.includes(COIN)) {
    node.textContent = text
    return
  }
  const parts = text.split(COIN)
  node.replaceChildren(
    ...parts.flatMap((part, i): Node[] => {
      const words = document.createTextNode(i > 0 ? part.replace(/^ /, '') : part)
      return i > 0 ? [coin(), words] : [words]
    })
  )
}

/** The coin that stands before a price. Read out as "coins". */
export function coin(): HTMLElement {
  const node = document.createElement('i')
  node.className = 'coin'
  node.setAttribute('role', 'img')
  node.setAttribute('aria-label', 'coins')
  return node
}

export interface ButtonOptions {
  icon?: IconName
  /** `main` for the one thing to do here, `quiet` for a step aside, `danger` for a loss. */
  kind?: 'main' | 'quiet' | 'danger'
  disabled?: boolean
  title?: string
  onClick?: () => void
}

export function button(label: string, options: ButtonOptions = {}): HTMLButtonElement {
  const node = document.createElement('button')
  node.type = 'button'
  node.className = `btn ${options.kind ?? ''}`.trim()
  if (options.icon) node.append(icon(options.icon))
  node.append(el('span', undefined, label))
  if (options.title) node.title = options.title
  node.disabled = options.disabled ?? false
  if (options.onClick) node.addEventListener('click', options.onClick)
  return node
}

/** A row in a list: a name, a line under it, and actions on the right. */
export function row(
  className: string,
  name: string,
  detail: string,
  ...actions: Array<HTMLElement | string>
): HTMLDivElement {
  const node = el('div', `row ${className}`.trim())
  const words = el('div', 'row-words')
  words.append(el('div', 'row-name', name))
  if (detail) words.append(el('div', 'row-detail', detail))
  node.append(words)
  if (actions.length > 0) {
    const side = el('div', 'row-side')
    side.append(...actions)
    node.append(side)
  }
  return node
}

/** A bar from 0 to 100, coloured by how good the value is unless a tone is given. */
export function meter(value: number, tone?: 'good' | 'warn' | 'bad' | 'plain'): HTMLElement {
  const node = el('span', 'meter')
  node.append(el('i'))
  setMeter(node, value, tone)
  return node
}

export function setMeter(
  node: HTMLElement,
  value: number,
  tone: 'good' | 'warn' | 'bad' | 'plain' = value >= 60 ? 'good' : value >= 30 ? 'warn' : 'bad'
): void {
  const fill = node.firstElementChild as HTMLElement | null
  if (!fill) return
  fill.style.width = `${Math.max(0, Math.min(100, Math.round(value)))}%`
  node.dataset.tone = tone
}

/** A key cap: "J". */
export function keyCap(key: string): HTMLElement {
  return el('kbd', undefined, key)
}

/** An icon by a name that may not be one (from data), or nothing. */
export function maybeIcon(name: string): SVGSVGElement | null {
  return isIcon(name) ? icon(name) : null
}
