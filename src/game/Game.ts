import { log } from '@core/utils'
/**
 * Game
 * Main game class - now simplified and modular
 */

import { GAME_CONFIG } from '@core/constants'
import { describeTimeOfDay, timeOfDay } from '@systems/economy'
import { GamepadInput } from '@systems/input'
import type { IntegratedStateManager } from '@systems/state'
import { showErrorScreen } from '@ui/utils/show-error-screen'
import { GameLoop } from './GameLoop'
import { InputHandler, type InputHandlerCallbacks } from './InputHandler'
import {
  ArenaUIManager,
  BreedingUIManager,
  ContractUIManager,
  DisplaySettingsManager,
  ExpeditionManager,
  FoodSystemManager,
  HudManager,
  MapUIManager,
  MarketUIManager,
  PhotoManager,
  RanchBookManager,
  SaveLoadManager,
  SocialManager,
  StaffUIManager,
  ToolBeltManager,
  TouchManager,
} from './managers'
import { type GameSystems, SystemsCoordinator } from './SystemsCoordinator'

export class Game {
  private systems!: GameSystems
  private gameLoop!: GameLoop
  private photos!: PhotoManager
  private food!: FoodSystemManager
  private market!: MarketUIManager
  private breedingUI!: BreedingUIManager
  private ranchBook!: RanchBookManager
  private toolBelt!: ToolBeltManager
  private contractsUI!: ContractUIManager
  private expeditions!: ExpeditionManager
  private mapsUI!: MapUIManager
  private social!: SocialManager
  private arenaUI!: ArenaUIManager
  private staffUI!: StaffUIManager
  private hud!: HudManager
  private touch!: TouchManager
  private display!: DisplaySettingsManager
  private saveLoad!: SaveLoadManager
  private recordingIndicator: HTMLElement | null = null
  private container: HTMLElement
  private initPromise: Promise<void>

  constructor(container: HTMLElement) {
    this.container = container
    this.initPromise = this.initialize()

    // Always expose game instance for debugging
    ;(window as unknown as { game: Game }).game = this
    log.debug('🎮 Procedural Park initialized')
    log.debug('Environment:', import.meta.env.DEV ? 'Development' : 'Production')
    log.debug('Game instance available as window.game')
  }

