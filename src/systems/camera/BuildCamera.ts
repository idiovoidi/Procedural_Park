/**
 * BuildCamera
 * The view from above that build mode uses: a camera looking down at a point on the ground, which
 * can be moved, turned and zoomed. Everything eases toward its target, including the first swoop
 * up from the player's eyes. Pure numbers in, one camera pose out; reading the keys and the mouse
 * is BuildModeManager's job.
 */

import { GAME_CONFIG } from '@core/constants'
import * as THREE from 'three'

const V = GAME_CONFIG.ECONOMY.BUILD.VIEW

export interface ViewLimits {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
}

interface Pose {
  x: number
  z: number
  yaw: number
  distance: number
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

export class BuildCamera {
  private at: Pose = { x: 0, z: 0, yaw: 0, distance: V.START_DISTANCE_M }
  private target: Pose = { ...this.at }
  private limits: ViewLimits = { minX: -12, maxX: 12, minZ: -12, maxZ: 12 }
  /** 1 while still at the player's eyes, falling to 0 once the camera has swooped up. */
  private swoop = 0
  private readonly fromPosition = new THREE.Vector3()
  private readonly fromRotation = new THREE.Quaternion()

  /** The area the camera may look at (the build zone, with a margin). */
  public setLimits(limits: ViewLimits): void {
    this.limits = {
      minX: limits.minX - V.MARGIN_M,
      maxX: limits.maxX + V.MARGIN_M,
      minZ: limits.minZ - V.MARGIN_M,
      maxZ: limits.maxZ + V.MARGIN_M,
    }
    this.keepInside()
  }

  /** Swoop up from the player's eyes to the point nearest `x`, `z` that is well inside the zone. */
  public start(camera: THREE.Camera, x: number, z: number, yaw: number, animate: boolean): void {
    const inset = V.MARGIN_M + V.START_INSET_M
    const near = (v: number, min: number, max: number) =>
      max - min > 2 * inset ? clamp(v, min + inset, max - inset) : (min + max) / 2
    this.target = {
      x: near(x, this.limits.minX, this.limits.maxX),
      z: near(z, this.limits.minZ, this.limits.maxZ),
      yaw,
      distance: this.target.distance,
    }
    this.at = { ...this.target }
    this.fromPosition.copy(camera.position)
    this.fromRotation.copy(camera.quaternion)
    this.swoop = animate ? 1 : 0
  }

  /** Move across the ground: `right` and `forward` are relative to the way the camera faces. */
  public move(right: number, forward: number): void {
    const { yaw } = this.target
    this.target.x += right * Math.cos(yaw) - forward * Math.sin(yaw)
    this.target.z += -right * Math.sin(yaw) - forward * Math.cos(yaw)
    this.keepInside()
  }

  public turn(radians: number): void {
    this.target.yaw += radians
  }

  /** Below 1 zooms in, above 1 zooms out. */
  public zoom(factor: number): void {
    if (!Number.isFinite(factor) || factor <= 0) return
    this.target.distance = clamp(this.target.distance * factor, V.MIN_DISTANCE_M, V.MAX_DISTANCE_M)
  }

  /** Metres of ground one pixel covers in the middle of the view, for dragging the ground. */
  public metresPerPixel(viewHeight: number): number {
    return (2 * this.at.distance * Math.tan((V.FOV_DEG * Math.PI) / 360)) / Math.max(1, viewHeight)
  }

  public getDistance(): number {
    return this.target.distance
  }

  public getFocus(): { x: number; z: number } {
    return { x: this.at.x, z: this.at.z }
  }

  /** Ease toward the target and pose the camera above the ground at `groundY`. */
  public update(dt: number, camera: THREE.PerspectiveCamera, groundY: number): void {
    const k = 1 - Math.exp(-V.EASE_PER_S * dt)
    for (const key of ['x', 'z', 'yaw', 'distance'] as const) {
      this.at[key] += (this.target[key] - this.at[key]) * k
    }

    // Look more steeply down the farther out it is, so a wide view reads like a plan.
    const far = (this.at.distance - V.MIN_DISTANCE_M) / (V.MAX_DISTANCE_M - V.MIN_DISTANCE_M)
    const tilt = ((V.NEAR_TILT_DEG + (V.FAR_TILT_DEG - V.NEAR_TILT_DEG) * far) * Math.PI) / 180
    const back = Math.cos(tilt) * this.at.distance
    // The build bar covers the bottom of the screen, so aim a little short of the point.
    const short = V.AIM_SHORT * this.at.distance
    const x = this.at.x + Math.sin(this.at.yaw) * short
    const z = this.at.z + Math.cos(this.at.yaw) * short
    camera.position.set(
      x + Math.sin(this.at.yaw) * back,
      groundY + Math.sin(tilt) * this.at.distance,
      z + Math.cos(this.at.yaw) * back
    )
    camera.lookAt(x, groundY, z)

    if (this.swoop > 0) {
      this.swoop = Math.max(0, this.swoop - dt / V.SWOOP_S)
      const s = this.swoop * this.swoop * (3 - 2 * this.swoop)
      camera.position.lerp(this.fromPosition, s)
      camera.quaternion.slerp(this.fromRotation, s)
    }
    const fov = V.FOV_DEG + (V.WALK_FOV_DEG - V.FOV_DEG) * this.swoop
    if (camera.fov !== fov) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    camera.updateMatrixWorld()
  }

  private keepInside(): void {
    this.target.x = clamp(this.target.x, this.limits.minX, this.limits.maxX)
    this.target.z = clamp(this.target.z, this.limits.minZ, this.limits.maxZ)
  }
}
