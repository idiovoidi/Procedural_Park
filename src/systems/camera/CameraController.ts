import { GAME_CONFIG, HALF_PI } from '@core/constants'
import { getPooledVector3, memoizedCos, memoizedSin, releaseVector3 } from '@core/utils'
import type { InputManager } from '@systems/input'
import type { Train } from '@systems/track'
import * as THREE from 'three'
import type { CameraMode, SwimWish } from './types'

/** Field of view on foot and on the train. */
const WALK_FOV_DEG = GAME_CONFIG.ECONOMY.BUILD.VIEW.WALK_FOV_DEG

/** Where you land when you hop off: this far to the right of your seat, on the platform side. */
const HOP_OFF = 3

/** Look speed at full right-stick tilt, in radians per second. */
const STICK_LOOK_RATE = 2.4

/** See `Swimmer` in `@systems/sea`, which downloads later than this. */
interface Swims {
  move(at: THREE.Vector3, wish: SwimWish, dt: number): boolean
  isSwimming(): boolean
  reset(): void
}

export class CameraController {
  public camera: THREE.PerspectiveCamera
  /** The train to ride, once it has downloaded. */
  private train: Train | null = null

  private mode: CameraMode = 'ride'
  private readonly seat = new THREE.Matrix4()
  private yaw = 0
  private pitch = 0
  private yawTarget = 0
  private pitchTarget = 0
  private isDragging = false

  // Free roam controls
  private moveForward = false
  private moveBackward = false
  private moveLeft = false
  private moveRight = false
  private isSprinting = false
  /** Analog movement from a stick (x right, y forward), added to the keys. */
  private moveAxis = { x: 0, y: 0 }
  private moveSpeed = 5.0
  private sprintSpeed = 12.0
  private freeRoamPosition = new THREE.Vector3(0, 1.6, 5)

  // Jump controls
  private isJumping = false
  private jumpVelocity = 0
  private jumpSpeed = 8.0
  private gravity = 20.0
  private groundHeight = 1.6
  private readonly eyeHeight = 1.6
  private groundAt: ((x: number, z: number) => number) | null = null

  /** Moves the player through the sea, on maps that have one. */
  private swimmer: Swims | null = null

  private inputManager: InputManager | null = null
  private inputSuspended = false
  /** While set, something else poses the camera (build mode's view from above). */
  private viewDriver: ((camera: THREE.PerspectiveCamera, dt: number) => void) | null = null
  private canvas: HTMLCanvasElement | null = null

  private handleResize = () => {
    this.camera.aspect = window.innerWidth / window.innerHeight
    this.camera.updateProjectionMatrix()
  }

  private handleMouseDown = () => {
    if (this.mode === 'ride') {
      this.isDragging = true
    }
  }

  private handleMouseUp = () => {
    this.isDragging = false
  }

  private handleMouseLeave = () => {
    this.isDragging = false
  }

  private handleClick = () => {
    if (this.viewDriver) return // the mouse is a cursor in the view from above
    if (this.mode === 'freeroam' && this.inputManager && !this.inputManager.isPointerLocked()) {
      this.inputManager.requestPointerLock()
    }
  }

  constructor(inputManager?: InputManager) {
    this.camera = new THREE.PerspectiveCamera(
      WALK_FOV_DEG,
      window.innerWidth / window.innerHeight,
      0.1,
      600
    )
    this.camera.position.set(0, 1.6, 5)

    if (inputManager) {
      this.setInputManager(inputManager)
    }

    this.setupEventListeners()
  }

  /** Lets free roam follow the terrain instead of a flat plane. */
  public setGroundHeightSampler(sampler: (x: number, z: number) => number) {
    this.groundAt = sampler
  }

  /** On a map in the sea, what carries the player through it; null on dry land. */
  public setSwimmer(swimmer: Swims | null): void {
    this.swimmer = swimmer
  }

  public isSwimming(): boolean {
    return this.swimmer?.isSwimming() ?? false
  }

  public setTrain(train: Train): void {
    this.train = train
  }

  public setInputManager(inputManager: InputManager) {
    this.inputManager = inputManager
  }

  private setupEventListeners() {
    window.addEventListener('resize', this.handleResize)
  }

