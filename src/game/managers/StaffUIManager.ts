import type { GameSystems } from '../SystemsCoordinator'
import type { StaffDesk } from '../staff/StaffDesk'
import { LateDesk } from './late-desk'

/** Opens the Employees menu. */
export class StaffUIManager {
  private readonly systems: GameSystems
  private readonly desk: LateDesk<StaffDesk>

  /** `openDen` opens the breeding menu, where breeders' assistants are managed. */
  constructor(systems: GameSystems, openDen: () => void) {
    this.systems = systems
    this.desk = new LateDesk(() =>
      import('../staff/StaffDesk').then((m) => new m.StaffDesk(systems, openDen))
    )
  }

  public toggle(): void {
    this.desk.toggle(this.systems.ui.getStaffPanel())
  }
}
