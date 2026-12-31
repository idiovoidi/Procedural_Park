import { WATER_LEVEL } from '@systems/terrain/terrain-height'

const DIRECTIONS = 12
const RINGS = [2, 5, 9, 14, 20] as const

/**
 * How close open water is (1 = at its edge, 0 = out of earshot) and on which side it lies, found
 * by feeling the ground around the listener. Several wet spots pull the side toward the middle,
 * as standing on a shore does.
 */
export function listenForWater(
  heightAt: (x: number, z: number) => number,
  x: number,
  z: number,
  /** The listener's right-hand side, as a unit vector on the ground. */
  right: { x: number; z: number },
  reach: number
): { near: number; pan: number } {
  let near = 0
  let side = 0
  let weight = 0
  for (let d = 0; d < DIRECTIONS; d++) {
    const angle = (d / DIRECTIONS) * Math.PI * 2
    const dx = Math.cos(angle)
    const dz = Math.sin(angle)
    for (const r of RINGS) {
      if (r > reach) break
      if (heightAt(x + dx * r, z + dz * r) >= WATER_LEVEL) continue
      const loud = (1 - r / reach) ** 1.4
      near = Math.max(near, loud)
      side += (dx * right.x + dz * right.z) * loud
      weight += loud
      break
    }
  }
  return { near, pan: weight > 0 ? side / weight : 0 }
}

/**
 * How loud something `distance` metres away is (1 = right here, 0 = out of `reach`) and on which
 * side, from where the listener stands and what is on their right.
 */
export function hearFrom(
  ears: { x: number; z: number },
  right: { x: number; z: number },
  at: { x: number; z: number },
  reach: number
): { near: number; pan: number } {
  const dx = at.x - ears.x
  const dz = at.z - ears.z
  const distance = Math.hypot(dx, dz)
  const near = Math.max(0, 1 - distance / reach) ** 2
  // Right beside you a thing has no side; further off it does
  const pan = ((dx * right.x + dz * right.z) / Math.max(distance, 6)) * 0.8
  return { near, pan }
}

/** Counts out footsteps from how far the player has moved. */
export class Footsteps {
  private walked = 0
  private last: { x: number; z: number } | null = null

  /** Returns true when a foot lands. A jump in position (teleport, travel) is not walking. */
  public move(x: number, z: number, stride: number): boolean {
    const last = this.last
    this.last = { x, z }
    if (!last) return false
    const step = Math.hypot(x - last.x, z - last.z)
    if (step > 2) return false
    if (step < 0.0005) {
      // Standing still: the next step lands soon after setting off
      this.walked = Math.max(this.walked, stride * 0.6)
      return false
    }
    this.walked += step
    if (this.walked < stride) return false
    this.walked %= stride
    return true
  }

  public reset(): void {
    this.last = null
  }
}
