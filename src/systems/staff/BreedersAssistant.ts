/**
 * Breeders' assistant (GDD 8, tier 5)
 * Hired for a pen that has a breeding den. The player sets a target (one trait, or a contract's
 * whole ask). Every feeding cycle the assistant is paid a wage and, when a den in the pen is
 * free, starts a breed with the pair of residents most likely to produce a child that meets the
 * target. It judges pairs with the same offspring samples the breeding preview shows, so it never
 * counts on something the game won't do. Unpaid, it waits; nobody is harmed. Pure: its
 * dependencies are small interfaces, so it is tested without the game.
 */

import { GAME_CONFIG } from '@core/constants'
import { sampleOffspring } from '@systems/breeding'
import { meetsRequirement, type Requirement } from '@systems/contracts'
import type { Genome } from '@systems/creatures/genome'
import type { Roster } from '@systems/roster'
import type { HireResult, StaffWallet } from './StaffSystem'

const A = GAME_CONFIG.ECONOMY.STAFF.ASSISTANT
const CYCLE = GAME_CONFIG.ECONOMY.FEED_CYCLE_TICKS

/** What the assistant needs from the breeding den. `BreedingSystem` fits it. */
export interface AssistantDen {
  getDenStatus(penId: string): { dens: number; free: number }
  /** Reasons this pair can't breed in this pen now. Empty means it can. */
  check(penId: string, aId: string, bId: string): string[]
  start(penId: string, aId: string, bId: string): { ok: boolean }
}

export interface AssistantDeps {
  roster: Roster
  den: AssistantDen
  wallet: StaffWallet
  /**
   * Why hiring is closed (the park tier hasn't opened assistants), or null when it is open. Left
   * out, hiring is always open. Assistants already hired keep working either way.
   */
  lock?: () => string | null
}

export interface PairScore {
  aId: string
  bId: string
  /** Share of sample children that meet every requirement (0..1). */
  full: number
  /** Average share of the requirements a sample child meets (0..1). */
  partial: number
}

export interface AssistantSnapshot {
  version: 1
  assistants: Array<{ penId: string; target: Requirement[] }>
}

/** How close a pair's children come to the target, from `samples` example children. */
export function scorePair(
  a: Genome,
  b: Genome,
  target: readonly Requirement[],
  samples: number = A.SAMPLES
): { full: number; partial: number } {
  if (target.length === 0) return { full: 0, partial: 0 }
  const children = sampleOffspring(a, b, samples)
  if (children.length === 0) return { full: 0, partial: 0 }
  let full = 0
  let partial = 0
  for (const child of children) {
    const met = target.filter((r) => meetsRequirement(r, child)).length
    if (met === target.length) full++
    partial += met / target.length
  }
  return { full: full / children.length, partial: partial / children.length }
}

/** True if `x` is a better pair than `y`: more full matches, then closer on average. */
function better(x: PairScore, y: PairScore | null): boolean {
  if (!y) return true
  if (x.full !== y.full) return x.full > y.full
  return x.partial > y.partial
}

function isRequirement(r: unknown): r is Requirement {
  const v = r as { kind?: unknown; value?: unknown } | null
  if (!v || typeof v !== 'object') return false
  if (v.kind === 'tier') return typeof v.value === 'number'
  return (
    (v.kind === 'archetype' || v.kind === 'size' || v.kind === 'part') &&
    typeof v.value === 'string' &&
    v.value.length > 0
  )
}

export class BreedersAssistant {
  private readonly d: AssistantDeps
  /** Pen id -> target. */
  private targets = new Map<string, Requirement[]>()
  /** Assistants who could not be paid last cycle. */
  private unpaid = new Set<string>()
  private listeners = new Set<() => void>()

  constructor(deps: AssistantDeps) {
    this.d = deps
  }

  public hasAssistant(penId: string): boolean {
    return this.targets.has(penId)
  }

  public getAssistants(): string[] {
    return [...this.targets.keys()]
  }

  public getTarget(penId: string): readonly Requirement[] {
    return this.targets.get(penId) ?? []
  }

  /** True if the assistant missed their wage last cycle (so is not working). */
  public isUnpaid(penId: string): boolean {
    return this.unpaid.has(penId)
  }

