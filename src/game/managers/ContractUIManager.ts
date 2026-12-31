import type { ContractDesk } from '../contracts/ContractDesk'
import type { GameSystems } from '../SystemsCoordinator'
import { LateDesk } from './late-desk'

/** Opens the Contract Board. */
export class ContractUIManager {
  private readonly systems: GameSystems
  private readonly desk: LateDesk<ContractDesk>

  constructor(systems: GameSystems) {
    this.systems = systems
    this.desk = new LateDesk(() =>
      import('../contracts/ContractDesk').then((m) => new m.ContractDesk(systems))
    )
  }

  public toggle(): void {
    this.desk.toggle(this.systems.ui.getContractBoard())
  }
}
