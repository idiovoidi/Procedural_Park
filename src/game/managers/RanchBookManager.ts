import type { RanchBookDesk } from '../ranch-book/RanchBookDesk'
import type { GameSystems } from '../SystemsCoordinator'
import { LateDesk } from './late-desk'

/** RanchBookManager: opens the Ranch Book, and tells the player about each new species. */
export class RanchBookManager {
  private readonly systems: GameSystems
  private readonly desk: LateDesk<RanchBookDesk>
  /** Opens a creature's stats page; set by the game. */
  public onStats?: (creatureId: string) => void

  constructor(systems: GameSystems) {
    this.systems = systems
    this.desk = new LateDesk(() =>
      import('../ranch-book/RanchBookDesk').then(
        (m) => new m.RanchBookDesk(systems, (id) => this.onStats?.(id))
      )
    )
  }

  public initialize(): void {
    // New species are worth a fanfare, whichever way they arrive.
    this.systems.codex.onChange((entry, isNew) => {
      if (isNew && entry.owned) this.systems.ui.showToast(`📖 New species: ${entry.name}`, 3000)
    })
  }

  public toggle(): void {
    this.desk.toggle(this.systems.ui.getRanchBook())
  }

  /** Open the book on the Park tab: the tier and what the next one needs. */
  public openPark(): void {
    this.systems.ui.getRanchBook().openTab('park')
    this.desk.with((desk) => desk.refresh())
  }
}
