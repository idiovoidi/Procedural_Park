/**
 * Staff panel
 * Modal listing the pens with their keeper (or none), with Hire and Dismiss buttons. Pure view.
 */

import { penLabel } from '@systems/park'
import { button, Dialog, el, row } from '../kit'

export interface StaffPenRow {
  penId: string
  residents: number
  keeper: boolean
  unpaid: boolean
}

export interface StaffPanelView {
  pens: StaffPenRow[]
  hireCost: number
  wage: number
  balance: number
}

export interface StaffPanelCallbacks {
  onHire: (penId: string) => void
  onDismiss: (penId: string) => void
}

export class StaffPanel extends Dialog {
  private callbacks: StaffPanelCallbacks = { onHire: () => {}, onDismiss: () => {} }
  private lastView: StaffPanelView | null = null
  private signature = ''

  constructor() {
    super({ id: 'staff-panel', title: 'Keepers', icon: 'staff' })
  }

  public setCallbacks(callbacks: StaffPanelCallbacks): void {
    this.callbacks = callbacks
  }

  protected override onOpen(): void {
    if (this.lastView) this.render(this.lastView)
  }

  public render(view: StaffPanelView): void {
    this.lastView = view
    if (!this.isOpen()) return
    const signature = JSON.stringify(view)
    if (signature === this.signature) return
    this.signature = signature

    const nodes: HTMLElement[] = [
      el(
        'p',
        'note',
        `A keeper looks after one pen: fills its troughs from your bag or by buying food, empties the bin and cheers the creatures up. 🪙 ${view.hireCost} to hire, then 🪙 ${view.wage} a minute.`
      ),
    ]
    if (view.pens.length === 0) nodes.push(el('p', 'note', 'Build a closed pen first.'))
    for (const p of view.pens) {
      const lives = `${p.residents} creature${p.residents === 1 ? '' : 's'}`
      const status = !p.keeper
        ? ''
        : p.unpaid
          ? ', keeper unpaid and not working'
          : ', has a keeper'
      nodes.push(
        row(
          'sp-row',
          penLabel(p.penId),
          `${lives}${status}`,
          button(p.keeper ? 'Dismiss' : 'Hire', {
            kind: p.keeper ? 'quiet' : undefined,
            disabled: !p.keeper && view.balance < view.hireCost,
            onClick: this.act(() =>
              p.keeper ? this.callbacks.onDismiss(p.penId) : this.callbacks.onHire(p.penId)
            ),
          })
        )
      )
    }
    this.body.replaceChildren(...nodes)
  }
}
