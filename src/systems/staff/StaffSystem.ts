/**
 * Park employees (GDD 8, tier 5)
 * People hired to look after the creatures, for a wage. Each has a job (`jobs.ts`), a round of
 * pens and a level:
 *
 * - keepers restock the troughs, empty the bin and cheer the creatures up;
 * - groomers brush and play, so the goods those creatures make sell for more;
 * - vets check creatures over: the young grow up faster and healthy ones are worth more.
 *
 * Every paid cycle is practice, and with enough of it an employee can be trained to the next
 * level, for coins, with no end to the levels. The player still makes every real decision (who to
 * hire, which pens they do, who to train, what to breed, build and sell). Unpaid, they simply
 * wait; nothing is ever lost. Pure: its dependencies are small interfaces, so it is tested
 * without the game.
 */

import { GAME_CONFIG } from '@core/constants'
import { type CareSystem, type FoodBag, keepStocked, type StoreShelf } from '@systems/care'
import type { PenGrid } from '@systems/park'
import type { ProductionSystem } from '@systems/production'
import type { Roster } from '@systems/roster'
import {
  type Archetype,
  groomBonus,
  hireCost,
  isJob,
  type Job,
  keeperSaving,
  practiceNeeded,
  roundSize,
  trainCost,
  vetGrowthBonus,
  vetValueBonus,
  wageOf,
} from './jobs'
import { personFor } from './people'

const S = GAME_CONFIG.ECONOMY.STAFF
const CYCLE = GAME_CONFIG.ECONOMY.FEED_CYCLE_TICKS

export interface StaffWallet {
  canAfford(amount: number): boolean
  removeMoney(amount: number, reason?: string): boolean
}

export interface StaffDeps {
  roster: Roster
  grid: PenGrid
  care: CareSystem
  production: ProductionSystem
  wallet: StaffWallet
  bag: FoodBag
  /** Store prices, so a keeper can buy what the bag lacks. */
  prices: (foodId: string) => number | undefined
  /**
   * Why hiring for a job is closed (the park tier hasn't opened it), or null when it is open.
   * Left out, hiring is always open. People already hired keep working either way.
   */
  lock?: (job: Job) => string | null
  /** The highest level the park can train to. Left out, there is no limit. */
  levelCap?: () => number
}

/**
 * What an employee is up to: `working`; `resting` with no pen to look after (no wage is due);
 * `unpaid`, so not working; or a keeper at work who can't feed a pen, because there is no
 * trough (`noTrough`) or nothing to buy food with (`noFood`).
 */
export type StaffStatus = 'working' | 'resting' | 'unpaid' | 'noTrough' | 'noFood'

export interface Employee {
  readonly id: string
  name: string
  readonly job: Job
  level: number
  /** Cycles of practice toward the next level. */
  practice: number
  /** Kind of creature they learn faster with. */
  readonly favourite: Archetype
  /** Pens on their round, in the order they do them. A pen left open waits here until closed. */
  pens: string[]
  status: StaffStatus
}

export interface StaffSnapshot {
  version: 1
  /** Pens that have a keeper. All there was before employees had jobs and levels. */
  keepers: string[]
  /** Everyone on the team. Absent in older saves, whose keepers become level 1 employees. */
  team?: Array<Omit<Employee, 'status'>>
  nextNumber?: number
}

export type HireResult = { ok: true } | { ok: false; reason: string }
export type StaffHireResult = { ok: true; employee: Employee } | { ok: false; reason: string }

export class StaffSystem {
  private readonly d: StaffDeps
  private team = new Map<string, Employee>()
  private nextNumber = 1
  /** Share more that goods sell for, from the last cycle's grooming. */
  private priceBonus = 0
  private listeners = new Set<() => void>()

  constructor(deps: StaffDeps) {
    this.d = deps
  }

  // ---- Who works here ---------------------------------------------------------------------

  /** Everyone on the team, in the order they were hired. */
  public getTeam(): readonly Readonly<Employee>[] {
    return [...this.team.values()]
  }

  public get(id: string): Readonly<Employee> | undefined {
    return this.team.get(id)
  }

  /** Whoever does a job in a closed pen, if anyone. */
  public whoDoes(job: Job, penId: string): Readonly<Employee> | undefined {
    if (!this.d.grid.getPen(penId)) return undefined
    for (const e of this.team.values()) if (e.job === job && e.pens.includes(penId)) return e
    return undefined
  }

