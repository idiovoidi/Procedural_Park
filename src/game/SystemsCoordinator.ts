import { log } from '@core/utils'
import * as THREE from 'three'
/**
 * SystemsCoordinator
 * Initializes and coordinates all game systems
 */

import { GAME_CONFIG } from '@core/constants'
import {
  BuildModeManager,
  CaptureManager,
  CreatureManager,
  EmployeeManager,
  KinlandsManager,
  MultiplayerManager,
  RailwayManager,
  ResidentManager,
  ShaderService,
} from '@game/managers'
import { VideoRecorder } from '@game/VideoRecorder'
import { SceneManager, sceneryReady } from '@rendering/scene'
import type { ShaderConfig } from '@rendering/shaders'
import { ArenaSystem } from '@systems/arena'
import { AudioManager } from '@systems/audio'
import { BreedingSystem } from '@systems/breeding'
import { CameraController } from '@systems/camera'
import { CareSystem } from '@systems/care'
import { Codex } from '@systems/codex'
import { ContractBoard } from '@systems/contracts'
import { CurrencyManager } from '@systems/currency'
import { SimClock } from '@systems/economy'
import { FoodManager } from '@systems/food'
import { getStoreItem } from '@systems/food/store-data'
import { InputManager } from '@systems/input'
import { MapManager } from '@systems/maps'
import { AutoSeller, MarketSystem } from '@systems/market'
import { PenGrid } from '@systems/park'
import { PhotoPay, PhotoSystem } from '@systems/photo'
import { inventoryCapacity, ProductionSystem, ResourceInventory } from '@systems/production'
import {
  PARK_TIERS,
  ParkTierTracker,
  readParkStats,
  tierLockReason,
  unlocksBetween,
} from '@systems/progression'
import { Roster } from '@systems/roster'
import { AwayPurse, BreedersAssistant, JOB_FEATURE, levelCap, StaffSystem } from '@systems/staff'
import { createStateSyncHelpers, type GameStateType, IntegratedStateManager } from '@systems/state'
import { MAP_SIZE, WATER_LEVEL } from '@systems/terrain/terrain-height'
import { DebugPanel } from '@ui/debug'
import { UIManager } from '@ui/managers'
import type { TrainManager } from './managers/TrainManager'

const mapDirection = new THREE.Vector3()

export interface GameSystems {
  scene: SceneManager
  camera: CameraController
  ui: UIManager
  photo: PhotoSystem
  /** What photos pay: once per creature per park day. */
  photoPay: PhotoPay
  audio: AudioManager
  video: VideoRecorder
  debug: DebugPanel
  input: InputManager
  state: IntegratedStateManager
  syncHelpers: ReturnType<typeof createStateSyncHelpers>
  creatures: CreatureManager
  multiplayer: MultiplayerManager
  shaders: ShaderService
  food: FoodManager
  currency: CurrencyManager
  /** Fixed-step clock that drives the park economy (production, hunger, breeding timers). */
  simClock: SimClock
  /** The creatures the player owns (genomes, care stats, age, lineage). */
  roster: Roster
  /** The hub build grid: fences, terrain edits and the pens they enclose. */
  park: PenGrid
  /** Feeding, hunger and mood for owned creatures. */
  care: CareSystem
  /** Every species met: photographed, captured or bred. */
  codex: Codex
  /** Pairing creatures in dens, eggs and hatching. */
  breeding: BreedingSystem
  /** Resource output, collector bins and the player's carried resources. */
  production: ProductionSystem
  resources: ResourceInventory
  /** Selling resources and creatures for Safari Coins. */
  market: MarketSystem
  /** Sells output by itself above a price floor, once an auto-sell valve is built. */
  autoSell: AutoSeller
  /** Employees who look after the creatures for a wage. */
  staff: StaffSystem
  /** What employees pay from, and how that went while the player was away. */
  purse: AwayPurse
  /** Breeders' assistants who pick pairs and start breeds toward a target. */
  assistant: BreedersAssistant
  /** The optional auto-battler ladder. */
  arena: ArenaSystem
  /** Which map the player is on and which expeditions are unlocked. */
  maps: MapManager
  /** The world whose creatures evolve by themselves. */
  kinlands: KinlandsManager
  /** Buyers who pay a premium for specific traits (GDD 7.3). */
  contracts: ContractBoard
  /** How far the park has come: Settler to Legend (GDD 15.1). */
  tier: ParkTierTracker
  /** The park's one track, and whichever track is on show. */
  railway: RailwayManager
  /** Runs the train on it, once the train has downloaded (just after the scenery). */
  train?: TrainManager
  /** First-person building of fences, troughs and bins on the hub grid. */
  build: BuildModeManager
  /** Winning wild creatures' trust and crating them into the roster. */
  capture: CaptureManager
  /** The owned creatures drawn wandering inside their pens. */
  residents: ResidentManager
  /** The people who work here, drawn on their rounds. */
  employees: EmployeeManager
}

