import type { WeaponId } from '@core/constants/weapon-config'
import { el } from '@ui/kit'
import './weapons.css'

export type Aim =
  /** Nothing in the way, a wild creature, one that the next hit can kill, or one that is safe. */
  'free' | 'target' | 'mortal' | 'friend'

export interface SightView {
  weapon: WeaponId
  aim: Aim
  /** 0 wide open .. 1 closed in: how far it is drawn, or how cool it is. */
  steady: number
  ready: boolean
}

const WORDS: Partial<Record<Aim, string>> = {
  mortal: 'The next hit can kill it',
  friend: 'Safe: this one belongs to a park',
}

/** The marks round the middle of the screen while a weapon is up. */
export class Sight {
  private readonly node = el('div')
  private readonly words = el('div', 'ws-words')
  private last = ''

  constructor() {
    this.node.id = 'weapon-sight'
    this.node.classList.add('hidden')
    this.node.append(
      ...['n', 'e', 's', 'w', 'dot', 'hit'].map((c) => el('i', `ws-${c}`)),
      this.words
    )
    document.body.append(this.node)
  }

  public show(view: SightView | null): void {
    document.body.classList.toggle('weapon-out', view !== null)
    this.node.classList.toggle('hidden', view === null)
    if (!view) return
    this.node.style.setProperty('--steady', view.steady.toFixed(2))
    const { weapon, aim, ready } = view
    const signature = `${weapon} ${aim} ${ready}`
    if (signature === this.last) return
    this.last = signature
    Object.assign(this.node.dataset, { weapon, aim, ready })
    this.words.textContent = WORDS[aim] ?? ''
  }

  /** A shot landed. */
  public hit(strong: boolean): void {
    const mark = this.node.querySelector<HTMLElement>('.ws-hit')
    if (!mark) return
    mark.classList.toggle('strong', strong)
    mark.classList.remove('on')
    // Start its animation over
    void mark.offsetWidth
    mark.classList.add('on')
  }
}
