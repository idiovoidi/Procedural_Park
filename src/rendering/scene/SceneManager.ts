import { disposeThreeObject, log } from '@core/utils'
import { type ShaderConfig, ShaderManager } from '@rendering/shaders'
import type { GroundMap } from '@rendering/world/ground-map'
import type { LampSpot } from '@rendering/world/lamps'
import { themeFor } from '@rendering/world/theme-for'
import { type WorldQuality, WorldView } from '@rendering/world/WorldView'
import { worldUniforms } from '@rendering/world/world-uniforms'
import { buildZoneFootprint, parkFootprints } from '@systems/layout/park-sites'
import { WorldLayout } from '@systems/layout/WorldLayout'
import { HUB_ID } from '@systems/maps'
import { TerrainSystem } from '@systems/terrain'
import {
  Railway,
  type StationDef,
  type TrackPath,
  type Train,
  trackFootprints,
} from '@systems/track'
import * as THREE from 'three'
import { EnvironmentInteractions } from './environment-interactions'
import type { HoloGlobe } from './globe/HoloGlobe'
import type { ParkGarden } from './park-garden'
import { ParkStructures } from './park-structures'
import { getScenery, type Scenery, whenScenery } from './scenery-loader'

export class SceneManager {
  public scene: THREE.Scene
  public renderer: THREE.WebGLRenderer
  /** The track at eye level: wild creatures live beside it, and the map draws it. */
  public curve: THREE.CatmullRomCurve3
  /** Centre line of the rails themselves. */
  public trackCurve: THREE.CatmullRomCurve3
  /** Everything standing on the ground, seen from above: drives the map and placement. */
  public layout: WorldLayout
  /** Where the tram stops, after being fitted to the layout. */
  public stations: StationDef[]
  /** The park's own track. What is on show can be a friend's (see `layRailway`). */
  public readonly railway: Railway
  /** The train on the track that is on show, once the scenery is here. `TrainManager` runs it. */
  public train: Train | null = null
  public terrainSystem: TerrainSystem
  /** Highest pixel ratio the renderer may use (lowered by the quality governor). */
  private pixelRatioCap = 2
  /** The railway as built, hidden while away from the hub. */
  private track: ReturnType<Scenery['buildTrainTrack']> | null = null
  private trainModel: ReturnType<Scenery['buildTrain']> | null = null
  private hubLamps: LampSpot[] = []
  /** The hub's ground, and how it was before anything was laid on it. */
  private hubGround: { map: GroundMap; bare: Uint8Array } | null = null
  private readonly hubHeightAt: (x: number, z: number) => number
  private garden: ParkGarden | null = null
  /** The small globe beside where travellers land. */
  private fieldGlobe: HoloGlobe | null = null
  /** Lamps of whatever stands in the world being visited, besides the globe's. */
  private awayLamps: LampSpot[] = []
  private hubVisible = true
  /** Share of their usual range plants are drawn to. */
  private plantRange = 1
  private plain = false
  public environmentInteractions: EnvironmentInteractions
  public parkStructures: ParkStructures
  /** Light, sky, air and grass round the camera. */
  private world: WorldView
  private shaderManager: ShaderManager
  private onShaderManagerRecreated: ((manager: ShaderManager) => void) | null = null
  private currentDayNightMode: 'day' | 'night' = 'day'
  private handleResizeBound: () => void
  private disposed = false

