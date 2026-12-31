import type { ArenaDesk } from '../arena/ArenaDesk'
import type { GameSystems } from '../SystemsCoordinator'
import { LateDesk } from './late-desk'
import type { SocialManager } from './SocialManager'

/** ArenaUIManager: opens the Arena menu, and passes a friend's duels on to it. */
export class ArenaUIManager {
  private readonly systems: GameSystems
  private readonly social: () => SocialManager
  private readonly desk: LateDesk<ArenaDesk>

  constructor(systems: GameSystems, social: () => SocialManager) {
    this.systems = systems
    this.social = social
    this.desk = new LateDesk(() =>
      import('../arena/ArenaDesk').then((m) => new m.ArenaDesk(systems, social))
    )
  }

  public initialize(): void {
    this.social().duel.onEvent((event) => this.desk.with((desk) => desk.onDuel(event)))
  }

  public toggle(): void {
    this.desk.toggle(this.systems.ui.getArenaPanel())
  }
}