  /**
   * Initialize the game
   */
  private async initialize(): Promise<void> {
    const loadingEl = document.getElementById('loading')

    try {
      // Show loading screen
      loadingEl?.classList.remove('hidden')

      // Initialize all systems
      const coordinator = new SystemsCoordinator(this.container)
      this.systems = await coordinator.initialize()

      // Initialize game loop
      this.gameLoop = new GameLoop(this.systems)

      // Initialize feature managers
      this.photos = new PhotoManager(this.systems)
      this.food = new FoodSystemManager(this.systems)
      this.market = new MarketUIManager(this.systems)
      this.breedingUI = new BreedingUIManager(this.systems)
      this.ranchBook = new RanchBookManager(this.systems)
      this.contractsUI = new ContractUIManager(this.systems)
      this.expeditions = new ExpeditionManager(this.systems)
      this.mapsUI = new MapUIManager(this.systems)
      this.social = new SocialManager(this.systems)
      this.arenaUI = new ArenaUIManager(this.systems, () => this.social)
      this.staffUI = new StaffUIManager(this.systems)
      this.toolBelt = new ToolBeltManager(this.systems, {
        bag: () => this.food.toggleInventory(),
        feed: () => this.food.feedNearestCreature(),
        lure: () => this.systems.capture.placeLure(),
        crate: () => this.systems.capture.tryCapture(),
        collect: () => this.toolBelt.collect(),
        stock: () => this.toolBelt.stock(),
        shop: () => this.food.toggleStore(),
        photo: () => this.photos.takePhoto(),
        build: () => this.systems.build.toggle(),
        breed: () => this.breedingUI.toggle(),
        market: () => this.market.toggle(),
        book: () => this.ranchBook.toggle(),
        board: () => this.contractsUI.toggle(),
        maps: () => this.mapsUI.toggle(),
        trade: () => this.social.toggle(),
        arena: () => this.arenaUI.toggle(),
        staff: () => this.staffUI.toggle(),
      })
      this.saveLoad = new SaveLoadManager(this.systems, this.photos, () => this.updateLabSign())

      // Setup input handler
      this.setupInputHandler()

      // Setup recording indicator
      this.setupRecordingIndicator()

      // Initialize state machine debug panel in development
      if (import.meta.env.DEV) {
        this.initializeStateDebugPanel()
      }

      // Spawn creatures
      this.systems.creatures.spawnCreatures()
      this.systems.creatures.spawnExperimentCreature()

      // Update lab sign with experiment creature name
      this.updateLabSign()

      // Start ambient sounds
      this.systems.audio.startAmbientSound('forest_ambient', 0.5)

      // Setup UI callbacks
      this.setupUICallbacks()

      // Initialize world state manager
      this.saveLoad.initialize()

      // Initialize food system
      this.food.initialize()
      this.market.initialize()
      this.breedingUI.initialize()
      this.ranchBook.initialize()
      this.systems.ui.onParkTierClick(() => this.ranchBook.openPark())
      this.contractsUI.initialize()
      this.expeditions.initialize()
      this.mapsUI.initialize()
      this.social.initialize()
      this.arenaUI.initialize()
      this.staffUI.initialize()
      this.touch = new TouchManager(this.systems, false)
      this.touch.initialize() // wires the buttons; the display settings decide whether they show
      this.display = new DisplaySettingsManager(this.systems)
      this.display.initialize()
      this.gameLoop.addAlwaysUpdater(() => this.display.update())
      this.photos.getVisitedInstances = () => this.social.visit.getInstances()
      this.gameLoop.addUpdater((dt, now) => this.social.visit.update(dt, now))
      const gamepad = new GamepadInput(this.systems.input)
      gamepad.setOnConnectionChange((connected) =>
        this.systems.ui.showToast(
          connected ? '🎮 Controller connected' : '🎮 Controller disconnected'
        )
      )
      this.gameLoop.addAlwaysUpdater(() => gamepad.update())
      this.toolBelt.initialize()

      // Bring back the ranch from the last session, if there was one
      this.saveLoad.restoreOnStartup()
      this.applyTimeOfDay(this.systems.simClock.getTick(), false)
      this.hud = new HudManager(this.systems)
      this.hud.initialize()

      // Hide loading screen and transition to playing state
      setTimeout(() => {
        loadingEl?.classList.add('hidden')
        this.systems.state.setFlowState('playing')
      }, GAME_CONFIG.LOADING_SCREEN_DELAY_MS)
    } catch (error) {
      console.error('❌ Game initialization failed:', error)
      showErrorScreen('Failed to initialize game systems.', error, 'Initialization Error')

      // Re-throw to propagate to start() method
      throw error
    }
  }

  /**
   * Light the world for the time of day and show or hide the elusive founders, when the clock has
   * crossed dusk or dawn. `announce` says so in a toast (not on loading a save).
   */
  private applyTimeOfDay(tick: number, announce: boolean): void {
    const { scene, creatures, ui } = this.systems
    const night = timeOfDay(tick).night
    if (night === (scene.getDayNightMode() === 'night')) return
    scene.setDayNightMode(night ? 'night' : 'day')
    creatures.setNight(night)
    if (!announce) return
    const hidden = creatures.countHidden()
    if (night) ui.showToast('🌙 Night falls: elusive founders come out to roam', 4000)
    else if (hidden > 0) ui.showToast(`☀️ Dawn: ${hidden} elusive founders have gone to ground`)
    else ui.showToast('☀️ Dawn')
  }

