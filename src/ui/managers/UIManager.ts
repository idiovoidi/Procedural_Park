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
import type {
  ContractBoardCallbacks,
  ContractBoardPanel,
  ContractBoardView,
} from '../components/contract-board'
import type { CreatureCollection } from '../components/creature-collection'
import { CurrencyDisplay } from '../components/currency-display'
import { FoodInventory } from '../components/food-inventory'
import type { FoodStore } from '../components/food-store'
import type { Gallery, Photo } from '../components/gallery'
import type { MapPanel, MapPanelCallbacks, MapPanelView } from '../components/map-panel'
import type { MarketPanel, MarketPanelCallbacks, MarketView } from '../components/market-panel'
import { MiniMap } from '../components/mini-map'
import { ParkPrompt, type PromptView } from '../components/park-prompt'
import type { InventoryItem, PlayerStats } from '../components/player-stats'
import type { RanchBook, RanchBookCallbacks, RanchBookView } from '../components/ranch-book'
import type { SaveLoadMenu } from '../components/save-load-menu'
import { Settings } from '../components/settings'
import type { Shortcuts } from '../components/shortcuts'
import type { StaffPanel, StaffPanelCallbacks, StaffPanelView } from '../components/staff-panel'
import { Toast } from '../components/toast'
import { ToolBelt } from '../components/tool-belt'
import { TouchControls } from '../components/touch-controls'
import type { TradePanel, TradePanelCallbacks, TradePanelView } from '../components/trade-panel'
import type { WorldMap, WorldMapSource } from '../components/world-map'
import { icon, isIcon } from '../kit'
import { LazyBalancePanel, LazyDialog, LazyPanel, LazyTabbedPanel } from '../lazy-panel'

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
export type LazyContractBoard = LazyPanel<
  ContractBoardView,
  ContractBoardCallbacks,
  ContractBoardPanel
>
export type LazyMapPanel = LazyPanel<MapPanelView, MapPanelCallbacks, MapPanel>
export type LazyStaffPanel = LazyPanel<StaffPanelView, StaffPanelCallbacks, StaffPanel>
export type LazyBreedingPanel = LazyBalancePanel<
  BreedingView,
  BreedingPanelCallbacks,
  BreedingPanel
>

export class UIManager {
  /** Photos taken this session, newest first. */
  private readonly photos: Photo[] = []
  private gallery: LazyDialog<Gallery>
  private settings: Settings
  private toast: Toast
  private shortcuts: LazyDialog<Shortcuts>
  private miniMap: MiniMap
  /** The park map (Tab), built on first open: see ensureWorldMap. */
  private worldMap: WorldMap | null = null
  private worldMapLoading: Promise<WorldMap | null> | null = null
  /** True while the map's code loads after a press asked for it. */
  private worldMapWanted = false
  private worldMapSource: WorldMapSource | null = null
  private worldMapToggleCallback: ((open: boolean) => void) | null = null
  private saveLoadMenu: LazyDialog<SaveLoadMenu>
  private playerStats: LazyDialog<PlayerStats>
  private creatureCollection: LazyDialog<CreatureCollection>
  private foodInventory: FoodInventory
  private currencyDisplay: CurrencyDisplay
  private foodStore: LazyDialog<FoodStore>
  private marketPanel: LazyMarketPanel
  private buildHud: BuildHud
  private breedingPanel: LazyBreedingPanel
  private ranchBook: LazyRanchBook
  private toolBelt: ToolBelt
  private contractBoard: LazyContractBoard
  private mapPanel: LazyMapPanel
  private tradePanel: LazyTradePanel
  private arenaPanel: LazyArenaPanel
  private staffPanel: LazyStaffPanel
  private touchControls: TouchControls
  private prompt = new ParkPrompt()
  private creatureInfoShown = true
  private audioCallbacks: UICallbacks = {}
  /** The shader debug panel, built on first open (its code loads then, see ensureShaderDebugUI). */
  private shaderDebugUI: ShaderDebugUI | null = null
  private shaderDebugLoading: Promise<ShaderDebugUI | null> | null = null
  /** What the panel shows; kept while it isn't built so it opens up to date. */
  private shaderDebugConfig: ShaderConfig | null = null
  private shaderAutoPerformance: boolean | null = null

