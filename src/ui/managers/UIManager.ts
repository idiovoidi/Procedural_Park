import type { SettingsCallbacks, UICallbacks } from '@core/types'
import { log } from '@core/utils'
import type { ShaderConfig, ShaderDebugCallbacks } from '@rendering/shaders'
import type { ShaderDebugUI } from '@rendering/shaders/ShaderDebugUI'
import type { FoodItem } from '@systems/food'
import { type ParkTierDef, parkTierHint } from '@systems/progression'
import type * as THREE from 'three'
import type { ArenaPanel, ArenaPanelCallbacks, ArenaPanelView } from '../components/arena-panel'
import type {
  BreedingPanel,
  BreedingPanelCallbacks,
  BreedingView,
} from '../components/breeding-panel'
import { BuildHud } from '../components/build-hud'
import { ContractBoardPanel } from '../components/contract-board'
import { CreatureCollection } from '../components/creature-collection'
import { CurrencyDisplay } from '../components/currency-display'
import { FoodInventory } from '../components/food-inventory'
import { FoodStore } from '../components/food-store'
import { Gallery } from '../components/gallery'
import { MapPanel } from '../components/map-panel'
import type { MarketPanel, MarketPanelCallbacks, MarketView } from '../components/market-panel'
import { MiniMap } from '../components/mini-map'
import { type InventoryItem, PlayerStats } from '../components/player-stats'
import type { RanchBook, RanchBookCallbacks, RanchBookView } from '../components/ranch-book'
import { SaveLoadMenu } from '../components/save-load-menu'
import { Settings } from '../components/settings'
import { Shortcuts } from '../components/shortcuts'
import { StaffPanel } from '../components/staff-panel'
import { Toast } from '../components/toast'
import { ToolBelt } from '../components/tool-belt'
import { TouchControls } from '../components/touch-controls'
import type { TradePanel, TradePanelCallbacks, TradePanelView } from '../components/trade-panel'
import type { WorldMap, WorldMapSource } from '../components/world-map'
import { LazyBalancePanel, LazyPanel, LazyTabbedPanel } from '../lazy-panel'

type RanchBookTab = Parameters<RanchBook['openTab']>[0]
export type LazyRanchBook = LazyTabbedPanel<
  RanchBookView,
  RanchBookCallbacks,
  RanchBookTab,
  RanchBook
>
export type LazyMarketPanel = LazyPanel<MarketView, MarketPanelCallbacks, MarketPanel>
export type LazyTradePanel = LazyPanel<TradePanelView, TradePanelCallbacks, TradePanel>
export type LazyArenaPanel = LazyPanel<ArenaPanelView, ArenaPanelCallbacks, ArenaPanel>
export type LazyBreedingPanel = LazyBalancePanel<
  BreedingView,
  BreedingPanelCallbacks,
  BreedingPanel
>

export class UIManager {
  private gallery: Gallery
  private settings: Settings
  private toast: Toast
  private shortcuts: Shortcuts
  private miniMap: MiniMap
  /** The park map (Tab), built on first open: see ensureWorldMap. */
  private worldMap: WorldMap | null = null
  private worldMapLoading: Promise<WorldMap | null> | null = null
  /** True while the map's code loads after a press asked for it. */
  private worldMapWanted = false
  private worldMapSource: WorldMapSource | null = null
  private worldMapToggleCallback: ((open: boolean) => void) | null = null
  private saveLoadMenu: SaveLoadMenu
  private playerStats: PlayerStats
  private creatureCollection: CreatureCollection
  private foodInventory: FoodInventory
  private currencyDisplay: CurrencyDisplay
  private foodStore: FoodStore
  private marketPanel: LazyMarketPanel
  private buildHud: BuildHud
  private breedingPanel: LazyBreedingPanel
  private ranchBook: LazyRanchBook
  private toolBelt: ToolBelt
  private contractBoard: ContractBoardPanel
  private mapPanel: MapPanel
  private tradePanel: LazyTradePanel
  private arenaPanel: LazyArenaPanel
  private staffPanel: StaffPanel
  private touchControls: TouchControls
  private toggleBreedingBtn: HTMLButtonElement
  private toggleMarketBtn: HTMLButtonElement
  private toggleBuildBtn: HTMLButtonElement
  private toggleMultiplayerBtn: HTMLButtonElement
  private toggleFoodInventoryBtn: HTMLButtonElement
  private restartRideBtn: HTMLButtonElement
  private toggleSaveLoadBtn: HTMLButtonElement
  private togglePlayerStatsBtn: HTMLButtonElement
  private toggleCollectionBtn: HTMLButtonElement
  private audioCallbacks: UICallbacks = {}
  /** The shader debug panel, built on first open (its code loads then, see ensureShaderDebugUI). */
  private shaderDebugUI: ShaderDebugUI | null = null
  private shaderDebugLoading: Promise<ShaderDebugUI | null> | null = null
  /** What the panel shows; kept while it isn't built so it opens up to date. */
  private shaderDebugConfig: ShaderConfig | null = null
  private shaderAutoPerformance: boolean | null = null
  private shaderStatusIndicator: HTMLDivElement | null = null