  /**
   * Setup UI callbacks
   */
  private setupUICallbacks(): void {
    const { ui } = this.systems

    ui.onRideSpeedChange = (speed) => {
      this.systems.camera.setRideSpeed(speed)
    }

    ui.onClearGallery = () => {
      this.photos.clearGallery()
    }

    ui.onRestartRide = () => {
      this.restartRide()
    }

    ui.onTimeOfDay = () => {
      const { simClock } = this.systems
      ui.showToast(describeTimeOfDay(simClock.getTick(), simClock.getStepSeconds()), 4000)
    }

    // Day and night follow the park clock: the rarest founders only come out at night.
    this.systems.simClock.onTick((tick) => this.applyTimeOfDay(tick, true))

    ui.onToggleMultiplayer = () => {
      this.systems.multiplayer.toggleUI()
    }

    ui.onTogglePlayerStats = () => this.togglePlayerStats()

    ui.onToggleRanchBook = () => {
      this.ranchBook.toggle()
    }
  }

  /**
   * Setup input handler with callbacks
   */
  private setupInputHandler(): void {
    const callbacks: InputHandlerCallbacks = {
      onTakePhoto: () => this.photos.takePhoto(),
      onExportCreatureCard: () => this.photos.exportCreatureCard(),
      onToggleCamera: () => this.toggleCamera(),
      onRestartRide: () => this.restartRide(),
      onTogglePause: () => this.togglePause(),
      onToggleRecording: () => this.toggleRecording(),
      onToggleShader: () => this.toggleShader(),
      onAdjustShaderThreshold: (direction) => this.adjustShader('threshold', direction),
      onAdjustShaderIntensity: (direction) => this.adjustShader('intensity', direction),
      onRideSpeed: (direction) => {
        this.systems.ui.showToast(`🚂 Ride speed: ${this.systems.ui.stepRideSpeed(direction)}`)
      },
      onTimeOfDay: () => this.systems.ui.showTimeOfDay(),
      onToggleGallery: () => this.systems.ui.toggleGallery(),
      onToggleMap: () => this.systems.ui.toggleWorldMap(),
      onToggleCollection: () => this.systems.ui.toggleCollection(),
      onToggleMultiplayer: () => this.systems.ui.toggleMultiplayer(),
      onToggleSettings: () => this.systems.ui.toggleSettings(),
      onToggleShortcuts: () => this.systems.ui.toggleShortcuts(),
      onTogglePlayerStats: () => this.togglePlayerStats(),
      onJump: () => this.systems.camera.jump(),
      onToggleFoodInventory: () => this.food.toggleInventory(),
      onFeedCreature: () => this.food.feedNearestCreature(),
      onRandomizeCreature: () => this.randomizeCreature(),
      onToggleFoodStore: () => this.food.toggleStore(),
      onToggleMarket: () => this.market.toggle(),
      onToggleBuild: () => this.systems.build.toggle(),
      onToggleBreeding: () => this.breedingUI.toggle(),
      onCrateCreature: () => this.systems.capture.tryCapture(),
      onPlaceLure: () => this.systems.capture.placeLure(),
      onCollect: () => this.toolBelt.collect(),
    }

    new InputHandler(
      this.systems.input,
      this.systems.camera,
      this.systems.state,
      this.systems.ui,
      callbacks
    )
  }

  /**
   * Toggle camera mode
   */
  private toggleCamera(): void {
    this.systems.camera.toggleMode()
    const mode = this.systems.camera.getMode()
    this.systems.ui.showToast(mode === 'freeroam' ? '🎮 Free Roam Mode' : '🎢 Ride Mode')
  }

  /**
   * Restart the ride: put the train back at the start of the track. The wild creatures are
   * left alone, so founders already crated stay gone.
   */
  private restartRide(): void {
    if (!this.systems.maps.isAtHub()) {
      this.systems.ui.showToast('🚂 The train only runs at the hub')
      return
    }
    this.systems.camera.reset()
    this.systems.ui.showToast('🔄 Ride restarted')
  }

  /**
   * Swap the lab's experiment creature for a new random one (X). Only the lab creature changes.
   */
  private randomizeCreature(): void {
    if (!this.systems.maps.isAtHub()) {
      this.systems.ui.showToast('🧬 The lab is back at the hub')
      return
    }
    this.systems.creatures.rerollExperimentCreature()
    this.updateLabSign()
    this.systems.ui.showToast('🧬 New lab creature')
  }