export class SystemsCoordinator {
  private systems!: GameSystems
  private container: HTMLElement

  constructor(container: HTMLElement) {
    this.container = container
  }

  /**
   * Initialize all game systems
   */
  public async initialize(): Promise<GameSystems> {
    // Initialize state manager first
    const stateManager = new IntegratedStateManager()

    // Preload shader resources
    this.preloadShaderResources()

    // Initialize shader service
    const shaderService = new ShaderService()

    // Initialize input manager
    const inputManager = new InputManager()

    // Initialize core systems
    const sceneManager = new SceneManager(this.container)
    const cameraController = new CameraController(inputManager)
    const uiManager = new UIManager()
    const photoSystem = new PhotoSystem()
    const audioManager = new AudioManager()
    const videoRecorder = new VideoRecorder(sceneManager.getCanvas())
    const debugPanel = new DebugPanel()

    // Setup camera mouse controls
    cameraController.setupMouseControls(sceneManager.getCanvas())
    cameraController.setGroundHeightSampler((x, z) =>
      sceneManager.terrainSystem.getFloorHeightAt(x, z)
    )
    uiManager.setWorldMapSource({
      mapSize: MAP_SIZE,
      waterLevel: WATER_LEVEL,
      heightAt: (x, z) => sceneManager.terrainSystem.getHeightAt(x, z),
      biomeAt: (x, z) => sceneManager.terrainSystem.getBiomeAt(x, z),
      getAway: () => {
        const { terrainSystem } = sceneManager
        if (maps.isAtHub()) return null
        return {
          id: maps.getCurrentId(),
          colorAt: (x, z) => terrainSystem.getMapColorAt(x, z) ?? [109, 134, 86],
        }
      },
      layout: sceneManager.layout,
      getPlayer: () => {
        const pos = cameraController.camera.position
        const dir = cameraController.camera.getWorldDirection(mapDirection)
        return { x: pos.x, z: pos.z, heading: Math.atan2(dir.z, dir.x) }
      },
      getCreatures: () =>
        creatureManager
          .getCreatures()
          .map((c) => ({ x: c.group.position.x, z: c.group.position.z })),
    })
    uiManager.onWorldMapToggle((open) => cameraController.setInputSuspended(open))

    // Connect shader service to scene manager
    shaderService.setShaderManager(sceneManager.getShaderManager())
    sceneManager.updateShaderConfig(shaderService.getConfig())

    // Reconnect shader service when shader manager is recreated (e.g., camera change)
    sceneManager.onShaderManagerRecreate((manager) => {
      shaderService.setShaderManager(manager)
    })

    // Initialize sync helpers
    const syncHelpers = createStateSyncHelpers(
      stateManager.getSubsystemStateManager(),
      cameraController,
      uiManager
    )

    // Setup auto-sync for camera
    syncHelpers.camera?.setupAutoSync(100)

    // Initialize creature manager
    const creatureManager = new CreatureManager(
      sceneManager.scene,
      sceneManager.curve,
      cameraController,
      stateManager,
      sceneManager.parkStructures,
      (x, z) => sceneManager.terrainSystem.getFloorHeightAt(x, z)
    )

    // Initialize multiplayer manager
    const multiplayerManager = new MultiplayerManager(
      sceneManager.scene,
      stateManager,
      syncHelpers,
      uiManager,
      audioManager,
      cameraController
    )

    // Initialize food manager
    const foodManager = new FoodManager()

    // Initialize currency manager
    const currencyManager = new CurrencyManager(GAME_CONFIG.STARTING_CURRENCY)

    // Initialize the economy clock (systems subscribe to its ticks as they are added)
    const simClock = new SimClock()

    // Initialize the roster; owned creatures age with the economy clock
    const roster = new Roster()
    simClock.onTick(() => roster.advanceTicks(1))

    // Initialize the hub build grid and the care loop that looks after penned creatures
    const park = new PenGrid()
    const care = new CareSystem(roster, park)
    simClock.onTick((tick) => care.tick(tick))

    // The codex learns every species the player owns, however it was obtained
    const codex = new Codex()
    roster.onChange((change) => {
      if (change.reason === 'added') codex.recordOwned(change.creature)
    })

    // Breeding: eggs hatch on the economy clock, so they also hatch while the game is closed
    const breeding = new BreedingSystem(roster, park, currencyManager, GAME_CONFIG.WORLD_SEED)
    simClock.onTick((tick) => breeding.tick(tick))

    // Production runs after care in each tick, so a creature fed this cycle produces this cycle
    const resources = new ResourceInventory()
    const production = new ProductionSystem(roster, park, resources)
    simClock.onTick((tick) => production.tick(tick))

    // The market sells what production makes; demand recovers with the clock
    const market = new MarketSystem(roster, resources, currencyManager)
    simClock.onTick(() => market.tick())

    // Silos raise how much of each resource can be held; valves sell it above a price floor
    resources.setCapacity(inventoryCapacity(park))
    const autoSell = new AutoSeller(market, resources, park)
    simClock.onTick((tick) => autoSell.tick(tick))

    // The park tier; it opens maps, keepers, silos, valves and assistants as it rises
    const tier = new ParkTierTracker()

    // The Contract Board posts and expires requests on the same clock
    const maps = new MapManager()
    // The Kinlands live on by the same clock, wherever the player is
    const kinlands = new KinlandsManager(maps)
    simClock.onTick(() => kinlands.tick())
    const arena = new ArenaSystem(roster, currencyManager)
    // Keepers work after production in each feeding cycle, so food is in place for the next one
    // While the player is away the team pays its way with goods it sells (see AwayPurse)
    const purse = new AwayPurse(currencyManager, market, resources)
    const staff = new StaffSystem({
      roster,
      grid: park,
      care,
      production,
      wallet: purse,
      bag: foodManager,
      prices: (id) => getStoreItem(id)?.price,
      lock: (job) => tierLockReason(JOB_FEATURE[job], tier.getIndex()),
      levelCap: () => levelCap(tier.getIndex()),
    })
    simClock.onTick((tick) => staff.tick(tick))
    simClock.onAway(purse)
    simClock.onAway({ back: () => staff.resume() })
    // Ticks after breeding, so dens that hatched this tick are free for the assistant
    const assistant = new BreedersAssistant({
      roster,
      den: breeding,
      wallet: purse,
      lock: () => tierLockReason('assistant', tier.getIndex()),
    })
    simClock.onTick((tick) => assistant.tick(tick))
    const contracts = new ContractBoard(roster, currencyManager, GAME_CONFIG.WORLD_SEED)
    simClock.onTick((tick) => contracts.tick(tick))
    // Groomed creatures' goods, and creatures a vet looks after, are worth more to buyers
    const valueBonus = (id: string) => staff.getValueBonus(id)
    market.setBonuses({ goods: () => staff.getPriceBonus(), creature: valueBonus })
    contracts.setCreatureBonus(valueBonus)

    // The park tier is checked once a feeding cycle, after everything else has run
    simClock.onTick((tick) => {
      if (tick % GAME_CONFIG.ECONOMY.FEED_CYCLE_TICKS !== 0) return
      tier.update(readParkStats({ currency: currencyManager, roster, codex, grid: park, staff }))
      // New contracts ask for more as the park grows
      contracts.setLevel(tier.getIndex())
    })

    // Build mode draws the hub grid and lets the player edit it
    const build = new BuildModeManager({
      scene: sceneManager.scene,
      camera: cameraController,
      input: inputManager,
      park,
      currency: currencyManager,
      resources,
      ui: uiManager,
      heightAt: (x, z) => sceneManager.terrainSystem.getFloorHeightAt(x, z),
      layout: sceneManager.layout,
      ground: sceneManager.terrainSystem.getGround(),
    })
    // Silos and auto-sell valves open with the Curator tier; pieces already built keep working
    build
      .getController()
      .setLock((tool) =>
        tool === 'silo' || tool === 'valve' ? tierLockReason(tool, tier.getIndex()) : null
      )

    // The railway: the park's own track, or a friend's while visiting
    const railway = new RailwayManager(sceneManager.railway, {
      scene: sceneManager,
      creatures: creatureManager,
      build,
      ui: uiManager,
    })

    // Capture: trust from feeding and bait, then a crate into the roster and a pen
    const capture = new CaptureManager({
      scene: sceneManager.scene,
      creatures: creatureManager,
      camera: cameraController,
      food: foodManager,
      currency: currencyManager,
      roster,
      park,
      maps,
      kinlands,
      ui: uiManager,
      input: inputManager,
      audio: audioManager,
      layout: sceneManager.layout,
      heightAt: (x, z) => sceneManager.terrainSystem.getFloorHeightAt(x, z),
      setAway: (id) => residents.setAway(id),
      tame: () => {
        const lab = creatureManager.getExperimentCreature()
        const all = [...residents.getInstances(), ...(lab ? [lab] : [])]
        return all.filter((c) => c.group.visible)
      },
      now: () => simClock.getTick(),
    })

    // Residents: owned creatures shown inside their closed pens
    const residents = new ResidentManager({
      scene: sceneManager.scene,
      roster,
      grid: park,
      camera: cameraController,
      heightAt: (x, z) => sceneManager.terrainSystem.getFloorHeightAt(x, z),
    })

    const employees = new EmployeeManager({
      scene: sceneManager.scene,
      camera: cameraController,
      grid: park,
      roster,
      residents,
      staff,
      heightAt: (x, z) => sceneManager.terrainSystem.getFloorHeightAt(x, z),
    })

    // Store all systems
    this.systems = {
      scene: sceneManager,
      camera: cameraController,
      ui: uiManager,
      photo: photoSystem,
      photoPay: new PhotoPay(),
      audio: audioManager,
      video: videoRecorder,
      debug: debugPanel,
      input: inputManager,
      state: stateManager,
      syncHelpers,
      creatures: creatureManager,
      multiplayer: multiplayerManager,
      shaders: shaderService,
      food: foodManager,
      currency: currencyManager,
      simClock,
      roster,
      park,
      care,
      codex,
      breeding,
      production,
      resources,
      market,
      autoSell,
      maps,
      kinlands,
      arena,
      staff,
      purse,
      assistant,
      contracts,
      tier,
      railway,
      build,
      capture,
      residents,
      employees,
    }

    // The train runs by itself, minding whoever is on the line. Until it is here, the rider waits
    // where it will start.
    const [start, ahead] = [0.015, 0.03].map((t) => sceneManager.curve.getPointAt(t))
    cameraController.camera.position.copy(start)
    cameraController.camera.lookAt(ahead)
    void Promise.all([import('./managers/TrainManager'), sceneryReady]).then(
      ([{ TrainManager }]) => {
        const { train } = sceneManager
        if (train) this.systems.train = new TrainManager({ ...this.systems, train })
      },
      (error) => log.error('The train failed to download; the rails stay empty', error)
    )

    // Setup system callbacks
    this.setupSystemCallbacks()

    return this.systems
  }

