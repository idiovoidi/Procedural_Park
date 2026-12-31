import { STORE_SITE } from '@systems/layout/park-sites'

/**
 * The counter in front of the food store's doors, and where the shopkeeper stands behind it, in
 * the store's own space (metres, +z out of the door).
 */
export const COUNTER = {
  x: 0.85,
  z: 6.52,
  width: 2.3,
  depth: 0.56,
  /** Height of the top above the ground. */
  top: 1.13,
} as const

export const STAND = { x: 0.85, y: 0.2, z: 5.93 } as const

/** A point in the store's own space, out in the park. */
export function fromStore(x: number, z: number): { x: number; z: number } {
  const c = Math.cos(STORE_SITE.rot)
  const s = Math.sin(STORE_SITE.rot)
  return { x: STORE_SITE.x + x * c + z * s, z: STORE_SITE.z - x * s + z * c }
}