  public hire(penId: string, target: readonly Requirement[] = []): HireResult {
    if (this.d.den.getDenStatus(penId).dens === 0) {
      return { ok: false, reason: 'This pen has no breeding den' }
    }
    if (this.targets.has(penId)) return { ok: false, reason: 'This pen already has an assistant' }
    const locked = this.d.lock?.()
    if (locked) return { ok: false, reason: locked }
    if (!this.d.wallet.removeMoney(A.HIRE_COST, "Hired breeders' assistant")) {
      return { ok: false, reason: `Hiring costs ${A.HIRE_COST} coins` }
    }
    this.targets.set(penId, [...target])
    this.notify()
    return { ok: true }
  }

  public dismiss(penId: string): void {
    if (this.targets.delete(penId)) {
      this.unpaid.delete(penId)
      this.notify()
    }
  }

  /** What the assistant breeds toward. An empty target means it breeds nothing. */
  public setTarget(penId: string, target: readonly Requirement[]): boolean {
    if (!this.targets.has(penId)) return false
    this.targets.set(penId, [...target])
    this.notify()
    return true
  }

  /** The pair the assistant would breed in this pen now, or null if none gets anywhere near. */
  public pickPair(penId: string): PairScore | null {
    const target = this.targets.get(penId) ?? []
    if (target.length === 0) return null
    const residents = this.d.roster.getByPen(penId)
    let best: PairScore | null = null
    for (let i = 0; i < residents.length; i++) {
      for (let j = i + 1; j < residents.length; j++) {
        const a = residents[i]
        const b = residents[j]
        if (this.d.den.check(penId, a.id, b.id).length > 0) continue
        const score = { aId: a.id, bId: b.id, ...scorePair(a.genome, b.genome, target) }
        if (score.partial > 0 && better(score, best)) best = score
      }
    }
    return best
  }

  /**
   * One line saying what the assistant in this pen is doing, for the Breeding Den panel.
   * Empty when the pen has no assistant. Scores every pair, so call it when the panel opens or
   * the pen changes, not every frame.
   */
  public describeStatus(penId: string): string {
    if (!this.targets.has(penId)) return ''
    if (this.unpaid.has(penId))
      return `Not working: missed their wage (${A.WAGE_PER_CYCLE} coins a feed)`
    if (this.getTarget(penId).length === 0) return 'Pick a target and they start breeding'
    const pair = this.pickPair(penId)
    if (!pair) return 'No pair in this pen can breed toward the target'
    const name = (id: string) => this.d.roster.get(id)?.name ?? 'a creature'
    const odds = Math.round(pair.full * 100)
    const next = `${name(pair.aId)} × ${name(pair.bId)} (${odds}% of their young match)`
    if (this.d.den.getDenStatus(penId).free === 0) return `Waiting for a free den. Next: ${next}`
    return `Next feed they breed ${next}`
  }

  /** Call once per economy tick; works only on feeding-cycle boundaries. */
  public tick(tick: number): void {
    if (tick <= 0 || tick % CYCLE !== 0 || this.targets.size === 0) return
    for (const penId of [...this.targets.keys()]) {
      // A pen that lost its den (or was opened up) has no assistant any more.
      if (this.d.den.getDenStatus(penId).dens === 0) {
        this.targets.delete(penId)
        this.unpaid.delete(penId)
        continue
      }
      if (!this.d.wallet.removeMoney(A.WAGE_PER_CYCLE, "Breeders' assistant wage")) {
        this.unpaid.add(penId)
        continue
      }
      this.unpaid.delete(penId)
      if (this.d.den.getDenStatus(penId).free === 0) continue
      const pair = this.pickPair(penId)
      if (pair) this.d.den.start(penId, pair.aId, pair.bId)
    }
    this.notify()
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

  public serialize(): AssistantSnapshot {
    return {
      version: 1,
      assistants: [...this.targets].map(([penId, target]) => ({ penId, target: [...target] })),
    }
  }

  public restore(snapshot: unknown): boolean {
    const s = snapshot as Partial<AssistantSnapshot> | null
    if (!s || s.version !== 1 || !Array.isArray(s.assistants)) return false
    this.targets = new Map()
    for (const entry of s.assistants) {
      const penId = (entry as { penId?: unknown })?.penId
      const target = (entry as { target?: unknown })?.target
      if (typeof penId !== 'string' || penId.length === 0) continue
      this.targets.set(penId, Array.isArray(target) ? target.filter(isRequirement) : [])
    }
    this.unpaid.clear()
    this.notify()
    return true
  }
}