  public hasKeeper(penId: string): boolean {
    return this.whoDoes('keeper', penId) !== undefined
  }

  /** True if the pen's keeper missed their wage last cycle (so is not working). */
  public isUnpaid(penId: string): boolean {
    return this.whoDoes('keeper', penId)?.status === 'unpaid'
  }

  /** Why someone can't be hired for a job right now, or null. Coins aside. */
  public hireLock(job: Job): string | null {
    return this.d.lock?.(job) ?? null
  }

  public getHireCost(job: Job): number {
    return hireCost(job, [...this.team.values()].filter((e) => e.job === job).length)
  }

  /**
   * What the team is worth to the park: the coins their training took. It counts toward the park
   * tier, so training people is never a step back from the next one.
   */
  public getTeamValue(): number {
    let coins = 0
    for (const e of this.team.values()) {
      coins += hireCost(e.job, 0)
      for (let level = 1; level < e.level; level++) coins += trainCost(e.job, level)
    }
    return coins
  }

  // ---- Hiring and rounds ------------------------------------------------------------------

  /**
   * Hire someone. They start with the given pen, or else with one that nobody does this job in
   * yet (the fullest first).
   */
  public hire(job: Job, penId?: string): StaffHireResult {
    if (penId !== undefined && !this.d.grid.getPen(penId)) {
      return { ok: false, reason: 'That pen is not closed' }
    }
    const there = penId && this.whoDoes(job, penId)
    if (there) return { ok: false, reason: `${there.name} already does that pen` }
    const locked = this.hireLock(job)
    if (locked) return { ok: false, reason: locked }
    const cost = this.getHireCost(job)
    if (!this.d.wallet.removeMoney(cost, `Hired ${job}`)) {
      return { ok: false, reason: `Hiring costs ${cost} coins` }
    }
    const employee = this.employ(job, penId ? [penId] : [])
    this.fillRound(employee)
    this.notify()
    return { ok: true, employee }
  }

  /** Let someone go. Their training goes with them. */
  public dismiss(id: string): boolean {
    if (!this.team.delete(id)) return false
    this.refreshPriceBonus()
    this.notify()
    return true
  }

  /**
   * Put a pen on someone's round, taking it over from whoever did the same job there. Fails when
   * their round is full.
   */
  public assign(id: string, penId: string): HireResult {
    const employee = this.team.get(id)
    if (!employee || !this.d.grid.getPen(penId)) return { ok: false, reason: 'No such pen' }
    if (employee.pens.includes(penId)) return { ok: true }
    // Pens that are gone (or standing open) give up their place to one that is there.
    const standing = employee.pens.filter((p) => this.d.grid.getPen(p))
    if (standing.length >= roundSize(employee.level)) {
      return { ok: false, reason: `${employee.name}'s round is full: train them for more pens` }
    }
    const other = this.team.get(this.whoDoes(employee.job, penId)?.id ?? '')
    if (other) other.pens = other.pens.filter((p) => p !== penId)
    employee.pens = [...standing, penId]
    this.settle(employee)
    if (other) this.settle(other)
    this.notify()
    return { ok: true }
  }

  public unassign(id: string, penId: string): void {
    const employee = this.team.get(id)
    if (!employee?.pens.includes(penId)) return
    employee.pens = employee.pens.filter((p) => p !== penId)
    this.settle(employee)
    this.notify()
  }

  // ---- Training ---------------------------------------------------------------------------

  /** What stands between an employee and their next level: null when only the coins do. */
  public trainLock(id: string): string | null {
    const e = this.team.get(id)
    if (!e) return 'No such employee'
    if (e.level >= (this.d.levelCap?.() ?? Number.POSITIVE_INFINITY)) {
      return 'A higher park tier opens more training'
    }
    const left = Math.ceil(practiceNeeded(e.level) - e.practice)
    return left > 0 ? `Needs more practice` : null
  }

  public train(id: string): HireResult {
    const e = this.team.get(id)
    const locked = this.trainLock(id)
    if (!e || locked) return { ok: false, reason: locked ?? 'No such employee' }
    const cost = trainCost(e.job, e.level)
    if (!this.d.wallet.removeMoney(cost, `Trained ${e.job}`)) {
      return { ok: false, reason: `Training costs ${cost} coins` }
    }
    e.practice -= practiceNeeded(e.level)
    e.level++
    this.fillRound(e)
    this.refreshPriceBonus()
    this.notify()
    return { ok: true }
  }

