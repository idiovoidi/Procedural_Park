/**
 * Contract Board panel
 * Modal listing the open contracts: what the buyer wants, what it pays, how long it stays, and a
 * button per owned creature that fits. Pure view: it renders what it is given and reports clicks.
 * Rows are rebuilt only when the contracts or matching creatures change; the countdowns are
 * patched in place so clicks are never swallowed by a redraw.
 */

import { button, Dialog, el, row } from '../kit'

export interface ContractCandidateView {
  id: string
  name: string
  description: string
}

export interface ContractRowView {
  id: string
  /** The requirements in plain words. */
  title: string
  reward: number
  secondsLeft: number
  candidates: ContractCandidateView[]
}

export interface ContractBoardView {
  contracts: ContractRowView[]
}

export interface ContractBoardCallbacks {
  onDeliver: (contractId: string, creatureId: string) => void
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60)
  return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min left` : `${m} min left`
}

/** "has tail · large size" reads better as "Has tail, large size". */
function sentence(title: string): string {
  const words = title.split(' · ').join(', ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** Creatures offered per contract; more would bury the next contract. */
const MAX_OFFERED = 4

export class ContractBoardPanel extends Dialog {
  private callbacks: ContractBoardCallbacks = { onDeliver: () => {} }
  private lastView: ContractBoardView | null = null
  private signature = ''
  private times = new Map<string, HTMLElement>()

  constructor() {
    super({ id: 'contract-board', title: 'Contracts', icon: 'board' })
  }

  public setCallbacks(callbacks: ContractBoardCallbacks): void {
    this.callbacks = callbacks
  }

  protected override onOpen(): void {
    if (this.lastView) this.render(this.lastView)
  }

  public render(view: ContractBoardView): void {
    this.lastView = view
    if (!this.isOpen()) return

    const signature = view.contracts
      .map(
        (c) =>
          `${c.id}:${c.reward}:${c.title}:${c.candidates.map((x) => `${x.id}/${x.name}`).join(',')}`
      )
      .join('|')
    if (signature !== this.signature || this.body.childElementCount === 0) {
      this.signature = signature
      this.rebuild(view)
    }
    for (const c of view.contracts) {
      const t = this.times.get(c.id)
      if (t) t.textContent = formatTime(c.secondsLeft)
    }
  }

  private rebuild(view: ContractBoardView): void {
    this.times.clear()
    const nodes: HTMLElement[] = [
      el(
        'p',
        'note',
        'Buyers pay far more than the market for the right creature. Breed toward a request, then deliver an adult.'
      ),
    ]
    if (view.contracts.length === 0) nodes.push(el('p', 'note', 'No contracts are posted yet.'))
    // One you can fill right now comes first.
    const ready = view.contracts.filter((c) => c.candidates.length > 0)
    const rest = view.contracts.filter((c) => c.candidates.length === 0)
    for (const c of [...ready, ...rest]) {
      const node = row(
        'contract',
        sentence(c.title),
        formatTime(c.secondsLeft),
        ...c.candidates.slice(0, MAX_OFFERED).map((x) =>
          button(`Deliver ${x.name}`, {
            kind: 'main',
            title: x.description,
            onClick: this.act(() => this.callbacks.onDeliver(c.id, x.id)),
          })
        ),
        ...(c.candidates.length === 0 ? [el('span', 'row-detail', 'None of yours fits yet')] : []),
        el('span', 'price', `🪙 ${c.reward.toLocaleString('en-US')}`)
      )
      node.dataset.contract = c.id
      this.times.set(c.id, node.querySelector('.row-detail') as HTMLElement)
      nodes.push(node)
    }
    this.body.replaceChildren(...nodes)
  }
}
