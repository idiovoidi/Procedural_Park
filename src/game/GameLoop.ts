/**
 * GameLoop
 * Manages the main game loop and update cycle
 */

import { GAME_CONFIG } from '@core/constants'
import type { GameSystems } from './SystemsCoordinator'

export class GameLoop {
  private systems: GameSystems
  private lastTime = 0
  private isRunning = false
  private animationFrameId: number | null = null
  private updaters: Array<(dt: number, now: number) => void> = []
  private alwaysUpdaters: Array<(dt: number, now: number) => void> = []

  constructor(systems: GameSystems) {
    this.systems = systems
  }

  /** Run `fn` every frame, even while paused (for input devices that must stay responsive). */
  public addAlwaysUpdater(fn: (dt: number, now: number) => void): void {
    this.alwaysUpdaters.push(fn)
  }

  /** Run `fn` every frame the game is not paused (for managers the loop does not know). */
  public addUpdater(fn: (dt: number, now: number) => void): void {
    this.updaters.push(fn)
  }

  /**
   * Start the game loop
   */
  public start(): void {
    if (this.isRunning) return

    this.isRunning = true
    this.lastTime = performance.now()
    this.loop()
  }

  /**
   * Stop the game loop
   */
  public stop(): void {
    this.isRunning = false
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId)
      this.animationFrameId = null
    }
  }

  /**
   * Main game loop
   */
  private loop = (): void => {
    if (!this.isRunning) return

    const now = performance.now()
    const realDt = (now - this.lastTime) / 1000
    const dt = Math.min(realDt, GAME_CONFIG.MAX_FRAME_DT_S)
    this.lastTime = now

    this.update(dt, now, realDt)

    this.animationFrameId = requestAnimationFrame(this.loop)
  }

  /**
   * Update all systems
   */
  /**
   * @param dt Frame time capped for stability (animation, physics)
   * @param realDt Real elapsed time, uncapped: the economy runs on this so it keeps pace
   *   with the wall clock on slow devices and after background-tab gaps
   */
  private update(dt: number, now: number, realDt: number): void {
    const {
      state,
      camera,
      creatures,
      scene,
      multiplayer,
      debug,
      input,
      food,
      simClock,
      build,
      capture,
      residents,
      employees,
    } = this.systems

    for (const fn of this.alwaysUpdaters) fn(dt, now / 1000)

    // Always update state machine
    state.update(dt)

    // Conditionally update game systems based on state
    if (!state.shouldPauseGameLoop()) {
      // The train goes first, so a rider's view sits in it where it is this frame
      this.systems.train?.update(dt)

      // Update camera only if movement is allowed
      if (state.isCameraMovementAllowed()) {
        camera.update(dt)
      }

      // Update creatures
      creatures.update(dt, now / 1000)

      // Update food system (cooldowns)
      food.update()

      // Advance the park economy in fixed steps, independent of frame rate
      simClock.advanceRealTime(realDt)

      // Show the build ghost where the crosshair points
      build.update()

      // Run bait: it draws nearby creatures in and builds their trust
      capture.update(dt)

      // Owned creatures wander inside their pens
      residents.update(dt, now / 1000)
      employees.update(dt)
      for (const fn of this.updaters) fn(dt, now / 1000)

      // Update mini map
      this.updateMiniMap()

      // Update park animations
      scene.update(now / 1000, dt)
    }

    // Update multiplayer (even when paused for connection state)
    multiplayer.update(dt)

    // Update sprint indicator
    this.updateSprintIndicator()

    // Update debug panel
    debug.update(dt, scene.renderer, camera.camera, {
      creatures: creatures.getCreatures().length,
      cameraMode: camera.getMode(),
      rideProgress: scene.train?.getProgress() ?? 0,
    })

    // Always render (for pause menu, etc.)
    scene.render(camera.camera, dt)

    // Update input manager at END of frame (clears pressed/released states)
    input.update()
  }

  /**
   * Update mini map
   */
  private updateMiniMap(): void {
    const { ui, camera } = this.systems
    const pos = camera.getPlayerPosition()
    ui.updateMiniMapPlayerPosition(pos.x, pos.z)
  }

  /**
   * Update sprint indicator
   */
  private updateSprintIndicator(): void {
    const { ui, camera } = this.systems
    if (camera.isSprint()) {
      ui.showSprintIndicator()
    } else {
      ui.hideSprintIndicator()
    }
  }
}