  /**
   * Toggle pause
   */
  private togglePause(): void {
    const currentState = this.systems.state.getFlowState()

    if (currentState === 'playing') {
      this.systems.state.setFlowState('paused')
      this.systems.ui.showToast('⏸ Paused')
    } else if (currentState === 'paused') {
      this.systems.state.setFlowState('playing')
      this.systems.ui.showToast('▶ Resumed')
    }
  }

  /**
   * Toggle recording
   */
  private toggleRecording(): void {
    const { video, ui } = this.systems

    if (video.isCurrentlyRecording()) {
      video.stopRecording()
      ui.showToast('⏹ Recording stopped')
    } else {
      video.startRecording()
      ui.showToast('⏺ Recording started (30s max)')
    }

    this.updateRecordingIndicator()
  }

  /**
   * Toggle shader
   */
  private toggleShader(): void {
    const enabled = this.systems.shaders.toggle()
    this.systems.ui.showToast(enabled ? '🎨 Shader ON' : '🎨 Shader OFF')
  }

  /** Nudge the shader's luminance threshold ([ ]) or intensity ({ }) and show the new value. */
  private adjustShader(setting: 'threshold' | 'intensity', direction: 1 | -1): void {
    const { shaders, ui } = this.systems
    if (setting === 'threshold') {
      shaders.adjustThreshold(direction * GAME_CONFIG.SHADER_THRESHOLD_KEY_STEP)
      ui.showToast(`🎨 Luminance: ${shaders.getConfig().luminanceThreshold.toFixed(2)}`)
    } else {
      shaders.adjustIntensity(direction * GAME_CONFIG.SHADER_INTENSITY_KEY_STEP)
      ui.showToast(`🎨 Intensity: ${shaders.getConfig().intensity.toFixed(2)}`)
    }
  }

  /**
   * Toggle player stats
   */
  private togglePlayerStats(): void {
    this.systems.ui.togglePlayerStats()

    // Update stats when opening
    const progress = this.saveLoad.getPlayerProgress()
    this.systems.ui.updatePlayerStats(progress)

    // Update inventory with sample items (photos as collectibles)
    const inventoryItems: import('@ui/components').InventoryItem[] = [
      {
        id: 'camera',
        name: 'Camera',
        icon: '📷',
        description: 'Your trusty camera for capturing wildlife',
        quantity: 1,
        rarity: 'legendary',
      },
      {
        id: 'photos',
        name: 'Photos',
        icon: '🖼️',
        description: 'Photos you have taken',
        quantity: progress.photoCount,
        rarity: 'common',
      },
    ]

    // Add food items to inventory
    const foodItems = this.systems.food.getInventory()
    foodItems.forEach((food) => {
      inventoryItems.push({
        id: food.id,
        name: food.name,
        icon: food.icon,
        description: food.description,
        quantity: food.quantity,
        rarity: food.rarity,
      })
    })

    // Add rarity-based collectibles
    if (progress.rarityTiers.legendary > 0) {
      inventoryItems.push({
        id: 'legendary_badge',
        name: 'Legendary',
        icon: '👑',
        description: 'Photographed a legendary creature',
        quantity: progress.rarityTiers.legendary,
        rarity: 'legendary',
      })
    }

    if (progress.rarityTiers.epic > 0) {
      inventoryItems.push({
        id: 'epic_badge',
        name: 'Epic',
        icon: '💎',
        description: 'Photographed an epic creature',
        quantity: progress.rarityTiers.epic,
        rarity: 'epic',
      })
    }

    if (progress.rarityTiers.rare > 0) {
      inventoryItems.push({
        id: 'rare_badge',
        name: 'Rare',
        icon: '💠',
        description: 'Photographed a rare creature',
        quantity: progress.rarityTiers.rare,
        rarity: 'rare',
      })
    }

    this.systems.ui.setInventory(inventoryItems)
  }

  /**
   * Setup recording indicator
   */
  private setupRecordingIndicator(): void {
    this.recordingIndicator = document.getElementById('recording-indicator')
  }

