import type { SceneManager } from '@rendering/scene'
import { buildZoneFootprint } from '@systems/layout/park-sites'
import type { GridBounds } from '@systems/park'
import type { Railway, TrackPath } from '@systems/track'
import { miniMapBiomes, miniMapTrack } from '@ui/components/mini-map'
import type { UIManager } from '@ui/managers'
import type { BuildModeManager } from './BuildModeManager'
import type { CreatureManager } from './CreatureManager'

interface Dependencies {
  scene: SceneManager
  creatures: CreatureManager
  build: BuildModeManager
  ui: UIManager
}

/**
 * RailwayManager
 * Puts a railway on screen: the rails and halts, the maps, and the wild creatures
 * that roam beside it. That is the player's own track (see Railway), except on a visit, when the
 * friend's park is shown with the friend's track.
 */
export class RailwayManager {
  private readonly deps: Dependencies
  private readonly own: Railway
  private readonly biomes: Map<string, string>
  private visiting = false
  /** Where the player's own train was when they went visiting. */
  private leftAt = 0

  constructor(own: Railway, deps: Dependencies) {
    this.own = own
    this.deps = deps
    this.biomes = miniMapBiomes((x, z) => deps.scene.terrainSystem.getBiomeAt(x, z))
    this.follow(own.getPath())
    own.onChange((path) => {
      deps.creatures.setCurve(path.rideCurve)
      if (this.visiting) return
      this.show(path)
      deps.build.refreshGround()
    })
  }

  /** The player's own railway, which is what a save keeps. */
  public getOwn(): Railway {
    return this.own
  }

  /**
   * Show the track of the park being visited. An older game sends none: go round its land.
   * `trainAt` is where the friend's train is, a share of the way round, if they said.
   */
  public showFriend(railway: unknown, bounds: GridBounds, trainAt?: number): void {
    if (!this.visiting) this.leftAt = this.deps.scene.train?.getProgress() ?? 0
    this.visiting = true
    const at = trainAt !== undefined && trainAt >= 0 && trainAt <= 1 ? trainAt : 0
    this.show(this.own.pathFor(railway, buildZoneFootprint(bounds)), at)
  }

  /** Back home. */
  public showOwn(): void {
    this.visiting = false
    this.show(this.own.getPath(), this.leftAt)
  }

  /** Put the park back on the mini-map after a trip. */
  public drawMiniMap(): void {
    this.deps.ui.drawMiniMapBackground(miniMapTrack(this.own.getPath().rideCurve), this.biomes)
  }

  /** Whether the train on show is a friend's. */
  public isVisiting(): boolean {
    return this.visiting
  }

  private show(path: TrackPath, trainAt = 0): void {
    this.deps.scene.layRailway(path, trainAt)
    this.follow(path)
  }

  private follow(path: TrackPath): void {
    const { ui } = this.deps
    ui.drawMiniMapBackground(miniMapTrack(path.rideCurve), this.biomes)
  }
}