  constructor() {
    this.gallery = new Gallery()
    this.settings = new Settings()
    this.toast = new Toast()
    this.shortcuts = new Shortcuts()
    this.miniMap = new MiniMap()
    this.saveLoadMenu = new SaveLoadMenu()
    this.playerStats = new PlayerStats()
    this.creatureCollection = new CreatureCollection()
    this.foodInventory = new FoodInventory()
    this.currencyDisplay = new CurrencyDisplay()
    this.foodStore = new FoodStore()
    // The bigger dialogs load on first open (or once the game is idle): see preloadPanels.
    const failed = (what: string) => (error: unknown) => {
      console.error(`Could not load the ${what}:`, error)
      this.toast.show(`⚠️ Could not load the ${what}. Reloading the page should fix it.`)
    }
    this.marketPanel = new LazyPanel(
      () => import('../components/market-panel').then((m) => new m.MarketPanel()),
      failed('market')
    )
    this.buildHud = new BuildHud()
    this.breedingPanel = new LazyBalancePanel(
      () => import('../components/breeding-panel').then((m) => new m.BreedingPanel()),
      failed('breeding den')
    )
    this.ranchBook = new LazyTabbedPanel(
      () => import('../components/ranch-book').then((m) => new m.RanchBook()),
      failed('Ranch Book')
    )
    this.toolBelt = new ToolBelt()
    this.contractBoard = new ContractBoardPanel()
    this.mapPanel = new MapPanel()
    this.tradePanel = new LazyPanel(
      () => import('../components/trade-panel').then((m) => new m.TradePanel()),
      failed('trade panel')
    )
    this.arenaPanel = new LazyPanel(
      () => import('../components/arena-panel').then((m) => new m.ArenaPanel()),
      failed('arena')
    )
    this.staffPanel = new StaffPanel()
    this.touchControls = new TouchControls()

    this.toggleMultiplayerBtn = document.getElementById('toggleMultiplayer') as HTMLButtonElement
    this.toggleMarketBtn = document.getElementById('toggleMarket') as HTMLButtonElement
    this.toggleBuildBtn = document.getElementById('toggleBuild') as HTMLButtonElement
    this.toggleBreedingBtn = document.getElementById('toggleBreeding') as HTMLButtonElement
    this.toggleFoodInventoryBtn = document.getElementById(
      'toggleFoodInventory'
    ) as HTMLButtonElement
    this.restartRideBtn = document.getElementById('restartRide') as HTMLButtonElement
    this.toggleSaveLoadBtn = document.getElementById('toggleSaveLoad') as HTMLButtonElement
    this.togglePlayerStatsBtn = document.getElementById('togglePlayerStats') as HTMLButtonElement
    this.toggleCollectionBtn = document.getElementById('toggleCollection') as HTMLButtonElement

    if (!this.toggleSaveLoadBtn) {
      console.error('toggleSaveLoad button not found in DOM!')
    } else {
      log.debug('toggleSaveLoad button found:', this.toggleSaveLoadBtn)
    }

    this.setupEventListeners()
    this.createShaderStatusIndicator()
  }

