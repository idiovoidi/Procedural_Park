import { log } from '@core/utils'
import type { GameSystems } from '../SystemsCoordinator'
import type { StaffDesk } from '../staff/StaffDesk'

/** Opens the Employees menu. What runs it is fetched the first time. */
export class StaffUIManager {
  private readonly systems: GameSystems
  private readonly openDen: () => void
  private desk: Promise<StaffDesk> | null = null

  constructor(systems: GameSystems, openDen: () => void) {
    this.systems = systems
    this.openDen = openDen
  }

  public toggle(): void {
    this.systems.ui.getStaffPanel().toggle()
    this.desk ??= import('../staff/StaffDesk').then(
      (m) => new m.StaffDesk(this.systems, this.openDen)
    )
    this.desk.then(
      (desk) => desk.refresh(),
      (error) => {
        this.desk = null // the next press tries again
        log.warn('The employees menu could not be loaded', error)
      }
    )
  }
}
