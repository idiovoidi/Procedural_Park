import { GAME_CONFIG } from '@core/constants'
import type { GlobeState, HoloGlobe } from '@rendering/scene/globe/HoloGlobe'
import { whenScenery } from '@rendering/scene/scenery-loader'
import { worldUniforms } from '@rendering/world/world-uniforms'
import { HUB_ID } from '@systems/maps'
import * as THREE from 'three'
import type { GlobeSession } from '../globe/GlobeSession'
import type { GameSystems } from '../SystemsCoordinator'

const { USE_RANGE_M, FIELD } = GAME_CONFIG.MAPS.GLOBE

const _aim = new THREE.Vector3()

/**
 * GlobeManager
 * The holographic globe as something to walk up to and use: the big one on the plaza at home, and
 * a small one that stands where the player lands in any other world, for the way back. Knows
 * whether the player is standing at one, and opens the world picker, whose code loads then.
 */
export class GlobeManager {
  private readonly systems: GameSystems
  private readonly isVisiting: () => boolean
  private readonly ray = new THREE.Ray()
  /** The small globe in the world being visited. */
  private field: HoloGlobe | null = null
  private session: GlobeSession | null = null
  private loading = false

  constructor(systems: GameSystems, isVisiting: () => boolean) {
    this.systems = systems
    this.isVisiting = isVisiting
  }

  public initialize(): void {
    const { maps, input, scene } = this.systems
    whenScenery(() => this.lightPlaces())
    maps.onChange(() => this.lightPlaces())
    maps.onTravel((to) => this.pitchFieldGlobe(to))
    input.on('world.use', () => this.use())
    // Clicking it with the crosshair on it works as the key does
    scene.getCanvas().addEventListener('mousedown', (e) => {
      if (e.button === 0 && input.isPointerLocked() && this.getUsable()) this.use()
    })
  }

  /** The globe the player is standing at and looking at, if any. */
  public getUsable(): HoloGlobe | null {
    const { maps, camera, build, scene } = this.systems
    if (camera.getMode() === 'ride' || build.isActive()) return null
    const globe = maps.isAtHub() ? scene.parkStructures.getGlobe() : this.field
    if (!globe) return null
    const ball = globe.getBall()
    const at = camera.getPlayerPosition()
    const range = maps.isAtHub() ? USE_RANGE_M : FIELD.USE_RANGE_M
    if (Math.hypot(ball.x - at.x, ball.z - at.z) > range) return null
    this.ray.set(at, camera.camera.getWorldDirection(_aim))
    return globe.isHit(this.ray) ? globe : null
  }

  /** Open the world picker at a globe, or the board at a story stone. Returns whether it did. */
  public use(): boolean {
    if (this.session?.isOpen() || this.systems.kinlands.readNews()) return true
    const globe = this.getUsable()
    if (!globe) return this.systems.kinlands.use()
    if (this.isVisiting()) {
      this.systems.ui.showToast('🏡 Leave your friend’s park before you travel')
      return true
    }
    void this.open(globe)
    return true
  }

  private async open(globe: HoloGlobe): Promise<void> {
    if (this.loading) return
    this.loading = true
    try {
      this.session ??= new (await import('../globe/GlobeSession')).GlobeSession(this.systems)
      this.session.open(globe)
    } catch (error) {
      console.error('Could not load the globe:', error)
      this.systems.ui.showToast('⚠️ The globe would not start. Travel (3) still works.')
    } finally {
      this.loading = false
    }
  }

  /** Show on both globes which worlds are open. */
  private lightPlaces(): void {
    const { maps, scene } = this.systems
    const here = maps.getCurrentId()
    const places = [HUB_ID, ...maps.getMaps().map((m) => m.id)].map((id) => ({
      id,
      state: (id === here ? 'here' : maps.isUnlocked(id) ? 'open' : 'locked') as GlobeState,
    }))
    scene.parkStructures.getGlobe()?.setPlaces(places)
    this.field?.setPlaces(places)
  }

  /** Stand a small globe beside where the player lands, and take the last one away. */
  private pitchFieldGlobe(mapId: string): void {
    const { scene } = this.systems
    scene.setFieldGlobe(null)
    this.field = null
    if (mapId === HUB_ID) return
    whenScenery((scenery) => {
      if (this.systems.maps.getCurrentId() !== mapId) return
      const { X_M: x, Z_M: z, SCALE: scale } = FIELD
      this.field = new scenery.HoloGlobe(worldUniforms.uTime, {
        x,
        y: scene.terrainSystem.getFloorHeightAt(x, z),
        z,
        scale,
        onFountain: false,
      })
      scene.setFieldGlobe(this.field)
      this.lightPlaces()
    })
  }
}