  public setAudioCallbacks(callbacks: UICallbacks) {
    this.audioCallbacks = callbacks
    this.gallery.setAudioCallbacks(callbacks)
    this.settings.setAudioCallbacks(callbacks)
    this.shortcuts.setAudioCallbacks(callbacks)
    this.saveLoadMenu.setAudioCallbacks(callbacks)
    this.playerStats.setAudioCallbacks(callbacks)
    this.creatureCollection.setAudioCallbacks(callbacks)
    this.foodInventory.setAudioCallbacks(callbacks)
    this.foodStore.setAudioCallbacks(callbacks)
    this.marketPanel.setAudioCallbacks(callbacks)
    this.breedingPanel.setAudioCallbacks(callbacks)
    this.ranchBook.setAudioCallbacks(callbacks)
    this.contractBoard.setAudioCallbacks(callbacks)
    this.mapPanel.setAudioCallbacks(callbacks)
    this.tradePanel.setAudioCallbacks(callbacks)
    this.arenaPanel.setAudioCallbacks(callbacks)
    this.staffPanel.setAudioCallbacks(callbacks)
  }

  private setupEventListeners() {
    this.toggleBreedingBtn?.addEventListener('click', () => {
      this.audioCallbacks.onClick?.()
      this.onToggleBreeding?.()
    })

    this.toggleBuildBtn?.addEventListener('click', () => {
      this.audioCallbacks.onClick?.()
      this.onToggleBuild?.()
    })

    document.getElementById('toggleMap')?.addEventListener('click', () => this.toggleWorldMap())

    this.toggleMarketBtn?.addEventListener('click', () => {
      this.audioCallbacks.onClick?.()
      this.marketPanel.toggle()
    })

    this.toggleMultiplayerBtn?.addEventListener('click', () => {
      this.audioCallbacks.onClick?.()
      this.toggleMultiplayer()
    })

    // Setup save/load button
    if (this.toggleSaveLoadBtn) {
      log.debug('Adding click listener to save/load button')
      this.toggleSaveLoadBtn.addEventListener('click', () => {
        log.debug('Save/load button clicked!')
        this.audioCallbacks.onClick?.()
        this.toggleSaveLoadMenu()
      })
    } else {
      console.error('Cannot add listener: toggleSaveLoadBtn is null')
    }

    // Setup player stats button
    if (this.togglePlayerStatsBtn) {
      this.togglePlayerStatsBtn.addEventListener('click', () => {
        this.audioCallbacks.onClick?.()
        this.togglePlayerStats()
      })
    }

    // Setup collection button
    if (this.toggleCollectionBtn) {
      this.toggleCollectionBtn.addEventListener('click', () => {
        this.audioCallbacks.onClick?.()
        this.toggleCollection()
      })
    }

    // Setup food inventory button
    if (this.toggleFoodInventoryBtn) {
      this.toggleFoodInventoryBtn.addEventListener('click', () => {
        this.audioCallbacks.onClick?.()
        this.toggleFoodInventory()
      })
    }

    // Setup restart button
    this.restartRideBtn?.addEventListener('click', () => {
      this.onRestartRide?.()
    })

    // Wire up settings callbacks
    this.settings.onRideSpeedChange = (speed) => this.onRideSpeedChange?.(speed)
    this.settings.onClearGallery = () => this.onClearGallery?.()
    this.settings.onTimeOfDay = () => this.onTimeOfDay?.()
    this.settings.onShaderConfigChange = (config) => this.onShaderConfigChange?.(config)
    this.settings.onShaderToggle = (enabled) => this.onShaderToggle?.(enabled)
    this.settings.onShaderPresetLoad = (preset) => this.onShaderPresetLoad?.(preset)
    this.settings.onAutoPerformanceToggle = (enabled) => this.onAutoPerformanceToggle?.(enabled)
    this.settings.onShowCreatureInfoChange = (enabled) =>
      this.toast.setShowCreatureInfoEnabled(enabled)
    this.settings.onShaderSettingsClick = () => this.toggleShaderDebugUI()
    // F4 opens the shader debug panel, which loads on first use.
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'F4' || !this.shaderDebugConfig) return
      e.preventDefault()
      this.toggleShaderDebugUI()
    })
  }

  // Callback functions that can be set by the game (matches SettingsCallbacks)
  public onRideSpeedChange?: SettingsCallbacks['onRideSpeedChange']
  public onClearGallery?: SettingsCallbacks['onClearGallery']
  public onRestartRide?: () => void
  public onTimeOfDay?: SettingsCallbacks['onTimeOfDay']
  public onShaderConfigChange?: SettingsCallbacks['onShaderConfigChange']
  public onShaderToggle?: SettingsCallbacks['onShaderToggle']
  public onShaderPresetLoad?: SettingsCallbacks['onShaderPresetLoad']
  public onAutoPerformanceToggle?: SettingsCallbacks['onAutoPerformanceToggle']
  public onToggleMultiplayer?: () => void
  public onToggleBuild?: () => void
  public onToggleBreeding?: () => void
  public onToggleRanchBook?: () => void
  public onToggleSaveLoad?: () => void

  // Gallery methods
  public toggleGallery() {
    this.gallery.toggle()
  }

  public addPhotoToGallery(dataUrl: string, score: number, creatureName?: string) {
    this.gallery.addPhoto(dataUrl, score, creatureName)
    this.toast.addPhoto(score)
  }

  public clearGallery() {
    this.gallery.clear()
    this.toast.clearStats()
  }

  // Settings methods
  public toggleSettings() {
    this.settings.toggle()
  }

  /** Say the time of day (N), exactly as the 🕗 button does. */
  public showTimeOfDay(): void {
    this.settings.showTimeOfDay()
  }

  /** Speed the ride up or slow it down (+/-). Returns the new speed's label. */
  public stepRideSpeed(direction: 1 | -1): string {
    return this.settings.stepRideSpeed(direction)
  }

  // Shortcuts methods
  public toggleShortcuts() {
    this.shortcuts.toggle()
  }

  // Multiplayer methods
  public toggleMultiplayer() {
    this.onToggleMultiplayer?.()
  }

  // Player Stats methods
  public togglePlayerStats() {
    this.playerStats.toggle()
  }

  public updatePlayerStats(progress: import('@systems/state').PlayerProgress) {
    this.playerStats.updateStats(progress)
  }

  public setInventory(items: InventoryItem[]) {
    this.playerStats.setInventory(items)
  }

  public addInventoryItem(item: InventoryItem) {
    this.playerStats.addInventoryItem(item)
  }

  // Creature Collection methods
  public toggleCollection() {
    // The collection key now opens the Ranch Book (roster and codex).
    if (this.onToggleRanchBook) this.onToggleRanchBook()
    else this.creatureCollection.toggle()
  }

  public addCreatureToCollection(
    metadata: import('@systems/photo').CreatureCardMetadata,
    thumbnail: string
  ): boolean {
    return this.creatureCollection.addCreature(metadata, thumbnail)
  }

  public getCreatureCollection(): CreatureCollection {
    return this.creatureCollection
  }

  // Food Inventory methods
  public toggleFoodInventory() {
    this.foodInventory.toggle()
  }

  public updateFoodInventory(items: FoodItem[]) {
    this.foodInventory.updateInventory(items)
  }

  public setSelectedFood(foodId: string | null) {
    this.foodInventory.setSelectedFood(foodId)
  }

  public setOnFoodSelect(callback: (foodId: string | null) => void) {
    this.foodInventory.setOnFoodSelect(callback)
  }

  public getFoodInventory(): FoodInventory {
    return this.foodInventory
  }

  // Save/Load methods
  public toggleSaveLoadMenu() {
    log.debug('toggleSaveLoadMenu called')
    this.saveLoadMenu.toggle()
  }

  public getSaveLoadMenu(): SaveLoadMenu {
    return this.saveLoadMenu
  }

  // Toast methods
  public showToast(text: string, duration?: number) {
    this.toast.show(text, duration)
  }

  public showScoreToast(score: number) {
    this.toast.showScore(score)
  }

  public showCreatureInfo(name: string, distance: number, rarity: number) {
    this.toast.showCreatureInfo(name, distance, rarity)
  }

  public hideCreatureInfo() {
    this.toast.hideCreatureInfo()
  }

  public showLoading(text?: string) {
    this.toast.showLoading(text)
  }

  public hideLoading() {
    this.toast.hideLoading()
  }

  public getPhotoCount(): number {
    return this.toast.getPhotoCount()
  }

  public getTotalScore(): number {
    return this.toast.getTotalScore()
  }

  // Sprint indicator methods
  public showSprintIndicator() {
    this.toast.showSprintIndicator()
  }

  public hideSprintIndicator() {
    this.toast.hideSprintIndicator()
  }

  // World map methods
  public setWorldMapSource(source: WorldMapSource) {
    this.worldMapSource = source
    this.worldMap?.setSource(source)
  }

  public toggleWorldMap() {
    if (this.worldMap) {
      this.worldMap.toggle()
      return
    }
    // A second press while the map's code is still loading cancels the first
    this.worldMapWanted = !this.worldMapWanted
    void this.ensureWorldMap().then((map) => {
      if (this.worldMapWanted) map?.setOpen(true)
      this.worldMapWanted = false
    })
  }

  public isWorldMapOpen(): boolean {
    return this.worldMap?.isOpen() ?? false
  }

  /** Called with true when the map opens and false when it closes. */
  public onWorldMapToggle(callback: (open: boolean) => void) {
    this.worldMapToggleCallback = callback
    this.worldMap?.onToggle(callback)
  }

  /** Fetch and build the park map once; resolves to null if its code could not be loaded. */
  private ensureWorldMap(): Promise<WorldMap | null> {
    this.worldMapLoading ??= import('../components/world-map').then(
      ({ WorldMap }) => {
        const map = new WorldMap()
        if (this.worldMapSource) map.setSource(this.worldMapSource)
        if (this.worldMapToggleCallback) map.onToggle(this.worldMapToggleCallback)
        this.worldMap = map
        return map
      },
      (error: unknown) => {
        this.worldMapLoading = null
        console.error('Could not load the park map:', error)
        this.toast.show('⚠️ Could not load the park map. Reloading the page should fix it.')
        return null
      }
    )
    return this.worldMapLoading
  }

  /**
   * Load the panels that are not part of the first download, so they open at once later.
   * Called once the game is running; each panel also loads on its own when first opened.
   */
  public preloadPanels(): void {
    void this.ensureWorldMap()
    void this.marketPanel.ensure()
    void this.breedingPanel.ensure()
    void this.ranchBook.ensure()
    void this.tradePanel.ensure()
    void this.arenaPanel.ensure()
  }

  // Mini-map methods
  public updateMiniMap(
    playerPosition: { x: number; z: number },
    pathPoints: THREE.Vector3[],
    biomes?: Map<string, string>
  ) {
    this.miniMap.update(playerPosition, pathPoints, biomes)
  }

  /** Draws the mini-map's fixed background: biomes and the ride track. */
  public drawMiniMapBackground(
    pathPoints: ReadonlyArray<{ x: number; z: number }>,
    biomes?: Map<string, string>
  ) {
    this.miniMap.drawBackground(pathPoints, biomes)
  }

  /** Moves the player's dot on the mini-map. */
  public updateMiniMapPlayerPosition(x: number, z: number) {
    this.miniMap.setPlayerPosition({ x, z })
  }

  // Shader debug UI methods
  /** Sets up the shader debug panel. It is built, and its code loaded, the first time it opens. */
  public initializeShaderDebugUI(initialConfig: ShaderConfig): void {
    this.disposeShaderDebugUI()
    this.shaderDebugConfig = { ...initialConfig }
  }

  /** Builds the panel on first use; null if it was never set up or the code failed to load. */
  private ensureShaderDebugUI(): Promise<ShaderDebugUI | null> {
    if (this.shaderDebugUI) return Promise.resolve(this.shaderDebugUI)
    if (!this.shaderDebugConfig) return Promise.resolve(null)
    this.shaderDebugLoading ??= import('@rendering/shaders/ShaderDebugUI')
      .then(({ ShaderDebugUI }) => {
        const config = this.shaderDebugConfig
        if (!config) return null // disposed while loading
        const callbacks: ShaderDebugCallbacks = {
          onConfigChange: (next) => {
            if (this.shaderDebugConfig)
              this.shaderDebugConfig = { ...this.shaderDebugConfig, ...next }
            this.onShaderConfigChange?.(next)
          },
          onToggleShader: (enabled) => {
            this.onShaderToggle?.(enabled)
          },
          onPresetLoad: (preset) => {
            this.onShaderPresetLoad?.(preset)
          },
          onAutoPerformanceToggle: (enabled) => {
            this.shaderAutoPerformance = enabled
            this.onAutoPerformanceToggle?.(enabled)
          },
        }
        const ui = new ShaderDebugUI(callbacks, config)
        if (this.shaderAutoPerformance !== null) {
          ui.setAutoPerformanceEnabled(this.shaderAutoPerformance)
        }
        this.shaderDebugUI = ui
        return ui
      })
      .catch((error: unknown) => {
        log.error('Shader debug panel failed to load:', error)
        this.showToast('❌ Could not open the shader settings')
        return null
      })
      .finally(() => {
        this.shaderDebugLoading = null
      })
    return this.shaderDebugLoading
  }

  public updateShaderDebugUI(config: ShaderConfig): void {
    this.shaderDebugConfig = { ...config }
    this.shaderDebugUI?.updateConfig(config)
  }

  public setShaderAutoPerformanceEnabled(enabled: boolean): void {
    this.shaderAutoPerformance = enabled
    this.shaderDebugUI?.setAutoPerformanceEnabled(enabled)
  }

  public showShaderDebugUI(): void {
    void this.ensureShaderDebugUI().then((ui) => ui?.show())
  }

  public hideShaderDebugUI(): void {
    this.shaderDebugUI?.hide()
  }

  public toggleShaderDebugUI(): void {
    void this.ensureShaderDebugUI().then((ui) => ui?.toggle())
  }

  public disposeShaderDebugUI(): void {
    if (this.shaderDebugUI) {
      this.shaderDebugUI.dispose()
      this.shaderDebugUI = null
    }
    this.shaderDebugConfig = null
  }

  // Create shader status indicator
  private createShaderStatusIndicator(): void {
    const indicator = document.createElement('div')
    indicator.id = 'shader-status-indicator'
    indicator.style.cssText = `
      position: fixed;
      top: 120px;
      right: 20px;
      background: rgba(0, 0, 0, 0.8);
      color: white;
      padding: 8px 12px;
      border-radius: 16px;
      font-size: 12px;
      font-weight: bold;
      display: flex;
      align-items: center;
      gap: 6px;
      z-index: 999;
      transition: all 0.3s ease;
      border: 1px solid rgba(255, 255, 255, 0.2);
      backdrop-filter: blur(4px);
    `

    indicator.innerHTML = `
      <span class="status-icon">🎨</span>
      <span class="status-text">Shader: ON</span>
    `

    document.body.appendChild(indicator)
    this.shaderStatusIndicator = indicator
  }

  // Update shader status indicator
  public updateShaderStatus(status: {
    enabled: boolean
    hasErrors: boolean
    isTransitioning: boolean
    qualityLevel: string
  }): void {
    if (!this.shaderStatusIndicator) return

    const iconEl = this.shaderStatusIndicator.querySelector('.status-icon') as HTMLSpanElement
    const textEl = this.shaderStatusIndicator.querySelector('.status-text') as HTMLSpanElement

    if (status.hasErrors) {
      iconEl.textContent = '⚠️'
      textEl.textContent = 'Shader: ERROR'
      this.shaderStatusIndicator.style.background = 'rgba(220, 38, 38, 0.8)'
      this.shaderStatusIndicator.style.borderColor = 'rgba(220, 38, 38, 0.5)'
    } else if (status.isTransitioning) {
      iconEl.textContent = '🔄'
      textEl.textContent = status.enabled ? 'Shader: ENABLING...' : 'Shader: DISABLING...'
      this.shaderStatusIndicator.style.background = 'rgba(59, 130, 246, 0.8)'
      this.shaderStatusIndicator.style.borderColor = 'rgba(59, 130, 246, 0.5)'
    } else if (status.enabled) {
      iconEl.textContent = '🎨'
      textEl.textContent = `Shader: ON (${status.qualityLevel.toUpperCase()})`
      this.shaderStatusIndicator.style.background = 'rgba(34, 197, 94, 0.8)'
      this.shaderStatusIndicator.style.borderColor = 'rgba(34, 197, 94, 0.5)'
    } else {
      iconEl.textContent = '🚫'
      textEl.textContent = 'Shader: OFF'
      this.shaderStatusIndicator.style.background = 'rgba(107, 114, 128, 0.8)'
      this.shaderStatusIndicator.style.borderColor = 'rgba(107, 114, 128, 0.5)'
    }
  }

  // Show shader notification toast
  public showShaderNotification(
    message: string,
    type: 'info' | 'success' | 'warning' | 'error' = 'info'
  ): void {
    const colors = {
      info: '#3b82f6',
      success: '#22c55e',
      warning: '#f59e0b',
      error: '#dc2626',
    }

    const icons = {
      info: 'ℹ️',
      success: '✅',
      warning: '⚠️',
      error: '❌',
    }

    // Create notification element
    const notification = document.createElement('div')
    notification.style.cssText = `
      position: fixed;
      top: 160px;
      right: 20px;
      background: ${colors[type]};
      color: white;
      padding: 12px 16px;
      border-radius: 8px;
      font-size: 14px;
      font-weight: 500;
      display: flex;
      align-items: center;
      gap: 8px;
      z-index: 1001;
      max-width: 300px;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
      animation: slideInRight 0.3s ease-out;
    `

    notification.innerHTML = `
      <span>${icons[type]}</span>
      <span>${message}</span>
    `

    // Add animation styles
    if (!document.getElementById('shader-notification-styles')) {
      const style = document.createElement('style')
      style.id = 'shader-notification-styles'
      style.textContent = `
        @keyframes slideInRight {
          from {
            transform: translateX(100%);
            opacity: 0;
          }
          to {
            transform: translateX(0);
            opacity: 1;
          }
        }
        @keyframes slideOutRight {
          from {
            transform: translateX(0);
            opacity: 1;
          }
          to {
            transform: translateX(100%);
            opacity: 0;
          }
        }
      `
      document.head.appendChild(style)
    }

    document.body.appendChild(notification)

    // Auto-remove after 4 seconds
    setTimeout(() => {
      notification.style.animation = 'slideOutRight 0.3s ease-in'
      setTimeout(() => {
        if (notification.parentNode) {
          document.body.removeChild(notification)
        }
      }, 300)
    }, 4000)
  }

  // Hide shader status indicator
  public hideShaderStatusIndicator(): void {
    if (this.shaderStatusIndicator) {
      this.shaderStatusIndicator.style.display = 'none'
    }
  }

  // Show shader status indicator
  public showShaderStatusIndicator(): void {
    if (this.shaderStatusIndicator) {
      this.shaderStatusIndicator.style.display = 'flex'
    }
  }

  /**
   * Update currency display
   */
  public updateCurrency(amount: number): void {
    this.currencyDisplay.updateBalance(amount)
  }

  /** What clicking the park tier beside the coins does. */
  public onParkTierClick(callback: () => void): void {
    this.currencyDisplay.onTierClick(callback)
  }

  /** Show the park tier beside the coins, with what the next tier needs on hover. */
  public updateParkTier(tier: ParkTierDef, next: ParkTierDef | null): void {
    this.currencyDisplay.setTier(tier.name, parkTierHint(next))
  }

  /**
   * Get currency display component
   */
  public getCurrencyDisplay(): CurrencyDisplay {
    return this.currencyDisplay
  }

  /**
   * Get food store component
   */
  public getFoodStore(): FoodStore {
    return this.foodStore
  }

  /**
   * Toggle food store
   */
  public toggleFoodStore(): void {
    this.foodStore.toggle()
  }

  /**
   * Open food store
   */
  public openFoodStore(): void {
    this.foodStore.open()
  }

  /**
   * Close food store
   */
  public closeFoodStore(): void {
    this.foodStore.close()
  }

  /**
   * Get the market panel (selling resources and creatures)
   */
  public getMarketPanel(): LazyMarketPanel {
    return this.marketPanel
  }

  /**
   * Get the build-mode toolbar
   */
  public getBuildHud(): BuildHud {
    return this.buildHud
  }

  /**
   * Get the breeding den panel
   */
  public getBreedingPanel(): LazyBreedingPanel {
    return this.breedingPanel
  }

  /**
   * Get the Ranch Book (roster and codex)
   */
  public getRanchBook(): LazyRanchBook {
    return this.ranchBook
  }

  /**
   * Get the tool belt and pen inspector
   */
  public getTouchControls(): TouchControls {
    return this.touchControls
  }

  public getStaffPanel(): StaffPanel {
    return this.staffPanel
  }

  public getArenaPanel(): LazyArenaPanel {
    return this.arenaPanel
  }

  public getTradePanel(): LazyTradePanel {
    return this.tradePanel
  }

  public getMapPanel(): MapPanel {
    return this.mapPanel
  }

  public getContractBoard(): ContractBoardPanel {
    return this.contractBoard
  }

  public getToolBelt(): ToolBelt {
    return this.toolBelt
  }

  /**
   * Open the older gallery of exported creature cards
   */
  public openSavedCards(): void {
    this.creatureCollection.toggle()
  }
}
