import type { BreedingDesk } from '../breeding/BreedingDesk'
import type { GameSystems } from '../SystemsCoordinator'
import { LateDesk } from './late-desk'

/**
 * BreedingUIManager
 * Opens the breeding menu, and tells the player when an egg hatches.
 */
export class BreedingUIManager {
  private readonly systems: GameSystems
  private readonly desk: LateDesk<BreedingDesk>

  constructor(systems: GameSystems) {
    this.systems = systems
    this.desk = new LateDesk(() =>
      import('../breeding/BreedingDesk').then((m) => new m.BreedingDesk(systems))
    )
  }

  public initialize(): void {
    const { ui, breeding } = this.systems

    // Hatchings are announced even when the panel is closed (including ones that happened
    // while the game was closed, which arrive in a burst on load).
    breeding.onHatch((e) => {
      const species = e.isNewSpecies ? ' A NEW SPECIES!' : ''
      const mutation = e.gainedTrait
        ? ` (a mutation gave it ${e.gainedTrait}!)`
        : e.mutated
          ? ' (it mutated!)'
          : ''
      const housing = e.penId ? '' : ' No pen has room for it yet.'
      ui.showToast(`🥚 ${e.child.name} hatched!${species}${mutation}${housing}`, 4000)
    })
  }

  public toggle(): void {
    this.desk.toggle(this.systems.ui.getBreedingPanel())
  }
}
