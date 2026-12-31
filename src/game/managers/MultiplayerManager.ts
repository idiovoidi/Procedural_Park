import { log } from '@core/utils'
/**
 * MultiplayerManager
 * Manages multiplayer connections and state synchronization.
 *
 * The online play code (connection dialog, state sync, the friend's avatar) is not part of the
 * first download: it loads when the player first opens online play, or once the game is idle
 * (see preload). Until then nobody can be connected, so sends do nothing.
 */

import { GAME_CONFIG } from '@core/constants'
import { DEFAULT_CONFIG, type GameEvent, type GameState } from '@multiplayer/types'
import type { WebRTCMultiplayer } from '@multiplayer/WebRTCMultiplayer'
import type { AudioManager } from '@systems/audio'
import type { CameraController } from '@systems/camera'
import type { createStateSyncHelpers, IntegratedStateManager } from '@systems/state'
import type { UIManager } from '@ui/managers'
import type * as THREE from 'three'

export class MultiplayerManager {
  private multiplayer: WebRTCMultiplayer | null = null
  /** True while the online play code loads after a press asked for its dialog. */
  private uiWanted = false
  private loading: Promise<WebRTCMultiplayer | null> | null = null
  private scene: THREE.Scene
  private socialReceiver: ((text: string) => void) | null = null
  private stateManager: IntegratedStateManager
  private syncHelpers: ReturnType<typeof createStateSyncHelpers>
  private uiManager: UIManager
  private audioManager: AudioManager
  private camera: CameraController
  /** Where the player's own train is on its loop, 0 to 1; below 0 when it isn't running. */
  public getTrain: () => number = () => -1
  /** Told where the friend's train is, and their clock's time in milliseconds. */
  public onPeerTrain: (at: number, timestamp: number) => void = () => {}
  /** Told when the friend connects or leaves (the social layer resets on disconnect). */
  public onConnectionChanged: (connected: boolean) => void = () => {}

  constructor(
    scene: THREE.Scene,
    stateManager: IntegratedStateManager,
    syncHelpers: ReturnType<typeof createStateSyncHelpers>,
    uiManager: UIManager,
    audioManager: AudioManager,
    camera: CameraController
  ) {
    this.stateManager = stateManager
    this.syncHelpers = syncHelpers
    this.uiManager = uiManager
    this.audioManager = audioManager
    this.camera = camera
    this.scene = scene
  }

  /** Fetch and build the online play system once; resolves to null if it could not load. */
  private ensure(): Promise<WebRTCMultiplayer | null> {
    this.loading ??= import('@multiplayer/WebRTCMultiplayer').then(
      ({ WebRTCMultiplayer }) => {
        const multiplayer = new WebRTCMultiplayer(this.scene, DEFAULT_CONFIG)
        this.setupCallbacks(multiplayer)
        if (this.socialReceiver) multiplayer.onSocial = this.socialReceiver
        this.multiplayer = multiplayer
        return multiplayer
      },
      (error: unknown) => {
        this.loading = null
        console.error('Could not load online play:', error)
        this.uiManager.showToast('⚠️ Could not load online play. Reloading the page should fix it.')
        return null
      }
    )
    return this.loading
  }

  /** Load online play ahead of time (the game is running and idle), so it opens at once. */
  public preload(): void {
    void this.ensure()
  }

  /** Open or close the online play dialog, loading it first if needed. */
  public toggleUI(): void {
    if (this.multiplayer) {
      this.multiplayer.toggleUI()
      return
    }
    // A second press while the code is still loading cancels the first
    this.uiWanted = !this.uiWanted
    void this.ensure().then((multiplayer) => {
      if (this.uiWanted) multiplayer?.showUI()
      this.uiWanted = false
    })
  }