  constructor(container: HTMLElement) {
    // Scene setup
    this.scene = new THREE.Scene()

    // Clear any existing Three.js canvas to prevent WebGL context conflicts
    const existingCanvas = container.querySelector('canvas')
    if (existingCanvas?.getContext('webgl')) {
      container.removeChild(existingCanvas)
    }

    // Renderer setup
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
    })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.pixelRatioCap))
    this.renderer.setSize(window.innerWidth, window.innerHeight)
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    container.appendChild(this.renderer.domElement)

    // Initialize terrain and interaction systems
    this.terrainSystem = new TerrainSystem(this.scene)
    this.environmentInteractions = new EnvironmentInteractions(this.scene)

    this.world = new WorldView(this.scene, this.renderer, themeFor(HUB_ID))

    // Generate sophisticated terrain first
    this.terrainSystem.generateTerrain(42)
    this.environmentInteractions.generateInteractionPoints(this.terrainSystem, 123)

    // Lay the railway over the terrain
    // (by the hub's own heights: later the player may be away, where the land is not this one)
    this.hubHeightAt = this.terrainSystem.getHeightSampler()
    this.layout = new WorldLayout()
    const sites = parkFootprints()
    this.layout.add(...sites)
    this.railway = new Railway(
      this.hubHeightAt,
      sites.filter((f) => f.kind !== 'boundary' && f.kind !== 'build-zone'),
      buildZoneFootprint()
    )
    const path = this.railway.getPath()
    this.stations = path.stations
    this.layout.add(...trackFootprints(path.trackCurve, path.stations))
    const clashes = this.layout.findOverlaps()
    if (clashes.length > 0) {
      console.warn(
        'Layout overlaps:',
        clashes.map(({ a, b }) => `${a.label} / ${b.label}`)
      )
    }
    this.trackCurve = path.trackCurve
    this.curve = path.rideCurve
    this.parkStructures = new ParkStructures(this.scene)
    const map = this.terrainSystem.getGround()
    if (map) this.hubGround = { map, bare: map.keep() }
    whenScenery((scenery) => {
      if (!this.disposed) this.furnishHub(scenery)
    })

    // Initialize shader manager for post-processing (camera will be set on first render)
    this.shaderManager = new ShaderManager(
      this.renderer,
      this.scene,
      new THREE.PerspectiveCamera(),
      this.createShaderCallbacks()
    )

    // Handle window resize
    this.handleResizeBound = () => this.handleResize()
    window.addEventListener('resize', this.handleResizeBound)
  }

  /** The track on show. */
  public getTrack(): TrackPath {
    return { trackCurve: this.trackCurve, rideCurve: this.curve, stations: this.stations }
  }

  /** Put up the buildings, rails and garden, and wear the park into the ground round them. */
  private furnishHub(scenery: Scenery): void {
    this.parkStructures.buildAll(scenery, this.hubHeightAt)
    this.train = new scenery.Train(this.getTrack())
    this.trainModel = scenery.buildTrain()
    this.trainModel.update(this.train, 0)
    this.scene.add(this.trainModel.group)
    this.buildRailway(scenery)
    this.garden = new scenery.ParkGarden(
      this.parkStructures.getStructures(),
      this.layout,
      this.hubHeightAt
    )
  }

  /** Build the rails and halts of the current track, and wear the ground along them. */
  private buildRailway(scenery: Scenery): void {
    this.track?.dispose()
    this.track = scenery.buildTrainTrack(this.trackCurve, this.hubHeightAt, this.stations)
    this.scene.add(this.track.group)
    this.hubLamps = [...this.parkStructures.getLamps(), ...this.track.lamps]
    if (this.hubGround) {
      const { map, bare } = this.hubGround
      map.restore(bare)
      scenery.layGround(map, this.layout, this.hubLamps)
      map.keep()
    }
    this.setHubVisible(this.hubVisible)
  }

  /**
   * Take up the rails and lay another park's: the one just loaded, or a friend's on a visit.
   * Whatever is built on the ground has to stamp itself in again (`ParkView.refreshGround`).
   * The train starts from `trainAt`, a share of the way round.
   */
  public layRailway(path: TrackPath, trainAt = 0): void {
    if (path.trackCurve === this.trackCurve) return
    this.train?.setPath(path, trainAt)
    this.trackCurve = path.trackCurve
    this.curve = path.rideCurve
    this.stations = path.stations
    this.layout.add(...trackFootprints(path.trackCurve, path.stations))
    // Before the scenery has downloaded there is nothing to take up: furnishHub builds this one
    const scenery = getScenery()
    if (scenery && this.track) this.buildRailway(scenery)
  }

  /**
   * Show or hide everything that belongs to the hub: the park buildings, the railway and the
   * markers. The terrain itself is swapped with `loadTerrain`.
   */
  public setHubVisible(visible: boolean): void {
    this.hubVisible = visible
    this.parkStructures.getStructures().visible = visible
    if (this.track) this.track.group.visible = visible
    if (this.trainModel) this.trainModel.group.visible = visible
    this.world.lamps.set(
      visible ? this.hubLamps : [],
      (visible && this.trainModel?.lamps) || undefined
    )
  }

  /** Stand a globe in the world being visited, or take it away with null. */
  public setFieldGlobe(globe: HoloGlobe | null): void {
    if (this.fieldGlobe) {
      this.fieldGlobe.dispose()
      disposeThreeObject(this.fieldGlobe.group)
      this.fieldGlobe.group.removeFromParent()
    }
    this.fieldGlobe = globe
    if (!globe) return
    globe.setPlain(this.plain)
    this.scene.add(globe.group)
    this.world.lamps.set([...globe.lamps, ...this.awayLamps])
  }

  /** Light the lamps of camps and the like in the world being visited. */
  public setAwayLamps(lamps: LampSpot[]): void {
    this.awayLamps = lamps
    if (!this.hubVisible) this.world.lamps.set([...(this.fieldGlobe?.lamps ?? []), ...lamps])
  }

  /** The globe standing in this world, if there is one. */
  public getGlobe(): HoloGlobe | null {
    return this.hubVisible ? this.parkStructures.getGlobe() : this.fieldGlobe
  }

  /** Go to a map: the hub (seed 42, flat park) or an expedition's own land, light and air. */
  public loadTerrain(seed: number, mapId: string): void {
    const theme = themeFor(mapId)
    this.terrainSystem.generateTerrain(seed, mapId === HUB_ID, theme)
    this.world.setTheme(theme)
  }

  public getDayNightMode(): 'day' | 'night' {
    return this.currentDayNightMode
  }

  /** Bring on day or night: a few seconds of dusk or dawn, or `instant`ly. */
  public setDayNightMode(mode: 'day' | 'night', instant = false) {
    this.currentDayNightMode = mode
    this.world.setNight(mode === 'night', instant)
  }

  public render(camera: THREE.Camera, deltaTime: number = 0) {
    // Update shader manager's camera reference without destroying pipeline
    if (this.shaderManager && camera !== this.shaderManager.getCamera()) {
      this.shaderManager.setCamera(camera)
    }

    this.world.follow(camera)
    this.terrainSystem.follow(camera.position, this.plantRange)
    this.garden?.cull(camera.position, this.plantRange)
    this.getGlobe()?.update(worldUniforms.uTime.value, camera.position)

    // Use shader manager for rendering with post-processing
    this.shaderManager.render(deltaTime)
  }

  public update(time: number, deltaSeconds = 0) {
    this.world.update(time, deltaSeconds)
    if (this.hubVisible && this.train) this.trainModel?.update(this.train, deltaSeconds)
    // Update park structure animations
    if (this.parkStructures) {
      this.parkStructures.update(time)
    }
  }

  public getCanvas(): HTMLCanvasElement {
    return this.renderer.domElement
  }

  public getShaderManager(): ShaderManager {
    return this.shaderManager
  }

  public onShaderManagerRecreate(callback: (manager: ShaderManager) => void): void {
    this.onShaderManagerRecreated = callback
    if (this.shaderManager && this.onShaderManagerRecreated) {
      this.onShaderManagerRecreated(this.shaderManager)
    }
  }

  public capturePhoto(): string {
    return this.renderer.domElement.toDataURL('image/jpeg', 0.85)
  }

  // Shader management methods
  public updateShaderConfig(config: Partial<ShaderConfig>): void {
    this.shaderManager.updateConfig(config)
  }

  public getShaderConfig(): ShaderConfig {
    return this.shaderManager.getConfig()
  }

  public setShaderEnabled(enabled: boolean): void {
    this.shaderManager.setEnabled(enabled)
  }

  public hasShaderErrors(): boolean {
    return this.shaderManager.hasErrors()
  }

  // Performance monitoring methods
  public getShaderPerformanceMetrics() {
    return this.shaderManager.getPerformanceMetrics()
  }

  public getShaderPerformanceReport(): string {
    return this.shaderManager.getPerformanceReport()
  }

  public setShaderAutoPerformanceAdjustment(enabled: boolean): void {
    this.shaderManager.setAutoPerformanceAdjustment(enabled)
  }

  public isShaderAutoPerformanceAdjustmentEnabled(): boolean {
    return this.shaderManager.isAutoPerformanceAdjustmentEnabled()
  }

  public getShaderQualityLevel(): string {
    return this.shaderManager.getCurrentQualityLevel()
  }

  /** Apply a graphics quality: pixel density cap and shadows. Costs a resize, so call it rarely. */
  public setQuality(preset: WorldQuality & { pixelRatio: number; plantRange: number }): void {
    this.pixelRatioCap = preset.pixelRatio
    this.renderer.shadowMap.enabled = preset.shadows
    this.world.setQuality(preset)
    this.plantRange = preset.plantRange
    this.plain = preset.plain
    this.parkStructures.setPlain(preset.plain)
    this.fieldGlobe?.setPlain(preset.plain)
    // Shadow-casting changes need every material to be rebuilt once.
    this.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material
      for (const mat of Array.isArray(m) ? m : m ? [m] : []) mat.needsUpdate = true
    })
    this.handleResize()
  }

  /** What draws the picture: the graphics card's name, or the software standing in for one. */
  public getRendererName(): string {
    const gl = this.renderer.getContext()
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    return String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
  }

  public getPixelRatio(): number {
    return this.renderer.getPixelRatio()
  }

  // Handle window resize with proper aspect ratio and pixel density management
  private handleResize(): void {
    const width = window.innerWidth
    const height = window.innerHeight
    const pixelRatio = Math.min(window.devicePixelRatio, this.pixelRatioCap)

    // Update renderer size and pixel ratio
    this.renderer.setPixelRatio(pixelRatio)
    this.renderer.setSize(width, height)

    // Update post-processing pipeline
    this.shaderManager.setSize(width, height)

    // Note: Camera aspect ratio is handled by CameraController
  }

  // Public method to trigger resize (useful for programmatic resizing)
  public resize(width?: number, height?: number): void {
    if (width && height) {
      // Custom size
      const pixelRatio = Math.min(window.devicePixelRatio, this.pixelRatioCap)
      this.renderer.setPixelRatio(pixelRatio)
      this.renderer.setSize(width, height)
      this.shaderManager.setSize(width, height)
    } else {
      // Use current window size
      this.handleResize()
    }
  }

  // Create shader callbacks for UI integration
  private createShaderCallbacks() {
    return {
      onPerformanceAdjustment: (_config: ShaderConfig, reason: string) => {
        log.debug(`Shader quality auto-adjusted: ${reason}`)
      },
      onPerformanceWarning: (message: string) => {
        console.warn(`Shader performance: ${message}`)
      },
    }
  }

  // Cleanup method for proper resource disposal
  public dispose(): void {
    this.disposed = true
    window.removeEventListener('resize', this.handleResizeBound)

    if (this.shaderManager) {
      this.shaderManager.dispose()
    }

    this.world.dispose()

    if (this.terrainSystem) {
      this.terrainSystem.dispose()
    }

    this.trainModel?.dispose()

    if (this.parkStructures) {
      this.parkStructures.dispose()
    }

    disposeThreeObject(this.scene, false)

    if (this.renderer) {
      this.renderer.dispose()
      if (this.renderer.domElement.parentElement) {
        this.renderer.domElement.parentElement.removeChild(this.renderer.domElement)
      }
    }
  }
}
