import { chanceWord } from '@systems/encounter'
import { el, keyCap, meter } from '@ui/kit'
import './encounter.css'

export interface BoardView {
  /** The creature the crate would hit, or the nearest one that could be reached. */
  creature: {
    name: string
    rarity: string
    /** 0..1 of its strength left. */
    strength: number
    /** What it is up to, in words. */
    doing: string
  } | null
  /** 0..1 while the line meets a creature, else null. */
  chance: number | null
  /** What the player can press, until they have done it once. */
  keys: ReadonlyArray<readonly [key: string, does: string]>
}

const SVG = 'http://www.w3.org/2000/svg'
const RADIUS = 27
const ROUND = 2 * Math.PI * RADIUS

/**
 * What shows while a crate is in hand: the chance as a ring round the crosshair, and a board
 * above the belt with the creature's strength and mood.
 */
export class CrateBoard {
  private readonly ring = el('div')
  private readonly board = el('div')
  private readonly fill: SVGCircleElement
  private readonly words = el('div', 'cr-words')
  private last = ''

  constructor() {
    this.ring.id = 'crate-ring'
    const svg = document.createElementNS(SVG, 'svg')
    svg.setAttribute('viewBox', '0 0 64 64')
    const circle = () => {
      const c = document.createElementNS(SVG, 'circle')
      c.setAttribute('cx', '32')
      c.setAttribute('cy', '32')
      c.setAttribute('r', String(RADIUS))
      svg.append(c)
      return c
    }
    circle()
    this.fill = circle()
    this.fill.classList.add('cr-fill')
    this.ring.append(svg, this.words)
    this.board.id = 'crate-board'
    this.ring.classList.add('hidden')
    this.board.classList.add('hidden')
    document.body.append(this.ring, this.board)
  }

  public show(view: BoardView | null): void {
    document.body.classList.toggle('crate-out', view !== null)
    this.ring.classList.toggle('hidden', view === null)
    this.board.classList.toggle('hidden', view === null)
    if (!view) {
      this.last = ''
      return
    }
    const percent = view.chance === null ? null : Math.round(view.chance * 100)
    const signature = JSON.stringify([view, percent])
    if (signature === this.last) return
    this.last = signature

    this.ring.dataset.tone =
      percent === null ? 'none' : percent >= 60 ? 'good' : percent >= 25 ? 'warn' : 'bad'
    this.fill.style.strokeDasharray = `${((percent ?? 0) / 100) * ROUND} ${ROUND}`
    if (percent === null) this.words.replaceChildren()
    else {
      this.words.replaceChildren(
        el('b', undefined, `${percent}%`),
        el('span', undefined, chanceWord(view.chance ?? 0))
      )
    }

    const nodes: HTMLElement[] = []
    const { creature } = view
    if (creature) {
      const title = el('div', 'cr-title', creature.name)
      title.append(el('small', `rarity-${creature.rarity}`, creature.rarity))
      const state = el('div', 'cr-state')
      state.append(meter(creature.strength * 100), el('span', undefined, creature.doing))
      nodes.push(title, state)
    } else nodes.push(el('div', 'cr-state', 'Aim at a wild creature'))
    if (view.keys.length > 0) {
      const keys = el('div', 'cr-keys')
      for (const [key, does] of view.keys) {
        const item = el('span')
        item.append(keyCap(key), ` ${does}`)
        keys.append(item)
      }
      nodes.push(keys)
    }
    this.board.replaceChildren(...nodes)
  }
}
