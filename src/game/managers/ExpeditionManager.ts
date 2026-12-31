import { getScenery, whenScenery } from '@rendering/scene/scenery-loader'
import { findPenFor } from '@systems/capture'
import { generateWildPopulation, HUB_ID } from '@systems/maps'
import { MAP_SIZE } from '@systems/terrain/terrain-height'
import { miniMapBiomes } from '@ui/components/mini-map'
import type { GameSystems } from '../SystemsCoordinator'

/** The hub's terrain seed (see SceneManager). */
const HUB_TERRAIN_SEED = 42

/** Where the player arrives on an expedition map, and back at the hub. */
const ARRIVAL = { x: 0, z: 0 }
const HUB_SPAWN = { x: 0, z: 5 }

/**
 * ExpeditionManager
 * Turns a MapManager trip into what is on screen: the hub (terrain, buildings, rails, pens,
 * residents) is swapped for an expedition's own terrain and wild founders, and swapped back on
 * return. The ranch itself keeps running on the economy clock the whole time.
 */
export class ExpeditionManager {
  private readonly systems: GameSystems

  constructor(systems: GameSystems) {
    this.systems = systems
  }

  public initialize(): void {
    // How other worlds look comes with the scenery, which may still be on its way
    this.systems.maps.onTravel((to) => whenScenery(() => this.arrive(to)))
  }

  /** Crates carried home are opened: each founder goes to a pen with room, if there is one. */
  private deliverCrates(): void {
    const { roster, park, ui } = this.systems
    const waiting = roster.getUnassigned()
    let housed = 0
    for (const creature of waiting) {
      const penId = findPenFor(park, roster, creature.genome)
      if (penId && roster.assignToPen(creature.id, penId)) housed++
    }
    if (waiting.length === 0) ui.showToast('🏠 Back at the hub')
    else if (housed === waiting.length)
      ui.showToast(`🏠 Home: ${housed} founder(s) settled into pens`)
    else {
      ui.showToast(
        `🏠 Home: ${housed} housed, ${waiting.length - housed} waiting for a pen with room (J)`
      )
    }
  }

  private mapColor = (x: number, z: number): string => {
    const color = this.systems.scene.terrainSystem.getMapColorAt(x, z) ?? [109, 134, 86]
    return `#${color.map((c) => c.toString(16).padStart(2, '0')).join('')}`
  }

  private arrive(mapId: string): void {
    const { scene, build, residents, creatures, capture, camera, ui, maps, railway } = this.systems
    const experiment = creatures.getExperimentCreature()

    if (mapId === HUB_ID) {
      scene.loadTerrain(HUB_TERRAIN_SEED, HUB_ID)
      scene.setHubVisible(true)
      build.setHubOpen(true)
      residents.setVisible(true)
      if (experiment) experiment.group.visible = true
      creatures.restoreHubWild()
      capture.applyCaptured()
      camera.setSwimmer(null)
      camera.teleport(HUB_SPAWN.x, HUB_SPAWN.z)
      railway.drawMiniMap()
      this.deliverCrates()
      return
    }

    const def = maps.getCurrentDef()
    if (!def) return
    scene.setHubVisible(false)
    build.setHubOpen(false)
    residents.setVisible(false)
    if (experiment) experiment.group.visible = false
    scene.loadTerrain(def.seed, def.id)
    const { terrainSystem } = scene
    const heightAt = terrainSystem.getHeightSampler()
    const scenery = def.sea ? getScenery() : null
    camera.setSwimmer(scenery ? new scenery.Swimmer(heightAt) : null)
    creatures.spawnFounders(
      generateWildPopulation(def),
      ARRIVAL,
      scenery ? new scenery.SeaLife(heightAt, MAP_SIZE) : undefined
    )
    capture.applyCaptured() // founders already crated stay gone
    camera.teleport(ARRIVAL.x, ARRIVAL.z)
    camera.face(0)
    ui.drawMiniMapBackground([], miniMapBiomes(this.mapColor))
    const hidden = creatures.countHidden()
    ui.showToast(
      def.sea
        ? `🧭 ${def.name}: walk into the water and swim where you look`
        : hidden > 0
          ? `🧭 ${def.name}: ${hidden} elusive founders only roam at night (N tells the time)`
          : `🧭 ${def.name}: find a founder to bring home`,
      4000
    )
  }
}
