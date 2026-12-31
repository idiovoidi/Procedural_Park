/**
 * Employees panel
 * Hire people, see how each is getting on, train them and choose their pens. Pure view: the
 * numbers and words come from StaffUIManager.
 */

import { penLabel } from '@systems/park'
import type { Job, StaffStatus } from '@systems/staff'
import { balanceTag, button, Dialog, el, icon, meter, setMeter, setText } from '../kit'
import { jobIcon } from './job-icons'
import './staff-panel.css'

export interface StaffJobView {
  job: Job
  title: string
  about: string
  /** What another level brings. */
  gain: string
  cost: number
  /** Why nobody can be hired for it yet, or null. */
  lock: string | null
}

export interface StaffMemberView {
  id: string
  name: string
  job: Job
  level: number
  status: StaffStatus
  /** What they are doing, or why they aren't. */
  doing: string
  /** What their work brings at this level. */
  brings: string
  /** "Learns faster with aquatic creatures" */
  favourite: string
  /** Coins a cycle. */
  wage: number
  /** Practice toward the next level, 0 to 100. */
  practice: number
  trainCost: number
  /** What the next level brings. */
  next: string
  /** Why they can't be trained yet (coins aside), or null. */
  trainLock: string | null
  pens: string[]
  round: number
}

export interface StaffPanelView {
  balance: number
  jobs: StaffJobView[]
  team: StaffMemberView[]
  pens: Array<{ id: string; residents: number }>
  /** One line on what the whole team costs and brings. */
  summary: string
  /** What the team does while the player is away, and did the last time. */
  away: string
  /** People ready to be trained that the coins stretch to. */
  ready: number
  /** Breeders' assistants, who are hired and managed at their den. */
  assistants: Array<{ penId: string; doing: string }>
}

export interface StaffPanelCallbacks {
  onHire: (job: Job) => void
  onDismiss: (id: string) => void
  onTrain: (id: string) => void
  onTrainReady: () => void
  /** Put a pen on someone's round, or take it off. */
  onRound: (id: string, penId: string, on: boolean) => void
  onOpenDen: () => void
}

export class StaffPanel extends Dialog {
  private callbacks: StaffPanelCallbacks = {
    onHire: () => {},
    onDismiss: () => {},
    onTrain: () => {},
    onTrainReady: () => {},
    onRound: () => {},
    onOpenDen: () => {},
  }
  private readonly balance = balanceTag()
  private lastView: StaffPanelView | null = null
  private signature = ''
  /** Whose pens are being chosen. */
  private choosing: string | null = null
  /** Who has been asked to leave, waiting for a second click. */
  private leaving: string | null = null
  private bars = new Map<string, HTMLElement>()

  constructor() {
    super({ id: 'staff-panel', title: 'Employees', icon: 'staff', size: 'wide' })
    this.headerSide.append(this.balance.node)
  }

  public setCallbacks(callbacks: StaffPanelCallbacks): void {
    this.callbacks = callbacks
  }

  protected override onOpen(): void {
    if (this.lastView) this.render(this.lastView)
  }

  protected override onClose(): void {
    this.choosing = null
    this.leaving = null
    this.signature = ''
  }

  public render(view: StaffPanelView): void {
    this.lastView = view
    this.balance.set(view.balance)
    if (!this.isOpen()) return
    // The balance and practice move all the time: only what else changed rebuilds the list.
    const signature = JSON.stringify([
      view.jobs.map((j) => [j, view.balance >= j.cost]),
      view.team.map((m) => [{ ...m, practice: 0 }, view.balance >= m.trainCost]),
      view.pens,
      view.summary,
      view.away,
      view.ready,
      view.assistants,
      this.choosing,
      this.leaving,
    ])
    if (signature !== this.signature) {
      this.signature = signature
      this.rebuild(view)
    }
    for (const m of view.team) {
      const bar = this.bars.get(m.id)
      if (bar) setMeter(bar, m.practice, m.practice >= 100 ? 'good' : 'plain')
    }
  }

  private redraw(): void {
    if (this.lastView) this.render(this.lastView)
  }

  private rebuild(view: StaffPanelView): void {
    this.bars.clear()
    const jobs = el('div', 'staff-jobs')
    jobs.append(...view.jobs.map((j) => this.jobCard(j, view.balance)))
    const nodes: HTMLElement[] = [jobs]

    const head = el('div', 'section-head staff-head')
    head.append(el('h3', undefined, view.team.length > 0 ? `Your team: ${view.team.length}` : ''))
    if (view.ready > 1) {
      head.append(
        button(`Train all ${view.ready} who are ready`, {
          kind: 'main',
          icon: 'star',
          onClick: this.act(() => this.callbacks.onTrainReady()),
        })
      )
    }
    if (view.team.length > 0) nodes.push(head, summaryLine(view.summary), summaryLine(view.away))
    else if (view.pens.length === 0) {
      nodes.push(el('p', 'note staff-first', 'Build a closed pen first, so they have work to do.'))
    } else {
      nodes.push(el('p', 'note staff-first', 'Nobody works here yet. Hire your first keeper.'))
    }
    for (const m of view.team) nodes.push(this.member(m, view))
    for (const a of view.assistants) {
      const line = el('div', 'row staff-row sp-row')
      line.append(
        icon('breed', 'staff-job'),
        words("Breeders' assistant", penLabel(a.penId), a.doing)
      )
      const side = el('div', 'row-side')
      side.append(
        button('Go to the den', {
          kind: 'quiet',
          onClick: this.act(() => this.callbacks.onOpenDen()),
        })
      )
      line.append(side)
      nodes.push(line)
    }
    this.body.replaceChildren(...nodes)
  }

