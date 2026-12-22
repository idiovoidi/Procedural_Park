/**
 * Breeding Panel
 * Modal for the breeding den: choose a den pen and two parents, see why a pair is refused or
 * what it can produce, start a breeding, and watch eggs hatch. A pure view: it renders the
 * data it is given and reports choices through callbacks. All text goes in via textContent.
 *
 * Like the market panel, it only rebuilds its DOM when its structure changes, and otherwise
 * patches numbers in place, because progress bars update every second and a rebuild would
 * swallow clicks.
 */

import { balanceTag, button, Dialog, el, meter, row, setMeter, setText } from '../kit'

export interface BreedingDenOption {
  penId: string
  label: string
}

export interface BreedingCandidate {
  id: string
  label: string
}

export interface BreedingSample {
  name: string
  detail: string
}

export interface BreedingJobRow {
  id: number
  label: string
  /** 0..1 */
  progress: number
  secondsLeft: number
}

/** The breeders' assistant for the chosen den pen. */
export interface BreedingAssistantView {
  hired: boolean
  hireCost: number
  wagePerFeed: number
  canAffordHire: boolean
  /** Target id ('' is none) and the choices for it. */
  targetId: string
  targets: Array<{ id: string; label: string }>
  /** What the assistant is doing now, in one line. */
  status: string
}

export interface BreedingView {
  balance: number
  dens: BreedingDenOption[]
  penId: string | null
  candidates: BreedingCandidate[]
  parentA: string | null
  parentB: string | null
  /** Why the chosen pair can't breed (empty when they can). */
  problems: string[]
  cost: number | null
  /** Human-readable odds lines for the chosen pair. */
  odds: string[]
  samples: BreedingSample[]
  canBreed: boolean
  jobs: BreedingJobRow[]
  /** Absent when no den pen is chosen. */
  assistant?: BreedingAssistantView
}

export interface BreedingPanelCallbacks {
  onSelectPen: (penId: string) => void
  onSelectParent: (slot: 'a' | 'b', creatureId: string | null) => void
  onBreed: () => void
  onHireAssistant: () => void
  onDismissAssistant: () => void
  onSetAssistantTarget: (targetId: string) => void
}

