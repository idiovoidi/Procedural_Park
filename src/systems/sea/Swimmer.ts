import { GAME_CONFIG } from '@core/constants'
import type { SwimWish } from '@systems/camera/types'
import { WATER_LEVEL } from '@systems/terrain/terrain-height'
import * as THREE from 'three'

const SWIM = GAME_CONFIG.MAPS.SWIM
const EYE_HEIGHT = 1.6
/** Metres over which the edge of the map turns a swimmer gently back. */
const EDGE_SOFT = 14

const _want = new THREE.Vector3()

/**
 * How the player moves in the sea. Forward goes where they look, up and down included; letting go
 * leaves a glide. They float with their head out at the surface, wade ashore where it gets
 * shallow, and can stay under for as long as they like.
 */
export class Swimmer {
  private readonly heightAt: (x: number, z: number) => number
  private readonly velocity = new THREE.Vector3()
  private swimming = false
  private clock = 0

  constructor(heightAt: (x: number, z: number) => number) {
    this.heightAt = heightAt
  }

  public isSwimming(): boolean {
    return this.swimming
  }

  /** Stop dead, after being put somewhere else. */
  public reset(): void {
    this.velocity.set(0, 0, 0)
    this.swimming = false
  }

  /**
   * Move the eye at `at` for one frame. Returns false where the water is too shallow to swim, and
   * leaves the walking to someone else.
   */
  public move(at: THREE.Vector3, wish: SwimWish, dt: number): boolean {
    const afloat = WATER_LEVEL + SWIM.FLOAT_M
    if (this.heightAt(at.x, at.z) + EYE_HEIGHT >= afloat) {
      this.reset()
      return false
    }
    if (!this.swimming) {
      this.swimming = true
      this.velocity.set(0, 0, 0)
    }
    this.clock += dt

    const level = Math.cos(wish.pitch)
    _want.set(-Math.sin(wish.yaw) * level, Math.sin(wish.pitch), -Math.cos(wish.yaw) * level)
    // Swimming along the surface with the head up shouldn't fly, nor sink at every glance down
    if (at.y > WATER_LEVEL && wish.pitch > -0.35) _want.y = 0
    _want.multiplyScalar(wish.forward)
    _want.x += Math.cos(wish.yaw) * wish.right
    _want.z -= Math.sin(wish.yaw) * wish.right
    _want.y += wish.rise
    if (_want.lengthSq() > 1) _want.normalize()
    const trying = _want.lengthSq() > 1e-4
    _want.multiplyScalar(wish.fast ? SWIM.FAST_M_S : SWIM.SPEED_M_S)
    this.holdBack(at)

    const grip = trying ? SWIM.PULL_PER_S : SWIM.GLIDE_PER_S
    this.velocity.lerp(_want, 1 - Math.exp(-grip * dt))
    at.addScaledVector(this.velocity, dt)
    // The water never holds anyone quite still
    at.y += Math.cos(this.clock * 0.9) * 0.05 * dt

    const floor = this.heightAt(at.x, at.z)
    const low = Math.min(afloat, floor + SWIM.CLEAR_M)
    if (at.y > afloat) {
      at.y = Math.max(afloat, at.y - 3 * dt)
      this.velocity.y = Math.min(0, this.velocity.y)
    } else if (at.y < low) {
      // Lifted over whatever rises ahead, not stopped by it
      at.y = low
      this.velocity.y = Math.max(0, this.velocity.y)
    }
    // Shelving ground turns floating into standing without a jolt
    at.y = Math.max(
      at.y,
      Math.min(afloat, floor + EYE_HEIGHT - Math.max(0, afloat - floor - EYE_HEIGHT) * 1.2)
    )
    return true
  }

  /** Near the edge of the map the way out grows harder, and then impossible. */
  private holdBack(at: THREE.Vector3): void {
    for (const axis of ['x', 'z'] as const) {
      const out = Math.sign(at[axis])
      const room = SWIM.EDGE_M - Math.abs(at[axis])
      if (room < EDGE_SOFT && _want[axis] * out > 0) _want[axis] *= Math.max(0, room / EDGE_SOFT)
      if (room < 0) at[axis] = out * SWIM.EDGE_M
    }
  }
}
