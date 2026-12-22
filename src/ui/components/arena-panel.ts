/**
 * Arena panel
 * Modal for the optional auto-battler: pick up to three adults, fight the ladder for coins, and
 * duel a friend. Pure view: it renders what it is given and reports clicks.
 */

import { button, Dialog, el, row } from '../kit'

export interface ArenaFighterRow {
  id: string
  name: string
  description: string
  selected: boolean
  /** Combat summary, e.g. "HP 80 · hits 2 · gore". */
  combat: string
  disabled: boolean
}

export interface ArenaRungRow {
  rung: number
  state: 'open' | 'beaten' | 'locked'
  reward: string
}

export interface ArenaPanelView {
  fighters: ArenaFighterRow[]
  selectedCount: number
  teamSize: number
  ladder: ArenaRungRow[]
  /** The last fight, as lines to show (empty if none yet). */
  report: { title: string; lines: string[]; won: boolean | null } | null
  duel: {
    connected: boolean
    waiting: boolean
    incoming: string | null
  }
}

export interface ArenaPanelCallbacks {
  onToggle: (creatureId: string) => void
  onFight: (rung: number) => void
  onChallenge: () => void
  onCancelDuel: () => void
  onAcceptDuel: () => void
  onDeclineDuel: () => void
}

export class ArenaPanel extends Dialog {
  private callbacks: ArenaPanelCallbacks = {
    onToggle: () => {},
    onFight: () => {},
    onChallenge: () => {},
    onCancelDuel: () => {},
    onAcceptDuel: () => {},
    onDeclineDuel: () => {},
  }
  private lastView: ArenaPanelView | null = null
  private signature = ''

  constructor() {
    super({ id: 'arena-panel', title: 'Arena', icon: 'arena' })
  }

  public setCallbacks(callbacks: ArenaPanelCallbacks): void {
    this.callbacks = callbacks
  }

  protected override onOpen(): void {
    if (this.lastView) this.render(this.lastView)
  }

  public render(view: ArenaPanelView): void {
    this.lastView = view
    if (!this.isOpen()) return
    const signature = JSON.stringify(view)
    if (signature === this.signature) return
    this.signature = signature

    const act = (label: string, onClick: () => void, disabled = false) =>
      button(label, { disabled, onClick: this.act(onClick) })

    const nodes: HTMLElement[] = [
      el(
        'p',
        'note',
        'Optional: no creature is ever lost. Pick adults, then fight. Stats come from the same traits that matter in the park.'
      ),
      el('h3', undefined, `Your team (${view.selectedCount}/${view.teamSize})`),
    ]
    if (view.fighters.length === 0) nodes.push(el('p', 'note', 'You have no adult creatures yet.'))
    for (const f of view.fighters) {
      nodes.push(
        row(
          f.selected ? 'ap-row selected' : 'ap-row',
          f.name,
          `${f.description} · ${f.combat}`,
          act(
            f.selected ? 'Remove' : 'Pick',
            () => this.callbacks.onToggle(f.id),
            f.disabled && !f.selected
          )
        )
      )
    }

    nodes.push(el('h3', undefined, 'Ladder'))
    for (const r of view.ladder) {
      const label = r.state === 'beaten' ? 'Fight again' : r.state === 'open' ? 'Fight' : 'Locked'
      nodes.push(
        row(
          'ap-row',
          `Rung ${r.rung}${r.state === 'beaten' ? ', beaten' : ''}`,
          r.reward,
          act(
            label,
            () => this.callbacks.onFight(r.rung),
            r.state === 'locked' || view.selectedCount === 0
          )
        )
      )
    }

    if (view.report) {
      nodes.push(el('h3', undefined, view.report.title))
      const pre = el('div', 'ap-report')
      pre.textContent = view.report.lines.join('\n')
      pre.classList.add(
        view.report.won === true ? 'win' : view.report.won === false ? 'loss' : 'even'
      )
      nodes.push(pre)
    }

    nodes.push(el('h3', undefined, 'Duel a friend'))
    if (!view.duel.connected) {
      nodes.push(
        el(
          'p',
          'note',
          'Go online with a friend first (M). Both of you run the same seeded fight, so you see the same result.'
        )
      )
    }
    if (view.duel.incoming) {
      nodes.push(
        row(
          'ap-row',
          'Your friend challenges you',
          `Their team: ${view.duel.incoming}. Answer with the team you picked.`,
          act('Accept', () => this.callbacks.onAcceptDuel(), view.selectedCount === 0),
          act('Decline', () => this.callbacks.onDeclineDuel())
        )
      )
    }
    nodes.push(
      row(
        'ap-row',
        view.duel.waiting ? 'Waiting for your friend…' : 'Challenge with your team',
        'No coins change hands: bragging rights only.',
        view.duel.waiting
          ? act('Cancel', () => this.callbacks.onCancelDuel())
          : act(
              'Challenge',
              () => this.callbacks.onChallenge(),
              !view.duel.connected || view.selectedCount === 0
            )
      )
    )
    this.body.replaceChildren(...nodes)
  }
}