  public setupMouseControls(canvas: HTMLCanvasElement) {
    this.canvas = canvas

    // Set canvas in input manager for pointer lock
    if (this.inputManager) {
      this.inputManager.setCanvas(canvas)
    }

    // Ride mode: drag to look
    canvas.addEventListener('mousedown', this.handleMouseDown)
    canvas.addEventListener('mouseup', this.handleMouseUp)
    canvas.addEventListener('mouseleave', this.handleMouseLeave)

    // Click to enter pointer lock in free roam mode
    canvas.addEventListener('click', this.handleClick)
  }

  /**
   * Hand the camera to something else (or take it back with null). The player stays standing where
   * they were; the walking view returns there.
   */
  public setViewDriver(
    driver: ((camera: THREE.PerspectiveCamera, dt: number) => void) | null
  ): void {
    this.viewDriver = driver
    if (!driver && this.camera.fov !== WALK_FOV_DEG) {
      this.camera.fov = WALK_FOV_DEG
      this.camera.updateProjectionMatrix()
    }
  }

  /** Where the player is: aboard the train, or on foot (also while the view is from above). */
  public getPlayerPosition(): THREE.Vector3 {
    return this.mode === 'freeroam' ? this.freeRoamPosition : this.camera.position
  }

  /** The way the player faces on foot, in radians. */
  public getYaw(): number {
    return this.yaw
  }

  public update(dtSeconds: number) {
    if (this.viewDriver) {
      this.viewDriver(this.camera, dtSeconds)
      return
    }
    // Update movement state from input manager
    if (this.inputManager) {
      this.updateFromInputManager()
    }

    if (this.mode === 'ride') {
      this.updateRideMode(dtSeconds)
    } else {
      this.updateFreeRoamMode(dtSeconds)
    }
  }

  /** While true (the map is open) movement and look input are ignored. */
  public setInputSuspended(suspended: boolean) {
    this.inputSuspended = suspended
  }

  private updateFromInputManager() {
    if (!this.inputManager) return
    if (this.inputSuspended) {
      this.moveForward = false
      this.moveBackward = false
      this.moveLeft = false
      this.moveRight = false
      this.isSprinting = false
      this.moveAxis = { x: 0, y: 0 }
      return
    }

    // Update movement keys
    this.moveForward = this.inputManager.isKeyDown('w')
    this.moveBackward = this.inputManager.isKeyDown('s')
    this.moveLeft = this.inputManager.isKeyDown('a')
    this.moveRight = this.inputManager.isKeyDown('d')
    this.isSprinting = this.inputManager.isKeyDown('Shift') || this.inputManager.isVirtualSprint()
    this.moveAxis = this.inputManager.getVirtualMove()

    // Gamepad sticks and touch drags look around without needing pointer lock
    const rate = this.inputManager.getVirtualLookRate()
    const drag = this.inputManager.getVirtualLookDelta()
    if (rate.x !== 0 || rate.y !== 0 || drag.x !== 0 || drag.y !== 0) {
      const dt = 1 / 60
      if (this.mode === 'freeroam') {
        this.yawTarget -= rate.x * STICK_LOOK_RATE * dt + drag.x * 0.004
        this.pitchTarget = Math.max(
          -HALF_PI + 0.1,
          Math.min(HALF_PI - 0.1, this.pitchTarget + rate.y * STICK_LOOK_RATE * dt - drag.y * 0.004)
        )
      } else {
        this.yawTarget += rate.x * 0.6 * dt + drag.x * 0.0025
        this.pitchTarget = Math.max(
          -0.6,
          Math.min(0.6, this.pitchTarget + rate.y * 0.4 * dt - drag.y * 0.002)
        )
      }
    }

    // Update look direction from mouse delta (in freeroam with pointer lock)
    if (this.mode === 'freeroam' && this.inputManager.isPointerLocked()) {
      const delta = this.inputManager.getMouseDelta()
      this.yawTarget -= delta.x * 0.002
      this.pitchTarget = Math.max(
        -HALF_PI + 0.1,
        Math.min(HALF_PI - 0.1, this.pitchTarget - delta.y * 0.002)
      )
    }

    // Update look direction from mouse drag (in ride mode when dragging)
    if (this.mode === 'ride' && this.isDragging) {
      const delta = this.inputManager.getMouseDelta()
      this.yawTarget += delta.x * 0.0025
      this.pitchTarget = Math.max(-0.6, Math.min(0.6, this.pitchTarget + delta.y * 0.002))
    }

    // Update look direction from arrow keys (in ride mode)
    if (this.mode === 'ride') {
      if (this.inputManager.isKeyDown('ArrowLeft')) this.yawTarget -= 0.05 * (1 / 60)
      if (this.inputManager.isKeyDown('ArrowRight')) this.yawTarget += 0.05 * (1 / 60)
      if (this.inputManager.isKeyDown('ArrowUp'))
        this.pitchTarget = Math.min(this.pitchTarget + 0.04 * (1 / 60), 0.6)
      if (this.inputManager.isKeyDown('ArrowDown'))
        this.pitchTarget = Math.max(this.pitchTarget - 0.04 * (1 / 60), -0.6)
    }
  }

