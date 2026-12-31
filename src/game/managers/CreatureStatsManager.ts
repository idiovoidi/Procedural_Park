import { CreatureStats } from '@ui/components/creature-stats'
import type { GameSystems } from '../SystemsCoordinator'
import { type CreatureSubject, creatureInView, type VisitedCreatures } from './creature-in-view'
import { creatureStatsView } from './creature-stats-view'

/** The park keeps running behind the page, so its figures are read again this often. */
const REFRESH_MS = 1000

export interface CreatureStatsHooks {
  /** A friend's creatures, during a visit. */
  visiting: VisitedCreatures
  /** Swap the lab's creature for a new one. */
  rerollLab: () => void
}

/**
 * CreatureStatsManager
 * Opens the stats page on the creature being looked at (X), or on one of the player's own from the
 * Ranch Book, and keeps it current while it is open. Loaded on its own, after the game has started
 * (see Game.withStats), so import nothing from here into the first download.
 */
export class CreatureStatsManager {
  private readonly systems: GameSystems
  private readonly hooks: CreatureStatsHooks
  private readonly page: CreatureStats
  private subject: CreatureSubject | null = null
  private fromBook = false
  private timer: ReturnType<typeof setInterval> | null = null

  constructor(systems: GameSystems, hooks: CreatureStatsHooks) {
    this.systems = systems
    this.hooks = hooks
    this.page = new CreatureStats({
      onShow: (id) => this.show({ kind: 'owned', id }),
      onReroll: () => this.reroll(),
      onBack: () => systems.ui.onToggleRanchBook?.(),
      onClosed: () => this.stop(),
    })
    this.page.setAudioCallbacks(systems.ui.getAudioCallbacks())
  }

  public isOpen(): boolean {
    return this.page.isOpen()
  }

  /** Open the page on the creature in view, or close it. */
  public toggle(): void {
    if (this.page.isOpen()) {
      this.page.close()
      return
    }
    const seen = creatureInView(this.systems, this.hooks.visiting)
    if (!seen) {
      this.systems.ui.showToast('🐾 Look at a creature first, then press X')
      return
    }
    this.fromBook = false
    this.show(seen.subject)
  }

  /** Open one of the player's own from the Ranch Book, wherever it is. */
  public showFromBook(creatureId: string): void {
    this.fromBook = true
    this.show({ kind: 'owned', id: creatureId })
  }

  private show(subject: CreatureSubject): void {
    this.subject = subject
    if (!this.refresh()) return
    this.page.open()
    this.timer ??= setInterval(() => this.refresh(), REFRESH_MS)
  }

  private stop(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  /** Draw the page again. Closes it, and returns false, once the creature is gone. */
  private refresh(): boolean {
    const { subject } = this
    const over =
      subject?.kind === 'friend' &&
      !this.hooks.visiting().some((v) => v.creature === subject.creature)
    const view = subject && !over ? creatureStatsView(this.systems, subject, this.fromBook) : null
    if (view) this.page.render(view)
    else this.page.close()
    return Boolean(view)
  }

  private reroll(): void {
    this.hooks.rerollLab()
    const instance = this.systems.creatures.getExperimentCreature()
    if (instance) this.show({ kind: 'lab', instance })
  }
}
