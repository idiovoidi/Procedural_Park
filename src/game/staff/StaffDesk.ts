import { GAME_CONFIG } from '@core/constants'
import { penLabel } from '@systems/park'
import {
  type Employee,
  groomBonus,
  JOBS,
  type Job,
  keeperSaving,
  practiceNeeded,
  roundSize,
  trainCost,
  vetGrowthBonus,
  vetValueBonus,
  wageOf,
} from '@systems/staff'
import type { StaffMemberView, StaffPanelView } from '@ui/components/staff-panel'
import { awayCoins } from '../managers/away-words'
import type { GameSystems } from '../SystemsCoordinator'
import { describeStatus, UNPAID } from './words'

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

const KEPT = 1 - GAME_CONFIG.ECONOMY.AWAY.STAFF_SHARE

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

/**
 * Connects the Employees panel to the staff system, the pens and the wallet. Fetched the first
 * time the menu opens.
 */
export class StaffDesk {
  private readonly systems: GameSystems

  /** `openDen` opens the breeding menu, where breeders' assistants are managed. */
  constructor(systems: GameSystems, openDen: () => void) {
    this.systems = systems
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
      onOpenDen: openDen,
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

  public refresh(): void {
    const panel = this.systems.ui.getStaffPanel()
    if (panel.isOpen()) panel.render(this.buildView())
  }

  private buildView(): StaffPanelView {
    const { staff, currency, park, roster, assistant } = this.systems
    const balance = currency.getBalance()
    const team = staff.getTeam().map((e) => this.member(e))
    const wages = team.reduce((n, m) => n + (m.status === 'resting' ? 0 : m.wage), 0)
    const goods = staff.getPriceBonus()
    const pens = park.getPens().map((p) => ({ id: p.id, residents: roster.getByPen(p.id).length }))
    const alone = pens.filter((p) => p.residents > 0 && !staff.whoDoes('keeper', p.id))
    return {
      balance,
      jobs: JOBS.map((job) => ({
        job,
        ...JOB_WORDS[job],
        cost: staff.getHireCost(job),
        lock: staff.hireLock(job),
      })),
      team,
      pens,
      summary: `Wages come to ${wages} coins a minute.${goods > 0 ? ` Your goods sell for ${pct(goods)} more.` : ''}${unkept(alone.map((p) => p.id))}`,
      away: this.away(),
      ready: affordable(team, balance),
      assistants: assistant.getAssistants().map((penId) => ({
        penId,
        doing: assistant.isUnpaid(penId) ? UNPAID : 'Breeding toward your target',
      })),
    }
  }

  /** The rule for when the player is away, and how it went the last time. */
  private away(): string {
    const last = awayCoins(this.systems.purse.getReport())
    return `While you are away, your team sells goods to pay for food and wages, and leaves at least ${pct(KEPT)} of your coins and goods alone.${last && ` Last time the park ${last}.`}`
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

/** Pens whose creatures only eat what the player brings them. */
function unkept(pens: string[]): string {
  if (pens.length === 0) return ''
  return pens.length === 1
    ? ` No keeper feeds ${penLabel(pens[0])}.`
    : ` No keeper feeds ${pens.length} of your pens.`
}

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