  /** Sits in the train, wherever it is now, and looks round from the way the seat faces. */
  private updateRideMode(dtSeconds: number) {
    if (!this.train) return
    this.train.seat(this.seat)
    const side = getPooledVector3()
    const up = getPooledVector3()
    const look = getPooledVector3()
    this.seat.extractBasis(side, up, look)
    look.negate()

    // Smooth input for stability
    this.yaw += (this.yawTarget - this.yaw) * Math.min(1, 10 * dtSeconds)
    this.pitch += (this.pitchTarget - this.pitch) * Math.min(1, 10 * dtSeconds)
    look.applyAxisAngle(side, this.pitch).applyAxisAngle(up, this.yaw)

    this.camera.position.setFromMatrixPosition(this.seat)
    this.camera.lookAt(look.add(this.camera.position))

    // Clean up pooled vectors
    releaseVector3(side)
    releaseVector3(up)
    releaseVector3(look)
  }

  private updateFreeRoamMode(dtSeconds: number) {
    // Direct camera control (no smoothing for first-person feel)
    this.yaw = this.yawTarget
    this.pitch = this.pitchTarget

    if (this.swimmer?.move(this.freeRoamPosition, this.swimWish(), dtSeconds)) {
      this.isJumping = false
      this.lookOut()
      return
    }

    // Calculate movement direction based on camera yaw (fixed directions)
    const forward = getPooledVector3(-memoizedSin(this.yaw), 0, -memoizedCos(this.yaw))
    const right = getPooledVector3(memoizedCos(this.yaw), 0, -memoizedSin(this.yaw))

    // Apply WASD movement
    const velocity = getPooledVector3()
    if (this.moveForward) velocity.add(forward)
    if (this.moveBackward) velocity.sub(forward)
    if (this.moveLeft) velocity.sub(right)
    if (this.moveRight) velocity.add(right)

    // Sticks add analog movement on top of the keys
    velocity.addScaledVector(forward, this.moveAxis.y).addScaledVector(right, this.moveAxis.x)

    // Cap at full speed (a single key is exactly 1, so keys behave as before) and apply speed
    if (velocity.length() > 0) {
      if (velocity.length() > 1) velocity.normalize()
      const currentSpeed = this.isSprinting ? this.sprintSpeed : this.moveSpeed
      velocity.multiplyScalar(currentSpeed * dtSeconds)
      this.freeRoamPosition.add(velocity)
    }

    // Stand on the terrain
    this.groundHeight = this.sampleGround(this.freeRoamPosition.x, this.freeRoamPosition.z)
    if (!this.isJumping) this.freeRoamPosition.y = this.groundHeight

    // Apply jump physics
    if (this.isJumping) {
      this.jumpVelocity -= this.gravity * dtSeconds
      this.freeRoamPosition.y += this.jumpVelocity * dtSeconds

      // Check if landed
      if (this.freeRoamPosition.y <= this.groundHeight) {
        this.freeRoamPosition.y = this.groundHeight
        this.isJumping = false
        this.jumpVelocity = 0
      }
    }

    this.lookOut()

    // Clean up pooled vectors
    releaseVector3(forward)
    releaseVector3(right)
    releaseVector3(velocity)
  }

  private swimWish(): SwimWish {
    const { inputManager, inputSuspended, moveAxis, yaw, pitch } = this
    const held = (key: string) => (!inputSuspended && inputManager?.isKeyDown(key) ? 1 : 0)
    return {
      forward: Number(this.moveForward) - Number(this.moveBackward) + moveAxis.y,
      right: Number(this.moveRight) - Number(this.moveLeft) + moveAxis.x,
      rise: held(' ') - held('c') + (inputSuspended ? 0 : (inputManager?.getVirtualRise() ?? 0)),
      fast: this.isSprinting,
      yaw,
      pitch,
    }
  }