  constructor() {
    this.settings = new Settings()
    this.toast = new Toast()
    this.miniMap = new MiniMap()
    this.foodInventory = new FoodInventory()
    this.currencyDisplay = new CurrencyDisplay()
    // The bigger dialogs load on first open (or once the game is idle): see preloadPanels.
    const failed = (what: string) => (error: unknown) => {
      console.error(`Could not load the ${what}:`, error)
      this.toast.show(`⚠️ Could not load the ${what}. Reloading the page should fix it.`)
    }
    this.shortcuts = new LazyDialog(
      () => import('../components/shortcuts').then((m) => new m.Shortcuts()),
      failed('help')
    )
    this.saveLoadMenu = new LazyDialog(
      () => import('../components/save-load-menu').then((m) => new m.SaveLoadMenu()),
      failed('saves')
    )
    this.gallery = new LazyDialog(
      () => import('../components/gallery').then((m) => new m.Gallery(this.photos)),
      failed('photos')
    )
    this.creatureCollection = new LazyDialog(
      () => import('../components/creature-collection').then((m) => new m.CreatureCollection()),
      failed('saved cards')
    )
    this.playerStats = new LazyDialog(
      () => import('../components/player-stats').then((m) => new m.PlayerStats()),
      failed('profile')
    )
    this.foodStore = new LazyDialog(
      () => import('../components/food-store').then((m) => new m.FoodStore()),
      failed('food shop')
    )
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
    this.contractBoard = new LazyPanel(
      () => import('../components/contract-board').then((m) => new m.ContractBoardPanel()),
      failed('contracts')
    )
    this.mapPanel = new LazyPanel(
      () => import('../components/map-panel').then((m) => new m.MapPanel()),
      failed('travel menu')
    )
    this.tradePanel = new LazyPanel(
      () => import('../components/trade-panel').then((m) => new m.TradePanel()),
      failed('trade panel')
    )
    this.arenaPanel = new LazyPanel(
      () => import('../components/arena-panel').then((m) => new m.ArenaPanel()),
      failed('arena')
    )
    this.staffPanel = new LazyPanel(
      () => import('../components/staff-panel').then((m) => new m.StaffPanel()),
      failed('employees')
    )
    this.touchControls = new TouchControls()

    for (const node of document.querySelectorAll<HTMLElement>('#hud [data-icon]')) {
      const name = node.dataset.icon ?? ''
      if (isIcon(name)) node.append(icon(name))
      if (node.title) node.setAttribute('aria-label', node.title)
    }
    this.setupEventListeners()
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

  /** For a dialog built outside this class. */
  public getAudioCallbacks(): UICallbacks {
    return this.audioCallbacks
  }

  private setupEventListeners() {
    const onClick = (id: string, action: () => void) =>
      document.getElementById(id)?.addEventListener('click', () => {
        this.audioCallbacks.onClick?.()
        action()
      })
    onClick('toggleMap', () => this.toggleWorldMap())
    onClick('mini-map', () => this.toggleWorldMap())
    onClick('toggleGallery', () => this.toggleGallery())
    onClick('toggleShortcuts', () => this.toggleShortcuts())
    onClick('toggleMultiplayer', () => this.toggleMultiplayer())
    onClick('toggleSaveLoad', () => this.toggleSaveLoadMenu())
    onClick('togglePlayerStats', () => this.onTogglePlayerStats?.())

    // Wire up settings callbacks
    this.settings.onRideSpeedChange = (speed) => this.onRideSpeedChange?.(speed)
    this.settings.onRestartRide = () => this.onRestartRide?.()
    this.gallery.tell('callbacks', (gallery) => {
      gallery.onClear = () => this.onClearGallery?.()
      gallery.onSavedCards = () => this.creatureCollection.open()
    })
    this.settings.onTimeOfDay = () => this.onTimeOfDay?.()
    this.settings.onShaderConfigChange = (config) => this.onShaderConfigChange?.(config)
    this.settings.onShaderToggle = (enabled) => this.onShaderToggle?.(enabled)
    this.settings.onShaderPresetLoad = (preset) => this.onShaderPresetLoad?.(preset)
    this.settings.onAutoPerformanceToggle = (enabled) => this.onAutoPerformanceToggle?.(enabled)
    this.settings.onShowCreatureInfoChange = (enabled) => {
      this.creatureInfoShown = enabled
    }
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
  public onTogglePlayerStats?: () => void
  public onToggleRanchBook?: () => void
  public onToggleSaveLoad?: () => void

  // Gallery methods
  public toggleGallery() {
    this.gallery.toggle()
  }

  public addPhotoToGallery(dataUrl: string, score: number, creatureName?: string) {
    this.photos.unshift({ dataUrl, score, name: creatureName || 'Unknown creature' })
    this.gallery.tell('photos', (gallery) => gallery.refresh())
  }

  public clearGallery() {
    this.photos.length = 0
    this.gallery.tell('photos', (gallery) => gallery.refresh())
  }

  // Settings methods
  public toggleSettings() {
    this.settings.toggle()
  }

  /** Say the time of day (N), exactly as the clock on the park sign does. */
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
    this.playerStats.tell('stats', (d) => d.updateStats(progress))
  }

  public setInventory(items: InventoryItem[]) {
    this.playerStats.tell('inventory', (d) => d.setInventory(items))
  }

  // Creature Collection methods
  public toggleCollection() {
    // The collection key now opens the Ranch Book (roster and codex).
    if (this.onToggleRanchBook) this.onToggleRanchBook()
    else this.creatureCollection.toggle()
  }

  /** Resolves to whether it was new to the collection. */
  public async addCreatureToCollection(
    metadata: import('@systems/photo').CreatureCardMetadata,
    thumbnail: string
  ): Promise<boolean> {
    const cards = await this.creatureCollection.ensure()
    return cards?.addCreature(metadata, thumbnail) ?? false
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
    this.saveLoadMenu.toggle()
  }

  public getSaveLoadMenu(): LazyDialog<SaveLoadMenu> {
    return this.saveLoadMenu
  }

  /** Hears every toast, so news on screen can have a sound. */
  public onToast?: (text: string) => void

  // Toast methods
  public showToast(text: string, duration?: number) {
    this.toast.show(text, duration)
    this.onToast?.(text)
  }

  public showScoreToast(score: number) {
    this.toast.showScore(score)
  }

  /** The line above the tool belt, or null for none. */
  public showPrompt(view: PromptView | null) {
    this.prompt.show(view)
  }

  public setOnPromptUse(use: () => unknown): void {
    this.prompt.onUse = use
  }

  /** Whether the player wants the creature ahead of them named (Settings). */
  public isCreatureInfoShown(): boolean {
    return this.creatureInfoShown
  }

  /** The time on the park sign. */
  public setClock(time: string, night: boolean) {
    this.currencyDisplay.setClock(time, night)
  }

  public showLoading(text?: string) {
    this.toast.showLoading(text)
  }

  public hideLoading() {
    this.toast.hideLoading()
  }

  public getPhotoCount(): number {
    return this.photos.length
  }

  public getTotalScore(): number {
    return this.photos.reduce((sum, p) => sum + p.score, 0)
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
    for (const panel of [
      this.marketPanel,
      this.breedingPanel,
      this.ranchBook,
      this.tradePanel,
      this.arenaPanel,
      this.contractBoard,
      this.mapPanel,
      this.staffPanel,
      this.foodStore,
      this.saveLoadMenu,
      this.playerStats,
      this.gallery,
      this.creatureCollection,
      this.shortcuts,
    ]) {
      void panel.ensure()
    }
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
  public getFoodStore(): LazyDialog<FoodStore> {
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

  public getStaffPanel(): LazyStaffPanel {
    return this.staffPanel
  }

  public getArenaPanel(): LazyArenaPanel {
    return this.arenaPanel
  }

  public getTradePanel(): LazyTradePanel {
    return this.tradePanel
  }

  public getMapPanel(): LazyMapPanel {
    return this.mapPanel
  }

  public getContractBoard(): LazyContractBoard {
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