  /**
   * Update recording indicator
   */
  private updateRecordingIndicator(): void {
    if (!this.recordingIndicator) return

    if (this.systems.video.isCurrentlyRecording()) {
      this.recordingIndicator.classList.remove('hidden')
    } else {
      this.recordingIndicator.classList.add('hidden')
    }
  }

  /**
   * Update lab sign with experiment creature name
   */
  private updateLabSign(): void {
    const experimentCreature = this.systems.creatures.getExperimentCreature()
    if (experimentCreature) {
      const creatureName = this.systems.photo.generateCreatureName(experimentCreature)
      this.systems.scene.parkStructures.updateLabSign(creatureName)
    }
  }

  /**
   * Initialize state debug panel
   */
  private initializeStateDebugPanel(): void {
    const panel = document.createElement('div')
    panel.id = 'state-debug-panel'
    panel.style.cssText = `
      position: fixed;
      top: 10px;
      left: 10px;
      background: rgba(0, 0, 0, 0.85);
      color: #4ade80;
      padding: 12px;
      border-radius: 8px;
      font-family: monospace;
      font-size: 11px;
      z-index: 10000;
      min-width: 220px;
      border: 1px solid rgba(74, 222, 128, 0.3);
    `
    document.body.appendChild(panel)

    // Update panel every 100ms
    setInterval(() => {
      const flowManager = this.systems.state.getFlowStateManager()
      const status = flowManager.getStatus()
      const config = flowManager.getCurrentConfig()

      panel.innerHTML = `
        <div style="margin-bottom: 8px; color: #60a5fa; font-weight: bold;">🎮 State Machine</div>
        <div><strong>State:</strong> ${status.current}</div>
        <div><strong>Previous:</strong> ${status.previous || 'none'}</div>
        <div><strong>Time:</strong> ${(status.timeInState / 1000).toFixed(1)}s</div>
        <div style="margin-top: 8px; color: #fbbf24;">Config:</div>
        <div style="margin-left: 10px; font-size: 10px;">
          <div>Loop: ${config.pauseGameLoop ? '⏸ Paused' : '▶ Running'}</div>
          <div>Audio: ${config.pauseAudio ? '🔇 Muted' : '🔊 Playing'}</div>
          <div>Camera: ${config.allowCameraMovement ? '✓' : '✗'}</div>
          <div>Photos: ${config.allowPhotoCapture ? '✓' : '✗'}</div>
        </div>
      `
    }, 100)
  }

  /**
   * Start the game
   */
  public async start(): Promise<void> {
    await this.initPromise
    this.gameLoop.start()
    this.preloadLaterParts()
  }

  /**
   * Fetch the parts left out of the first download (the bigger panels and online play) once the
   * game is running, so they open at once when first used. Each also loads on its own if opened
   * before this runs.
   */
  private preloadLaterParts(): void {
    const preload = () => {
      this.systems.ui.preloadPanels()
      this.systems.multiplayer.preload()
    }
    const delay = GAME_CONFIG.LATE_LOAD_DELAY_MS
    if ('requestIdleCallback' in window) {
      setTimeout(() => window.requestIdleCallback(preload, { timeout: delay }), delay)
    } else {
      setTimeout(preload, delay)
    }
  }

  /**
   * Stop the game
   */
  public stop(): void {
    this.gameLoop.stop()
    this.systems.state.setFlowState('menu', true)
    this.systems.audio.stopAllAmbientSounds()
  }

  /**
   * Get state manager (for console debugging)
   */
  public getStateManager(): IntegratedStateManager {
    if (!this.systems) {
      throw new Error('Game not initialized yet. Call game.start() first.')
    }
    return this.systems.state
  }

  /**
   * Get debug info
   */
  public getDebugInfo() {
    return {
      state: this.systems.state.getDebugInfo(),
      creatures: {
        count: this.systems.creatures.getCreatures().length,
        hasExperiment: this.systems.creatures.getExperimentCreature() !== null,
      },
      multiplayer: {
        connected: this.systems.multiplayer.isConnected(),
      },
      camera: {
        mode: this.systems.camera.getMode(),
        position: this.systems.camera.camera.position,
      },
    }
  }
}
