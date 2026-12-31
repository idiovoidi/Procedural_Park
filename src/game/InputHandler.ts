/**
 * InputHandler
 * Centralizes all input handling and bindings
 */

import type { CameraController } from '@systems/camera'
import type { InputManager } from '@systems/input'
import type { IntegratedStateManager } from '@systems/state'
import type { UIManager } from '@ui/managers'

export interface InputHandlerCallbacks {
  onTakePhoto: () => void
  onExportCreatureCard: () => void
  onToggleCamera: () => void
  onJump: () => void
  onRestartRide: () => void
  onTogglePause: () => void
  onToggleRecording: () => void
  onToggleShader: () => void
  onAdjustShaderThreshold: (direction: 1 | -1) => void
  onAdjustShaderIntensity: (direction: 1 | -1) => void
  onRideSpeed: (direction: 1 | -1) => void
  onTimeOfDay: () => void
  onToggleSound: () => void
  onToggleGallery: () => void
  onToggleMap: () => void
  onToggleCollection: () => void
  onToggleMultiplayer: () => void
  onToggleSettings: () => void
  onToggleShortcuts: () => void
  onTogglePlayerStats: () => void
  onToggleFoodInventory: () => void
  onFeedCreature: () => void
  onRandomizeCreature: () => void
  onToggleFoodStore: () => void
  onToggleMarket: () => void
  onToggleBuild: () => void
  onToggleBreeding: () => void
  onCrateCreature: () => void
  onPlaceLure: () => void
  onCollect: () => void
}

export class InputHandler {
  private inputManager: InputManager
  private callbacks: InputHandlerCallbacks

  constructor(
    inputManager: InputManager,
    _camera: CameraController,
    _stateManager: IntegratedStateManager,
    _uiManager: UIManager,
    callbacks: InputHandlerCallbacks
  ) {
    this.inputManager = inputManager
    this.callbacks = callbacks

    this.setupInputBindings()
  }

  /**
   * Setup all input bindings
   */
  private setupInputBindings(): void {
    // Camera actions
    this.inputManager.on('camera.toggleMode', () => this.callbacks.onToggleCamera())
    this.inputManager.on('camera.jump', () => this.callbacks.onJump())

    // Game actions
    this.inputManager.on('game.takePhoto', () => this.callbacks.onTakePhoto())
    this.inputManager.on('game.exportCreatureCard', () => this.callbacks.onExportCreatureCard())
    this.inputManager.on('game.restartRide', () => this.callbacks.onRestartRide())
    this.inputManager.on('game.pause', () => this.callbacks.onTogglePause())
    this.inputManager.on('game.randomizeCreature', () => this.callbacks.onRandomizeCreature())
    this.inputManager.on('game.speedUp', () => this.callbacks.onRideSpeed(1))
    this.inputManager.on('game.speedDown', () => this.callbacks.onRideSpeed(-1))

    // Video actions
    this.inputManager.on('video.toggleRecording', () => this.callbacks.onToggleRecording())

    // Shader actions
    this.inputManager.on('shader.toggle', () => this.callbacks.onToggleShader())
    this.inputManager.on('shader.adjustThresholdUp', () =>
      this.callbacks.onAdjustShaderThreshold(1)
    )
    this.inputManager.on('shader.adjustThresholdDown', () =>
      this.callbacks.onAdjustShaderThreshold(-1)
    )
    this.inputManager.on('shader.adjustIntensityUp', () =>
      this.callbacks.onAdjustShaderIntensity(1)
    )
    this.inputManager.on('shader.adjustIntensityDown', () =>
      this.callbacks.onAdjustShaderIntensity(-1)
    )

    // UI toggles
    this.inputManager.on('ui.toggleGallery', () => this.callbacks.onToggleGallery())
    this.inputManager.on('ui.toggleMap', () => this.callbacks.onToggleMap())
    this.inputManager.on('ui.toggleCollection', () => this.callbacks.onToggleCollection())
    this.inputManager.on('ui.toggleMultiplayer', () => this.callbacks.onToggleMultiplayer())
    this.inputManager.on('ui.toggleSettings', () => this.callbacks.onToggleSettings())
    this.inputManager.on('ui.toggleShortcuts', () => this.callbacks.onToggleShortcuts())
    this.inputManager.on('ui.togglePlayerStats', () => this.callbacks.onTogglePlayerStats())
    this.inputManager.on('ui.timeOfDay', () => this.callbacks.onTimeOfDay())
    this.inputManager.on('ui.toggleSound', () => this.callbacks.onToggleSound())

    // Food actions
    this.inputManager.on('food.toggleInventory', () => this.callbacks.onToggleFoodInventory())
    this.inputManager.on('food.feedCreature', () => this.callbacks.onFeedCreature())
    this.inputManager.on('food.toggleStore', () => this.callbacks.onToggleFoodStore())

    // Market actions
    this.inputManager.on('market.toggle', () => this.callbacks.onToggleMarket())

    // Build actions
    this.inputManager.on('build.toggle', () => this.callbacks.onToggleBuild())
    this.inputManager.on('breeding.toggle', () => this.callbacks.onToggleBreeding())

    // Capture actions
    this.inputManager.on('capture.crate', () => this.callbacks.onCrateCreature())
    this.inputManager.on('capture.lure', () => this.callbacks.onPlaceLure())
    this.inputManager.on('production.collect', () => this.callbacks.onCollect())
  }

  /**
   * Update input manager (call at end of frame)
   */
  public update(): void {
    this.inputManager.update()
  }
}