  /**
   * Setup callbacks between systems
   */
  private setupSystemCallbacks(): void {
    const { ui, photo, audio, shaders, tier } = this.systems

    // Park tier: shown beside the coins, with a toast when it rises
    ui.updateParkTier(tier.getTier(), tier.getNext())
    tier.onChange((reached, previous) => {
      ui.updateParkTier(reached, tier.getNext())
      const next = tier.getNext()
      const opened = unlocksBetween(PARK_TIERS.indexOf(previous), tier.getIndex())
      const openedText = opened.length > 0 ? ` Opened: ${opened.join(', ')}.` : ''
      ui.showToast(
        next
          ? `🏞 Your park is now a ${reached.name} park!${openedText} Next: ${next.name} (Ranch Book, K, Park tab)`
          : `🏞 Your park is now a ${reached.name} park, the top tier!${openedText}`,
        7000
      )
    })

    // Photo system callbacks
    photo.setCallbacks({
      onShutter: () => audio.playSoundEffect('camera_shutter'),
      onScore: (score) => {
        if (score >= GAME_CONFIG.PHOTO_SCORE_EXCELLENT) {
          audio.playSoundEffect('photo_score', GAME_CONFIG.AUDIO_PHOTO_SCORE)
        }
      },
    })

    // UI audio callbacks
    ui.setAudioCallbacks({
      onClick: () => audio.playSoundEffect('ui_click', GAME_CONFIG.AUDIO_UI_CLICK),
      onHover: () => audio.playSoundEffect('ui_hover', GAME_CONFIG.AUDIO_UI_HOVER),
    })

    // UI game callbacks (these will be set by Game class)
    // onRideSpeedChange, onClearGallery, onRestartRide, onTimeOfDay, onToggleMultiplayer

    // UI shader callbacks
    ui.onShaderConfigChange = (config) => shaders.updateConfig(config as Partial<ShaderConfig>)
    ui.onShaderToggle = (enabled) => {
      if (enabled) {
        shaders.enable()
      } else {
        shaders.disable()
      }
    }
    ui.onShaderPresetLoad = (preset) => shaders.loadPreset(preset as ShaderConfig)
    ui.onAutoPerformanceToggle = (enabled) => {
      shaders.setAutoPerformanceAdjustment(enabled)
    }

    // Initialize shader debug UI
    ui.initializeShaderDebugUI(shaders.getConfig())
    ui.setShaderAutoPerformanceEnabled(false)

    // Setup shader config change callback to update UI
    shaders.onConfigChange((config) => {
      ui.updateShaderDebugUI(config)
    })

    // Setup state change handlers
    this.setupStateHandlers()
  }