  /** Put the camera at the player's eye, looking the way they face. */
  private lookOut(): void {
    this.camera.position.copy(this.freeRoamPosition)

    // Calculate look target (fixed to match movement)
    const lookTarget = getPooledVector3()
    lookTarget.x = this.freeRoamPosition.x - memoizedSin(this.yaw) * memoizedCos(this.pitch)
    lookTarget.y = this.freeRoamPosition.y + memoizedSin(this.pitch)
    lookTarget.z = this.freeRoamPosition.z - memoizedCos(this.yaw) * memoizedCos(this.pitch)

    this.camera.lookAt(lookTarget)

    releaseVector3(lookTarget)
  }

  private sampleGround(x: number, z: number): number {
    return (this.groundAt ? this.groundAt(x, z) : 0) + this.eyeHeight
  }

  public setMode(mode: CameraMode) {
    const oldMode = this.mode
    this.mode = mode

    // Hop off beside the track, on the platform side, still looking the same way
    if (mode === 'freeroam' && oldMode === 'ride') {
      this.train?.seat(this.seat)
      const { x, z } = new THREE.Vector3(HOP_OFF, 0, 0).applyMatrix4(this.seat)
      this.freeRoamPosition.set(x, this.sampleGround(x, z), z)
      const look = this.camera.getWorldDirection(new THREE.Vector3())
      this.yaw = this.yawTarget = Math.atan2(-look.x, -look.z)
      this.isJumping = false
      this.jumpVelocity = 0
    }

    // Climb aboard, facing the way the train goes
    if (mode === 'ride' && oldMode === 'freeroam') {
      this.yaw = this.yawTarget = this.pitch = this.pitchTarget = 0
    }

    // Release pointer lock when switching to ride mode
    if (mode === 'ride' && oldMode === 'freeroam') {
      if (document.pointerLockElement) {
        document.exitPointerLock()
      }
    }
  }

  /** Free-roam at a spot on the ground (leaves ride mode). Used when travelling between maps. */
  public teleport(x: number, z: number): void {
    if (this.mode !== 'freeroam') this.setMode('freeroam')
    this.freeRoamPosition.set(x, this.sampleGround(x, z), z)
    this.swimmer?.reset()
    this.isJumping = false
    this.jumpVelocity = 0
  }

  /** Turn the view at once. A yaw of 0 looks toward -Z; a pitch of 0 is level. */
  public face(yaw: number, pitch = 0): void {
    this.yaw = this.yawTarget = yaw
    this.pitch = this.pitchTarget = pitch
  }

  /** Someone standing in the way is moved aside: on foot, shift the player over the ground. */
  public shift(x: number, z: number): void {
    this.freeRoamPosition.x += x
    this.freeRoamPosition.z += z
  }

  public getMode(): CameraMode {
    return this.mode
  }

  public toggleMode(): CameraMode {
    this.setMode(this.mode === 'ride' ? 'freeroam' : 'ride')
    return this.mode
  }

  public jump() {
    // Only allow jumping in free roam mode and when on ground
    if (this.mode === 'freeroam' && !this.isJumping && !this.viewDriver) {
      this.isJumping = true
      this.jumpVelocity = this.jumpSpeed
    }
  }

  public isSprint(): boolean {
    return this.isSprinting && this.mode === 'freeroam'
  }

  /** Aboard the train, looking ahead. */
  public reset(): void {
    this.setMode('ride')
    this.yaw = this.yawTarget = this.pitch = this.pitchTarget = 0
    this.isDragging = false
    this.isJumping = false
    this.jumpVelocity = 0
  }

  public dispose(): void {
    window.removeEventListener('resize', this.handleResize)

    if (this.canvas) {
      this.canvas.removeEventListener('mousedown', this.handleMouseDown)
      this.canvas.removeEventListener('mouseup', this.handleMouseUp)
      this.canvas.removeEventListener('mouseleave', this.handleMouseLeave)
      this.canvas.removeEventListener('click', this.handleClick)
      this.canvas = null
    }

    if (document.pointerLockElement) {
      document.exitPointerLock()
    }
  }
}
