/**
 * What the skin's light needs to know about the body itself, worked out once while it grows and
 * kept with each corner: how open to the sky it is, how thin the flesh behind it is, and what it
 * is made of. The distance field the skin was grown from answers all of it.
 */

import { type FieldGrid, readField } from './field'
import type { Surface } from './surface'
import { clamp, smoothstep } from './vec'

/** What a corner is made of, as the shader reads it back (see skin-light.ts). */
export const STUFF = { skin: 0, horn: 85, eye: 170, gem: 255 } as const
export type Stuff = keyof typeof STUFF

/** How far out to look for flesh that shades a spot, and how much each look counts. */
const LOOKS = [
  [0.045, 0.3],
  [0.12, 0.4],
  [0.27, 0.3],
] as const
/** How far in to look for the far side. */
const DEPTHS = [0.03, 0.065, 0.11] as const

/** The field, also outside its grid. */
function distance(grid: FieldGrid, x: number, y: number, z: number): number {
  const { xs, ys, zs } = grid
  const ox = Math.max(0, xs[0] - x, x - xs[xs.length - 1])
  const oy = Math.max(0, ys[0] - y, y - ys[ys.length - 1])
  const oz = Math.max(0, zs[0] - z, z - zs[zs.length - 1])
  return readField(grid, x, y, z) + ox + oy + oz
}

export type LightBake = {
  /** The first corners, which are the body's own skin; parts follow it. */
  skinCorners: number
  /** The whole body is cut stone. */
  stone: boolean
}

/** Fill in `surface.light`: open, thin, stuff, and whether it belongs to the skin. */
export function bakeLight(surface: Surface, grid: FieldGrid, plan: LightBake): void {
  const p = surface.position.data
  const n = surface.normal.data
  const coat = surface.coat.data
  const light = surface.light.data
  const sheet = new Uint8Array(surface.count)
  for (const id of surface.thin) sheet[id] = 1
  for (let id = 0; id < surface.count; id++) {
    const i = id * 3
    const k = id * 4
    const [x, y, z] = [p[i], p[i + 1], p[i + 2]]
    const [nx, ny, nz] = [n[i], n[i + 1], n[i + 2]]
    // A wall that meets the spot at a right angle hides half of what it sees
    let open = 0
    for (const [e, share] of LOOKS) {
      const free = distance(grid, x + nx * e, y + ny * e, z + nz * e) / e
      open += share * clamp(0.5 + 0.5 * free)
    }
    light[k] = Math.round(255 * (0.1 + 0.9 * smoothstep(0.2, 0.97, open)))
    const skin = id < plan.skinCorners
    if (skin) {
      let deep = 0
      for (const e of DEPTHS) {
        deep = Math.max(deep, -distance(grid, x - nx * e, y - ny * e, z - nz * e))
      }
      light[k + 1] = Math.round(255 * (1 - smoothstep(0.018, 0.085, deep)))
      if (plan.stone) light[k + 2] = STUFF.gem
    } else {
      if (sheet[id] === 1 && light[k + 1] === 0) light[k + 1] = 225
      // Horn, claw and beak: polished, with no coat on it
      if (light[k + 2] === 0 && coat[k + 2] === 0 && coat[k + 1] >= 0.25 && !sheet[id]) {
        light[k + 2] = STUFF.horn
      }
    }
    light[k + 3] = skin ? 255 : 0
  }
}