  /** Train everyone who is ready, cheapest first, for as long as the coins last. */
  public trainReady(): number {
    let trained = 0
    for (;;) {
      const next = [...this.team.values()]
        .filter((e) => this.trainLock(e.id) === null)
        .sort((a, b) => trainCost(a.job, a.level) - trainCost(b.job, b.level))[0]
      if (!next || !this.train(next.id).ok) return trained
      trained++
    }
  }

  // ---- What their work is worth -----------------------------------------------------------

  /** How much more the park's goods sell for (0.1 = 10%), from the groomers' work. */
  public getPriceBonus(): number {
    return this.priceBonus
  }

  /** How much more a creature is worth to a buyer, from the vet who looks after its pen. */
  public getValueBonus(creatureId: string): number {
    const penId = this.d.roster.get(creatureId)?.penId
    const vet = penId ? this.whoDoes('vet', penId) : undefined
    return vet?.status === 'working' ? vetValueBonus(vet.level) : 0
  }

  // ---- The working day --------------------------------------------------------------------

  /** Call once per economy tick; works only on feeding-cycle boundaries. */
  public tick(tick: number): void {
    if (tick <= 0 || tick % CYCLE !== 0 || this.team.size === 0) return
    // Keepers first: when coins are short, food comes before anyone else's wage.
    const team = [...this.team.values()]
    team.sort((a, b) => Number(b.job === 'keeper') - Number(a.job === 'keeper'))
    for (const e of team) {
      const pens = e.pens.filter((p) => this.d.grid.getPen(p))
      if (pens.length === 0) {
        e.status = 'resting'
        continue
      }
      // Bins first, paid or not: the goods in them may be all there is to pay a wage with.
      if (e.job === 'keeper') for (const penId of pens) this.d.production.collect(penId)
      if (!this.d.wallet.removeMoney(wageOf(e.job, e.level), 'Wages')) {
        e.status = 'unpaid'
        continue
      }
      e.status = 'working'
      let loved = false
      for (const penId of pens) {
        this.work(e, penId)
        loved ||= this.d.roster.getByPen(penId).some((c) => c.genome.archetype === e.favourite)
      }
      e.practice += loved ? S.FAVOURITE_PRACTICE : 1
    }
    this.refreshPriceBonus()
    this.notify()
  }

  /** The player is back, and with them all their coins: whoever ran short carries on. */
  public resume(): void {
    for (const e of this.team.values()) {
      const short = e.status === 'unpaid' || e.status === 'noFood'
      if (short && this.d.wallet.canAfford(wageOf(e.job, e.level))) e.status = 'working'
    }
    this.notify()
  }

  private work(e: Employee, penId: string): void {
    const { roster } = this.d
    const residents = roster.getByPen(penId)
    if (e.job === 'keeper') this.keep(e, penId, residents)
    for (const c of residents) {
      if (e.job === 'keeper') roster.adjustStats(c.id, { happiness: S.ATTENTION_HAPPINESS })
      else if (e.job === 'groomer') roster.adjustStats(c.id, { happiness: S.GROOM_HAPPINESS })
      else {
        const trust = Math.min(S.VET_TRUST, S.VET_TRUST_UP_TO - c.trust)
        if (trust > 0) roster.adjustStats(c.id, { trust })
        if (c.ageStage !== 'adult') roster.age(c.id, Math.round(CYCLE * vetGrowthBonus(e.level)))
      }
    }
  }

  private keep(e: Employee, penId: string, residents: ReturnType<Roster['getByPen']>): void {
    const { care, bag, prices, wallet } = this.d
    const price = 1 - keeperSaving(e.level)
    let broke = false
    const shelf: StoreShelf = {
      priceOf: prices,
      pay: (coins) => {
        const cost = Math.max(1, Math.round(coins * price))
        const paid = wallet.canAfford(cost) && wallet.removeMoney(cost, 'Food')
        broke ||= !paid
        return paid
      },
    }
    keepStocked(care, residents, penId, bag, shelf)
    if (residents.length === 0) return
    if (care.getTroughCapacity(penId) === 0) e.status = 'noTrough'
    else if (broke && care.getTroughTotal(penId) < 1) e.status = 'noFood'
  }