  /**
   * Setup multiplayer callbacks
   */
  private setupCallbacks(multiplayer: WebRTCMultiplayer): void {
    multiplayer.onConnected = () => {
      log.debug('Connected to peer!')
      this.uiManager.showToast('🌐 Connected to friend!')
      this.onConnectionChanged(true)
      this.audioManager.playSoundEffect('ui_click', GAME_CONFIG.AUDIO_UI_CLICK)

      // Update multiplayer state
      this.stateManager.updateMultiplayerState({
        isConnected: true,
        connectionStatus: 'connected',
      })
    }

    multiplayer.onDisconnected = () => {
      log.debug('Disconnected from peer')
      this.uiManager.showToast('🌐 Disconnected from friend')
      this.onConnectionChanged(false)
      this.audioManager.playSoundEffect('ui_click', GAME_CONFIG.AUDIO_UI_CLICK)

      // Update multiplayer state
      this.stateManager.updateMultiplayerState({
        isConnected: false,
        connectionStatus: 'disconnected',
        peerId: null,
        peerPosition: null,
        peerRotation: null,
      })
    }

    multiplayer.onPeerStateUpdate = (state: GameState) => {
      // Update peer position in state
      this.stateManager.updateMultiplayerState({
        peerPosition: state.position,
        peerRotation: { yaw: state.rotation.y, pitch: state.rotation.x },
        lastSyncTime: state.timestamp,
      })
      this.onPeerTrain(state.rideProgress, state.timestamp)
    }

    multiplayer.onGameEvent = (event: GameEvent) => {
      if (event.type === 'photo') {
        this.uiManager.showToast('📸 Friend took a photo!')
        this.audioManager.playSoundEffect('camera_shutter', GAME_CONFIG.AUDIO_PHOTO_SCORE)
      }
    }

    multiplayer.onError = (error: Error) => {
      console.error('Multiplayer error:', error)
      this.uiManager.showToast(`❌ Multiplayer error: ${error.message}`)

      // Update multiplayer state
      this.stateManager.updateMultiplayerState({
        connectionStatus: 'error',
      })
    }
  }

  /**
   * Update multiplayer system
   */
  public update(dt: number): void {
    if (this.multiplayer?.isConnected()) {
      this.multiplayer.update(dt)
      this.syncStateToMultiplayer()
    }
  }

  /**
   * Sync state to multiplayer
   */
  private syncStateToMultiplayer(): void {
    if (!this.syncHelpers) return

    // Create lightweight sync packet
    const packet = this.syncHelpers.multiplayer.createSyncPacket()

    // Convert to old format for compatibility
    const cameraPos = packet.camera.position
    const cameraRot = packet.camera.rotation
    const cameraMode = this.camera.getMode()

    const state: GameState = {
      position: cameraPos,
      rotation: { x: cameraRot.pitch, y: cameraRot.yaw, z: 0 },
      cameraMode: cameraMode === 'freeroam' ? 'free' : 'ride',
      rideProgress: this.getTrain(),
      timestamp: packet.timestamp,
    }

    this.multiplayer?.sendGameState(state)
  }

  /** Send a social-channel text frame to the friend. */
  public sendSocial(text: string): boolean {
    return this.multiplayer?.sendSocial(text) ?? false
  }

  /** Receive the friend's social-channel text frames. */
  public setSocialReceiver(receiver: (text: string) => void): void {
    this.socialReceiver = receiver
    if (this.multiplayer) this.multiplayer.onSocial = receiver
  }

  /**
   * Send photo event to peer
   */
  public sendPhotoEvent(): void {
    if (this.multiplayer?.isConnected()) {
      this.multiplayer.sendEvent({
        type: 'photo',
        timestamp: performance.now(),
      })
    }
  }

  /**
   * Check if connected
   */
  public isConnected(): boolean {
    return this.multiplayer?.isConnected() ?? false
  }

  /** The online play system, or null until it has loaded. */
  public getMultiplayer(): WebRTCMultiplayer | null {
    return this.multiplayer
  }
}
