import type { MarketDesk } from '../market/MarketDesk'
import type { GameSystems } from '../SystemsCoordinator'
import { LateDesk } from './late-desk'

/** Opens the Market. */
export class MarketUIManager {
  private readonly systems: GameSystems
  private readonly desk: LateDesk<MarketDesk>

  constructor(systems: GameSystems) {
    this.systems = systems
    this.desk = new LateDesk(() =>
      import('../market/MarketDesk').then((m) => new m.MarketDesk(systems))
    )
  }

  public toggle(): void {
    this.desk.toggle(this.systems.ui.getMarketPanel())
  }
}