  private jobCard(j: StaffJobView, balance: number): HTMLElement {
    const card = el('section', 'staff-card')
    card.dataset.job = j.job
    const top = el('div', 'staff-card-top')
    top.append(jobIcon(j.job, 'staff-job'), el('b', undefined, j.title))
    card.append(top, el('p', undefined, j.about), el('p', 'staff-gain', j.gain))
    if (j.lock) {
      const lock = el('p', 'staff-lock')
      lock.append(icon('lock'), el('span', undefined, j.lock))
      card.append(lock)
    } else {
      const hire = button('', {
        kind: 'main',
        disabled: balance < j.cost,
        title: balance < j.cost ? 'Not enough coins yet' : undefined,
        onClick: this.act(() => this.callbacks.onHire(j.job)),
      })
      setText(hire, `Hire 🪙 ${j.cost.toLocaleString('en-US')}`)
      card.append(hire)
    }
    return card
  }

  private member(m: StaffMemberView, view: StaffPanelView): HTMLElement {
    const wrap = el('div', 'staff-member')
    const line = el('div', 'row staff-row sp-row')
    line.dataset.id = m.id
    line.dataset.status = m.status

    const name = words(m.name, `Level ${m.level} ${m.job}`, m.doing)
    if (m.status !== 'working') name.lastElementChild?.classList.add('staff-trouble')
    name.append(el('div', 'row-detail', m.brings))

    const pens = el('div', 'staff-pens')
    pens.append(
      icon('fence'),
      el('span', undefined, m.pens.length > 0 ? m.pens.map(penLabel).join(', ') : 'No pen yet'),
      button(this.choosing === m.id ? 'Done' : 'Change', {
        kind: 'quiet',
        title: `Choose ${m.name}'s pens`,
        onClick: this.act(() => {
          this.choosing = this.choosing === m.id ? null : m.id
          this.leaving = null
          this.redraw()
        }),
      })
    )
    name.append(pens)

    const side = el('div', 'row-side staff-side')
    const bar = meter(m.practice, 'plain')
    bar.title = 'Practice toward the next level'
    this.bars.set(m.id, bar)
    side.append(bar)
    if (m.trainLock) side.append(el('span', 'row-detail', m.trainLock))
    else {
      const train = button('', {
        kind: 'main',
        disabled: view.balance < m.trainCost,
        title: m.next,
        onClick: this.act(() => this.callbacks.onTrain(m.id)),
      })
      setText(train, `Train 🪙 ${m.trainCost.toLocaleString('en-US')}`)
      side.append(train)
    }
    line.append(jobIcon(m.job, 'staff-job'), name, side)
    wrap.append(line)
    if (this.choosing === m.id) wrap.append(this.chooser(m, view))
    return wrap
  }

  /** The pens to choose from, and what else there is to know or do about this person. */
  private chooser(m: StaffMemberView, view: StaffPanelView): HTMLElement {
    const box = el('div', 'staff-chooser')
    const full = m.pens.length >= m.round
    const room = `${m.name} can look after ${m.round} pen${m.round === 1 ? '' : 's'}`
    box.append(el('p', 'note', full && m.round < view.pens.length ? `${room}. ${m.next}.` : room))
    const chips = el('div', 'staff-chips')
    for (const pen of view.pens) {
      const on = m.pens.includes(pen.id)
      const other = view.team.find(
        (o) => o.id !== m.id && o.job === m.job && o.pens.includes(pen.id)
      )
      const lives = pen.residents === 0 ? 'empty' : `${pen.residents} inside`
      const chip = button(`${penLabel(pen.id)}, ${other ? `with ${other.name}` : lives}`, {
        icon: on ? 'check' : undefined,
        kind: on ? undefined : 'quiet',
        // One pen each: choosing another swaps it.
        disabled: !on && full && m.round > 1,
        onClick: this.act(() => {
          if (!on && full) this.callbacks.onRound(m.id, m.pens[0], false)
          this.callbacks.onRound(m.id, pen.id, !on)
        }),
      })
      chip.setAttribute('aria-pressed', String(on))
      chips.append(chip)
    }
    const foot = el('div', 'staff-foot')
    const sure = this.leaving === m.id
    foot.append(
      el('span', 'row-detail', `${m.favourite}. Wage: ${m.wage} a minute.`),
      button(sure ? `Yes, let ${m.name} go` : 'Let go', {
        kind: sure ? 'danger' : 'quiet',
        title: 'Their training goes with them',
        onClick: this.act(() => {
          if (sure) {
            this.leaving = null
            this.choosing = null
            this.callbacks.onDismiss(m.id)
          } else {
            this.leaving = m.id
            this.redraw()
          }
        }),
      })
    )
    box.append(chips, foot)
    return box
  }
}

function words(name: string, rank: string, doing: string): HTMLElement {
  const node = el('div', 'row-words')
  const title = el('div', 'row-name', name)
  title.append(el('span', 'tag', rank))
  node.append(title, el('div', 'row-detail', doing))
  return node
}

const summaryLine = (text: string): HTMLElement => el('p', 'note', text)