const formatTime = (seconds: number): string => {
  const s = Math.max(0, Math.ceil(seconds))
  return s >= 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s} s`
}

export class BreedingPanel extends Dialog {
  private balance = balanceTag()
  private callbacks: BreedingPanelCallbacks = {
    onSelectPen: () => {},
    onSelectParent: () => {},
    onBreed: () => {},
    onHireAssistant: () => {},
    onDismissAssistant: () => {},
    onSetAssistantTarget: () => {},
  }
  private lastView: BreedingView | null = null
  private signature = ''
  private jobRefs = new Map<number, { bar: HTMLElement; time: HTMLElement }>()
  private breedBtn: HTMLButtonElement | null = null
  private costEl: HTMLElement | null = null

  constructor() {
    super({ id: 'breeding-panel', title: 'Breeding den', icon: 'breed' })
    this.headerSide.append(this.balance.node)
  }

  public setCallbacks(callbacks: BreedingPanelCallbacks): void {
    this.callbacks = callbacks
  }

  protected override onOpen(): void {
    if (this.lastView) this.render(this.lastView)
  }

  /** Keep the balance current while the panel is closed, without needing a full view. */
  public setBalance(balance: number): void {
    this.balance.set(balance)
  }

  public render(view: BreedingView): void {
    this.lastView = view
    this.balance.set(view.balance)
    if (!this.isOpen()) return

    const signature = JSON.stringify([
      view.dens,
      view.penId,
      view.candidates,
      view.parentA,
      view.parentB,
      view.problems,
      view.odds,
      view.samples,
      view.canBreed,
      view.jobs.map((j) => [j.id, j.label]),
      view.assistant,
    ])
    if (signature !== this.signature || this.body.childElementCount === 0) {
      this.signature = signature
      this.rebuild(view)
    }
    this.patch(view)
  }

  /** Update the numbers that change every second without touching the structure. */
  private patch(view: BreedingView): void {
    for (const job of view.jobs) {
      const ref = this.jobRefs.get(job.id)
      if (!ref) continue
      setMeter(ref.bar, job.progress * 100, 'plain')
      ref.time.textContent = formatTime(job.secondsLeft)
    }
    if (this.costEl) setText(this.costEl, view.cost === null ? '' : `🪙 ${view.cost}`)
    if (this.breedBtn) this.breedBtn.disabled = !view.canBreed
  }

  private rebuild(view: BreedingView): void {
    this.jobRefs.clear()
    this.breedBtn = null
    this.costEl = null

    const nodes: HTMLElement[] = []
    if (view.dens.length === 0) {
      nodes.push(
        el(
          'p',
          'note',
          'You have no breeding den yet. Press J, open the Home tab and put a den in a closed pen, then house two adults there.'
        )
      )
    } else {
      nodes.push(...this.pairSection(view), ...this.oddsSection(view))
      const breed = button('Start breeding', {
        kind: 'main',
        icon: 'breed',
        onClick: this.act(() => this.callbacks.onBreed()),
      })
      this.breedBtn = breed
      this.costEl = el('span', 'price')
      const actions = el('div', 'actions')
      actions.append(breed, this.costEl)
      nodes.push(actions)
    }

    nodes.push(el('h3', undefined, 'Eggs'))
    if (view.jobs.length === 0) nodes.push(el('p', 'note', 'No eggs right now.'))
    for (const job of view.jobs) {
      const bar = meter(job.progress * 100, 'plain')
      const time = el('span', 'price')
      this.jobRefs.set(job.id, { bar, time })
      nodes.push(row('', job.label, '', bar, time))
    }
    if (view.assistant) nodes.push(...this.assistantSection(view.assistant))
    this.body.replaceChildren(...nodes)
  }

  private pairSection(view: BreedingView): HTMLElement[] {
    const form = el('div', 'form')
    const field = (label: string, control: HTMLSelectElement) => {
      const words = el('label', undefined, label)
      words.append(control)
      form.append(words)
    }
    field(
      'Den',
      this.select(
        view.dens.map((d) => ({ value: d.penId, label: d.label })),
        view.penId,
        (value) => value && this.callbacks.onSelectPen(value)
      )
    )
    for (const slot of ['a', 'b'] as const) {
      field(
        slot === 'a' ? 'First parent' : 'Second parent',
        this.select(
          [
            { value: '', label: 'Choose' },
            ...view.candidates.map((c) => ({ value: c.id, label: c.label })),
          ],
          slot === 'a' ? view.parentA : view.parentB,
          (value) => this.callbacks.onSelectParent(slot, value || null)
        )
      )
    }
    return [form, ...view.problems.map((p) => el('p', 'note warn', p))]
  }

  private oddsSection(view: BreedingView): HTMLElement[] {
    if (view.odds.length === 0) return []
    const odds = el('div', 'breed-odds')
    odds.append(
      ...view.odds.map((line) => {
        const warning = line.startsWith('⚠️')
        return el('div', warning ? 'note warn' : undefined, line.replace(/^⚠️\s*/, ''))
      })
    )
    const nodes: HTMLElement[] = [el('h3', undefined, 'What this pair can produce'), odds]
    if (view.samples.length > 0) {
      const samples = el('div', 'samples')
      for (const s of view.samples) {
        const card = el('div', 'sample')
        card.append(el('b', undefined, s.name), el('span', undefined, s.detail))
        samples.append(card)
      }
      nodes.push(el('p', 'note', 'For example, though yours will differ:'), samples)
    }
    return nodes
  }

  /** Hire a breeders' assistant for this den, pick what they breed toward, see what they do. */
  private assistantSection(a: BreedingAssistantView): HTMLElement[] {
    const title = el('h3', undefined, "Breeders' assistant")
    if (!a.hired) {
      return [
        title,
        row(
          '',
          'Hire an assistant for this den',
          `Picks the best pair for a target you choose and starts the breeding. 🪙 ${a.hireCost} to hire, then 🪙 ${a.wagePerFeed} a feed.`,
          button(`Hire 🪙 ${a.hireCost}`, {
            disabled: !a.canAffordHire,
            onClick: this.act(() => this.callbacks.onHireAssistant()),
          })
        ),
      ]
    }
    const target = this.select(
      a.targets.map((t) => ({ value: t.id, label: t.label })),
      a.targetId,
      (value) => this.callbacks.onSetAssistantTarget(value)
    )
    target.setAttribute('aria-label', 'Breed for')
    return [
      title,
      row(
        '',
        'Breeding for',
        a.status,
        target,
        button('Dismiss', {
          kind: 'quiet',
          onClick: this.act(() => this.callbacks.onDismissAssistant()),
        })
      ),
    ]
  }

  private select(
    options: Array<{ value: string; label: string }>,
    selected: string | null,
    onChange: (value: string) => void
  ): HTMLSelectElement {
    const select = el('select')
    for (const o of options) {
      const option = el('option', undefined, o.label)
      option.value = o.value
      select.append(option)
    }
    select.value = selected ?? ''
    select.addEventListener('change', () => {
      this.audio.onClick?.()
      onChange(select.value)
    })
    return select
  }
}
