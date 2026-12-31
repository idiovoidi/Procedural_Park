import type { SceneManager } from '@rendering/scene'
import type { CameraController } from '@systems/camera'
import { buildZoneFootprint } from '@systems/layout/park-sites'
import type { GridBounds } from '@systems/park'
import type { Railway, TrackPath } from '@systems/track'
import { miniMapBiomes, miniMapTrack } from '@ui/components/mini-map'
import type { UIManager } from '@ui/managers'
import type { BuildModeManager } from './BuildModeManager'
import type { CreatureManager } from './CreatureManager'

interface Dependencies {
  scene: SceneManager
  camera: CameraController
  creatures: CreatureManager
  build: BuildModeManager
  ui: UIManager
}

/**
 * RailwayManager
 * Puts a railway on screen: the rails and halts, the tram's ride, the maps, and the wild creatures
 * that roam beside it. That is the player's own track (see Railway), except on a visit, when the
 * friend's park is shown with the friend's track.
 */
export class RailwayManager {
  private readonly deps: Dependencies
  private readonly own: Railway
  private readonly biomes: Map<string, string>
  private visiting = false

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

  /** Show the track of the park being visited. An older game sends none: go round its land. */
  public showFriend(railway: unknown, bounds: GridBounds): void {
    this.visiting = true
    this.show(this.own.pathFor(railway, buildZoneFootprint(bounds)))
  }

  /** Back home. */
  public showOwn(): void {
    this.visiting = false
    this.show(this.own.getPath())
  }

  /** Put the park back on the mini-map after a trip. */
  public drawMiniMap(): void {
    this.deps.ui.drawMiniMapBackground(miniMapTrack(this.own.getPath().rideCurve), this.biomes)
  }

  private show(path: TrackPath): void {
    this.deps.scene.layRailway(path)
    this.follow(path)
  }

  private follow(path: TrackPath): void {
    const { camera, ui } = this.deps
    camera.setCurve(path.rideCurve)
    camera.setStations(path.stations, (station) =>
      ui.showToast(`🚉 ${station.name}: press C to hop off`)
    )
    ui.drawMiniMapBackground(miniMapTrack(path.rideCurve), this.biomes)
  }
}