  /**
   * Setup state change handlers
   */
  private setupStateHandlers(): void {
    const { state } = this.systems

    // Listen for flow state changes
    state.onFlowStateChange((newState, prevState) => {
      log.debug(`Game state: ${prevState} → ${newState}`)
      this.handleStateChange(newState, prevState)
    })

    // Listen for subsystem state changes
    state.onSubsystemChange('ui', (_event) => {
      // UI updates handled by sync helpers
    })

    state.onSubsystemChange('multiplayer', (event) => {
      const mpState = event.newState as import('@systems/state').MultiplayerState
      const prevState = event.previousState as import('@systems/state').MultiplayerState
      if (mpState.isConnected && !prevState.isConnected) {
        log.debug('Multiplayer connected')
      } else if (!mpState.isConnected && prevState.isConnected) {
        log.debug('Multiplayer disconnected')
      }
    })
  }

  /**
   * Handle flow state changes
   */
  private handleStateChange(_newState: GameStateType, _prevState: GameStateType | null): void {
    const { state, audio } = this.systems
    const config = state.getFlowStateManager().getCurrentConfig()

    audio.setPaused(config.pauseAudio ?? false)
  }

  /**
   * Preload shader resources
   */
  private preloadShaderResources(): void {
    // Shader resources are loaded dynamically, no preload needed
  }

  /**
   * Get all systems
   */
  public getSystems(): GameSystems {
    return this.systems
  }
}