  /** Goods are sold together, so the bonus is spread over every creature that makes them. */
  private refreshPriceBonus(): void {
    let creatures = 0
    let bonus = 0
    const { grid, roster } = this.d
    if ([...this.team.values()].some((e) => e.job === 'groomer')) {
      for (const pen of grid.getPens()) {
        const n = roster.getByPen(pen.id).length
        creatures += n
        const groomer = this.whoDoes('groomer', pen.id)
        if (groomer?.status === 'working') bonus += n * groomBonus(groomer.level)
      }
    }
    this.priceBonus = creatures > 0 ? bonus / creatures : 0
  }

  // ---- Helpers ----------------------------------------------------------------------------

  private employ(job: Job, pens: string[]): Employee {
    const number = this.nextNumber++
    const taken = new Set([...this.team.values()].map((e) => e.name))
    const employee: Employee = {
      id: `e${number}`,
      ...personFor(number, taken),
      job,
      level: 1,
      practice: 0,
      pens,
      status: 'working',
    }
    this.team.set(employee.id, employee)
    return employee
  }

  /** Fill the free places on a round with pens nobody does this job in, the fullest first. */
  private fillRound(e: Employee): void {
    const { grid, roster } = this.d
    const free = grid
      .getPens()
      .filter((p) => !this.whoDoes(e.job, p.id))
      .sort((a, b) => roster.getByPen(b.id).length - roster.getByPen(a.id).length)
    const places = roundSize(e.level) - e.pens.filter((p) => grid.getPen(p)).length
    e.pens = [...e.pens, ...free.slice(0, Math.max(0, places)).map((p) => p.id)]
    this.settle(e)
  }

  /** Someone with a pen to do is not resting, and someone without one is. */
  private settle(e: Employee): void {
    if (!e.pens.some((p) => this.d.grid.getPen(p))) e.status = 'resting'
    else if (e.status === 'resting') e.status = 'working'
  }

  public onChange(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private notify(): void {
    for (const listener of this.listeners) listener()
  }

  // ---- Save / load ------------------------------------------------------------------------

  public serialize(): StaffSnapshot {
    const team = [...this.team.values()].map(({ status: _, ...e }) => ({ ...e, pens: [...e.pens] }))
    return {
      version: 1,
      keepers: team.filter((e) => e.job === 'keeper').flatMap((e) => e.pens),
      team,
      nextNumber: this.nextNumber,
    }
  }

  public restore(snapshot: unknown): boolean {
    const s = snapshot as Partial<StaffSnapshot> | null
    if (!s || s.version !== 1 || !Array.isArray(s.keepers)) return false
    this.team.clear()
    this.nextNumber = 1
    if (Array.isArray(s.team)) {
      for (const raw of s.team) this.restoreOne(raw)
      const next = wholeOr(s.nextNumber, 1)
      this.nextNumber = Math.max(next, ...[...this.team.values()].map((e) => numberOf(e.id) + 1))
    } else {
      for (const penId of new Set(s.keepers.filter(isPenId))) this.employ('keeper', [penId])
    }
    for (const e of this.team.values()) this.settle(e)
    this.refreshPriceBonus()
    this.notify()
    return true
  }

  private restoreOne(raw: unknown): void {
    const e = (typeof raw === 'object' && raw ? raw : {}) as Partial<
      Record<keyof Employee, unknown>
    >
    if (typeof e.id !== 'string' || !/^e\d+$/.test(e.id) || !isJob(e.job)) return
    if (this.team.has(e.id)) return
    const person = personFor(numberOf(e.id))
    const practice = typeof e.practice === 'number' && e.practice > 0 ? e.practice : 0
    this.team.set(e.id, {
      id: e.id,
      name: typeof e.name === 'string' && e.name.trim() ? e.name.trim().slice(0, 40) : person.name,
      favourite: person.favourite,
      job: e.job,
      level: wholeOr(e.level, 1),
      practice: Number.isFinite(practice) ? practice : 0,
      pens: Array.isArray(e.pens) ? [...new Set(e.pens.filter(isPenId))] : [],
      status: 'working',
    })
  }
}

const isPenId = (id: unknown): id is string => typeof id === 'string' && id.length > 0
const numberOf = (id: string): number => Number(id.slice(1))
/** A whole number of at least 1, or the fallback. */
const wholeOr = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 ? value : fallback

/**
 * The people of a friend's park, to look at while visiting. They are never put to work here (no
 * clock drives them), so only what says where they go is real. Bad data gives an empty team.
 */
export function visitedTeam(snapshot: unknown, roster: Roster, grid: PenGrid): StaffSystem {
  const staff = new StaffSystem({ roster, grid } as StaffDeps)
  staff.restore(snapshot)
  return staff
}
