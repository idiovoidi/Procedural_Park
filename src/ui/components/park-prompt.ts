/**
 * Park prompt
 * The line above the tool belt. With a wild creature ahead it names it and shows what can be done
 * right now and how far it trusts the player; otherwise it can show the next step for a new park.
 */

import { el, keyCap, meter } from '../kit'

export interface PromptAction {
  key: string
  label: string
  /** False when it isn't possible yet (too far, not trusted): shown faded. */
  ready: boolean
}

export type PromptView =
  | {
      kind: 'creature'
      name: string
      rarity: string
      distance: number
      /** 0..100 of what it takes to be crated. */
      trust: number
      actions: PromptAction[]
    }
  | {
      kind: 'person'
      name: string
      /** "Level 4 vet" */
      job: string
      doing: string
      /** They can't get on with their work. */
      trouble: boolean
      actions: PromptAction[]
    }
  | { kind: 'hint'; text: string; keys: string[] }
  /** Something to use, by key or by pressing the line itself. */
  | {
      kind: 'use'
      key: string
      text: string
      /** Someone there to talk to, and what they say. */
      who?: string
      line?: string
    }

export class ParkPrompt {
  private readonly node: HTMLDivElement
  private last = ''
  /** The `use` line was pressed. */
  public onUse: () => unknown = () => {}

  constructor() {
    this.node = el('div', 'hidden')
    this.node.id = 'park-prompt'
    this.node.addEventListener('click', () => {
      if (this.node.classList.contains('usable')) this.onUse()
    })
    document.body.append(this.node)
  }

  public show(view: PromptView | null): void {
    const signature = JSON.stringify(view)
    if (signature === this.last) return
    this.last = signature
    this.node.classList.toggle('hidden', view === null)
    this.node.classList.toggle('usable', view?.kind === 'use')
    if (!view) return

    if (view.kind === 'use') {
      const line = el('div', 'pp-use')
      line.append(keyCap(view.key), view.text)
      if (!view.who || !view.line) {
        this.node.replaceChildren(line)
        return
      }
      const said = el('p', 'pp-said', `“${view.line}”`)
      this.node.replaceChildren(el('div', 'pp-title', view.who), said, line)
      return
    }

    if (view.kind === 'hint') {
      const line = el('div')
      // Keys in the text are written [J] and drawn as key caps.
      for (const part of view.text.split(/(\[[^\]]+\])/)) {
        line.append(part.startsWith('[') ? keyCap(part.slice(1, -1)) : part)
      }
      this.node.replaceChildren(line)
      return
    }

    const title = el('div', 'pp-title', view.name)
    const nodes: HTMLElement[] = [title]
    if (view.kind === 'person') {
      title.append(el('small', undefined, view.job))
      nodes.push(el('div', view.trouble ? 'pp-trouble' : undefined, view.doing))
    } else {
      const sub = el('small', undefined, `${view.distance} m,`)
      sub.append(' ', el('span', `rarity-${view.rarity}`, view.rarity))
      title.append(sub)
    }
    if (view.kind === 'creature' && view.trust > 0) {
      const trust = el('div', 'pp-trust')
      trust.append('Trust', meter(view.trust, view.trust >= 100 ? 'good' : 'plain'))
      if (view.trust >= 100) trust.append('ready to crate')
      nodes.push(trust)
    }
    const actions = el('div', 'pp-actions')
    for (const a of view.actions) {
      const span = el('span', a.ready ? undefined : 'off')
      span.append(keyCap(a.key), ` ${a.label}`)
      actions.append(span)
    }
    nodes.push(actions)
    this.node.replaceChildren(...nodes)
  }
}
