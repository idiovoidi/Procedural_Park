import { GAME_CONFIG } from '@core/constants'
import {
  type Employee,
  groomBonus,
  JOBS,
  type Job,
  keeperSaving,
  practiceNeeded,
  roundSize,
  type StaffStatus,
  trainCost,
  vetGrowthBonus,
  vetValueBonus,
  wageOf,
} from '@systems/staff'
import type { StaffMemberView, StaffPanelView } from '@ui/components/staff-panel'
import type { GameSystems } from '../SystemsCoordinator'

const JOB_WORDS: Record<Job, { title: string; about: string; gain: string }> = {
  keeper: {
    title: 'Keeper',
    about: 'Feeds the creatures, empties the bins and cheers them up.',
    gain: 'Each level cuts the food bill.',
  },
  groomer: {
    title: 'Groomer',
    about: 'Brushes the creatures and plays with them, so their goods sell for more.',
    gain: 'Each level raises the price.',
  },
  vet: {
    title: 'Vet',
    about: 'Checks creatures over. The young grow up faster, and buyers pay more for them.',
    gain: 'Each level raises both.',
  },
}

const DOING: Record<Job, string> = {
  keeper: 'Feeding and tidying',
  groomer: 'Brushing and playing',
  vet: 'Doing check-ups',
}
const TROUBLE: Record<Exclude<StaffStatus, 'working'>, string> = {
  resting: 'Waiting for a pen to look after',
  unpaid: 'Not working: there were no coins for their wage',
  noTrough: "Can't feed a pen: it has no trough",
  noFood: "Can't feed a pen: there are no coins for food",
}

const pct = (share: number) => `${Math.round(share * 100)}%`

/** What a job brings at a level, in a few words. */
export function brings(job: Job, level: number): string {
  if (job === 'keeper') {
    const saving = keeperSaving(level)
    return saving > 0 ? `Food costs ${pct(saving)} less` : 'Buys food at the store price'
  }
  if (job === 'groomer') return `Goods sell for ${pct(groomBonus(level))} more`
  return `Young grow ${pct(vetGrowthBonus(level))} faster, creatures sell for ${pct(vetValueBonus(level))} more`
}

/** What someone is doing, or why they aren't. */
export const describeStatus = (e: Pick<Employee, 'job' | 'status'>): string =>
  e.status === 'working' ? DOING[e.job] : TROUBLE[e.status]

/** Connects the Employees panel to the staff system, the pens and the wallet. */
export class StaffUIManager {
  private readonly systems: GameSystems
  /** Opens the breeding den menu, where breeders' assistants are managed. */
  public onOpenDen: () => void = () => {}

  constructor(systems: GameSystems) {
    this.systems = systems
  }

  public initialize(): void {
    const { ui, staff, currency, park, roster } = this.systems
    const say = (r: { ok: true } | { ok: false; reason: string }, done: string) =>
      ui.showToast(r.ok ? `🧑‍🌾 ${done}` : `⚠️ ${r.reason}`)
    ui.getStaffPanel().setCallbacks({
      onHire: (job) => {
        const r = staff.hire(job)
        say(r, r.ok ? `${r.employee.name} joins as a ${job}` : '')
      },
      onDismiss: (id) => {
        const name = staff.get(id)?.name
        if (staff.dismiss(id)) ui.showToast(`🧑‍🌾 ${name} has left the park`)
      },
      onTrain: (id) => {
        const r = staff.train(id)
        const e = staff.get(id)
        say(r, `${e?.name} is now a level ${e?.level} ${e?.job}`)
      },
      onTrainReady: () => {
        const n = staff.trainReady()
        ui.showToast(`🧑‍🌾 ${n} ${n === 1 ? 'person has' : 'people have'} gone up a level`)
      },
      onRound: (id, penId, on) => {
        if (!on) return staff.unassign(id, penId)
        const r = staff.assign(id, penId)
        if (!r.ok) ui.showToast(`⚠️ ${r.reason}`)
      },
      onOpenDen: () => this.onOpenDen(),
    })
    const refresh = () => this.refresh()
    staff.onChange(refresh)
    this.systems.assistant.onChange(refresh)
    currency.onBalanceChange(refresh)
    park.onEdit(refresh)
    roster.onChange((change) => {
      if (change.reason !== 'stats') refresh()
    })
  }

  public toggle(): void {
    this.systems.ui.getStaffPanel().toggle()
    this.refresh()
  }

  private refresh(): void {
    const panel = this.systems.ui.getStaffPanel()
    if (panel.isOpen()) panel.render(this.buildView())
  }

  private buildView(): StaffPanelView {
    const { staff, currency, park, roster, assistant } = this.systems
    const balance = currency.getBalance()
    const team = staff.getTeam().map((e) => this.member(e))
    const wages = team.reduce((n, m) => n + (m.status === 'resting' ? 0 : m.wage), 0)
    const goods = staff.getPriceBonus()
    return {
      balance,
      jobs: JOBS.map((job) => ({
        job,
        ...JOB_WORDS[job],
        cost: staff.getHireCost(job),
        lock: staff.hireLock(job),
      })),
      team,
      pens: park.getPens().map((p) => ({ id: p.id, residents: roster.getByPen(p.id).length })),
      summary: `Wages come to ${wages} coins a minute.${goods > 0 ? ` Your goods sell for ${pct(goods)} more.` : ''}`,
      ready: affordable(team, balance),
      assistants: assistant.getAssistants().map((penId) => ({
        penId,
        doing: assistant.isUnpaid(penId) ? TROUBLE.unpaid : 'Breeding toward your target',
      })),
    }
  }

  private member(e: Readonly<Employee>): StaffMemberView {
    const { staff, park } = this.systems
    const need = practiceNeeded(e.level)
    return {
      id: e.id,
      name: e.name,
      job: e.job,
      level: e.level,
      status: e.status,
      doing: describeStatus(e),
      brings: brings(e.job, e.level),
      favourite: `Learns faster with ${e.favourite} creatures`,
      wage: wageOf(e.job, e.level) * CYCLES_PER_MINUTE,
      practice: Math.min(100, Math.floor((e.practice / need) * 100)),
      trainCost: trainCost(e.job, e.level),
      next: nextLevel(e),
      trainLock: staff.trainLock(e.id),
      pens: e.pens.filter((p) => park.getPen(p)),
      round: roundSize(e.level),
    }
  }
}

const CYCLES_PER_MINUTE =
  60 / (GAME_CONFIG.ECONOMY.FEED_CYCLE_TICKS * GAME_CONFIG.ECONOMY.TICK_SECONDS)

/** What the next level (or the next one that brings a pen) gives. */
function nextLevel(e: Readonly<Employee>): string {
  let level = e.level + 1
  while (roundSize(level) === roundSize(e.level)) level++
  return `Another pen at level ${level}`
}

/** How many of those ready to be trained the coins stretch to, cheapest first. */
function affordable(team: readonly StaffMemberView[], balance: number): number {
  let left = balance
  let n = 0
  const costs = team.filter((m) => !m.trainLock).map((m) => m.trainCost)
  for (const cost of costs.sort((a, b) => a - b)) {
    if (cost > left) break
    left -= cost
    n++
  }
  return n
}
