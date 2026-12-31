import type { CreatureInstance } from '@systems/creatures'
import type { MapManager } from '@systems/maps'
import type { KinlandsSave, KinlandsSession } from '../kinlands/KinlandsSession'
import type { GameSystems } from '../SystemsCoordinator'

export const KINLANDS_ID = 'kinlands'

/**
 * KinlandsManager
 * The door to the world whose creatures evolve. Its code only loads once the player has opened
 * that world; until then this counts the time that passes there and carries its save about
 * unread, so nobody else pays for it.
 */
export class KinlandsManager {
  private readonly maps: MapManager
  private systems: GameSystems | null = null
  private session: KinlandsSession | null = null
  private loading: Promise<KinlandsSession | null> | null = null
  private saved: KinlandsSave | null = null
  /** Goes up when a save is loaded, so a session that is still loading for the last one is dropped. */
  private era = 0

  constructor(maps: MapManager) {
    this.maps = maps
  }

  public initialize(systems: GameSystems): void {
    this.systems = systems
    this.maps.onTravel((to) => {
      if (to !== KINLANDS_ID) {
        this.session?.leave()
        return
      }
      void this.load().then((session) => {
        if (this.maps.getCurrentId() === KINLANDS_ID) session?.enter()
      })
    })
    this.maps.onChange(() => {
      if (this.maps.isUnlocked(KINLANDS_ID)) void this.load()
    })
  }

  private load(): Promise<KinlandsSession | null> {
    if (this.session) return Promise.resolve(this.session)
    this.loading ??= this.fetch(this.era).finally(() => {
      this.loading = null
    })
    return this.loading
  }

  private async fetch(era: number): Promise<KinlandsSession | null> {
    try {
      const { KinlandsSession } = await import('../kinlands/KinlandsSession')
      if (!this.systems) return null
      if (era !== this.era) return await this.fetch(this.era)
      this.session = new KinlandsSession(this.systems, this.saved)
      this.saved = null
      return this.session
    } catch (error) {
      console.error('Could not load the Kinlands:', error)
      this.systems?.ui.showToast('The Kinlands’ creatures could not be loaded')
      return null
    }
  }

  /** The session, for tests and tools. */
  public getSession(): KinlandsSession | null {
    return this.session
  }

  /** One tick of the park clock. */
  public tick(): void {
    if (this.session) this.session.addTicks(1)
    else if (this.saved) this.saved.ticks++
  }

  public update(dt: number): void {
    this.session?.update(dt)
  }

  public prompt(): string | null {
    return this.session?.prompt() ?? null
  }

  public readNews(): boolean {
    return this.session?.readNews() ?? false
  }

  /** Travellers going past: what to call them and where they are off to. */
  public passing(): string | null {
    return this.session?.passing() ?? null
  }

  public use(): boolean {
    return this.session?.use() ?? false
  }

  /** A wild creature was fed. Returns whether that helps it along here. */
  public onFed(creature: CreatureInstance): boolean {
    return this.session?.onFed(creature) ?? false
  }

  public refusal(creature: CreatureInstance): string | null {
    return this.session?.refusal(creature) ?? null
  }

  /** A creature was hurt or killed by something the simulation doesn't know about. */
  public onHurt(creature: CreatureInstance, died: boolean): void {
    this.session?.onHurt(creature, died)
  }

  public onCrated(creature: CreatureInstance): void {
    this.session?.onCrated(creature)
  }

  // ---- Save / load --------------------------------------------------------------------------

  public serialize(): KinlandsSave | undefined {
    return this.session?.serialize() ?? this.saved ?? undefined
  }

  /** Take up a save, or start afresh without one. What it holds is checked when it is opened. */
  public restore(data: unknown): boolean {
    this.session?.dispose()
    this.session = null
    this.era++
    const save = data as KinlandsSave | undefined
    const sound = typeof save?.world === 'object' && Number.isFinite(save.ticks) && save.ticks >= 0
    this.saved = sound ? { world: save.world, ticks: save.ticks } : null
    if (this.maps.isUnlocked(KINLANDS_ID)) void this.load()
    return sound || data === undefined
  }
}
