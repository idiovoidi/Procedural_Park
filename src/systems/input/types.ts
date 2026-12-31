/**
 * Input System Types
 */

export type InputAction =
  // Camera actions
  | 'camera.toggleMode'
  | 'camera.moveForward'
  | 'camera.moveBackward'
  | 'camera.moveLeft'
  | 'camera.moveRight'
  | 'camera.sprint'
  | 'camera.jump'
  | 'camera.lookLeft'
  | 'camera.lookRight'
  | 'camera.lookUp'
  | 'camera.lookDown'
  // Game actions
  | 'game.takePhoto'
  | 'game.exportCreatureCard'
  | 'game.restartRide'
  | 'game.pause'
  | 'game.speedUp'
  | 'game.speedDown'
  | 'game.randomizeCreature'
  // UI actions
  | 'ui.toggleGallery'
  | 'ui.toggleCollection'
  | 'ui.toggleSettings'
  | 'ui.toggleShortcuts'
  | 'ui.toggleMultiplayer'
  | 'ui.togglePlayerStats'
  | 'ui.timeOfDay'
  | 'ui.toggleSound'
  | 'ui.toggleMap'
  // Shader actions
  | 'shader.toggle'
  | 'shader.adjustThresholdUp'
  | 'shader.adjustThresholdDown'
  | 'shader.adjustIntensityUp'
  | 'shader.adjustIntensityDown'
  // Video actions
  | 'video.toggleRecording'
  // Food actions
  | 'food.toggleInventory'
  | 'food.feedCreature'
  | 'food.toggleStore'
  // Market actions
  | 'market.toggle'
  // Build actions
  | 'build.toggle'
  | 'build.place'
  | 'build.remove'
  | 'build.previousTool'
  | 'build.nextTool'
  | 'build.undo'
  | 'build.toggleView'
  | 'breeding.toggle'
  // Capture actions
  | 'capture.crate'
  | 'capture.lure'
  // Production actions
  | 'production.collect'
  // The holographic globe
  | 'world.use'
  | 'globe.previous'
  | 'globe.next'
  | 'globe.confirm'
  | 'globe.close'

/** What a controller's buttons are for right now. */
export type PadLayout = 'walk' | 'build' | 'globe'

export type InputContext = 'game' | 'ui' | 'menu' | 'build'

export interface InputBinding {
  action: InputAction
  key?: string
  mouseButton?: number
  contexts: InputContext[]
  priority: number
}

export interface InputState {
  // Keyboard
  keysDown: Set<string>
  keysPressed: Set<string>
  keysReleased: Set<string>

  // Mouse
  mouseDown: Set<number>
  mousePressed: Set<number>
  mouseReleased: Set<number>
  mousePosition: { x: number; y: number }
  mouseDelta: { x: number; y: number }

  // Pointer lock
  isPointerLocked: boolean

  // Context
  currentContext: InputContext

  // UI blocking
  isUIBlocking: boolean
}

export type InputCallback = (action: InputAction, state: InputState) => void
