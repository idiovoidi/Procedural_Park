/**
 * What the skin's light needs to know about the body itself, worked out once while it grows and
 * kept with each corner: how open to the sky it is, how thin the flesh behind it is, and what it
 * is made of. The distance field the skin was grown from answers all of it.
 */

import { type FieldGrid, readField } from './field'
import type { Surface } from './surface'
import { smoothstep, type V3 } from './vec'

/** What a corner is made of, as the shader reads it back (see skin-light.ts). */
export const STUFF = { skin: 0, horn: 85, eye: 170, gem: 255 } as const
export type Stuff = keyof typeof STUFF

/** How far out to look for flesh that shades a spot, near and far, and for parts just once. */
const NEAR = 0.06
const WIDE = 0.2
const PART = 0.1
/** How far in to look for the far side. */
const SHALLOW = 0.04
const DEEP = 0.095

/** The grown field, read outside its grid too. */
class Field {
  private readonly grid: FieldGrid
  private readonly low: V3
  private readonly high: V3

  constructor(grid: FieldGrid) {
    const lines = [grid.xs, grid.ys, grid.zs]
    this.grid = grid
    this.low = lines.map((l) => l[0]) as V3
    this.high = lines.map((l) => l[l.length - 1]) as V3
  }

  at(x: number, y: number, z: number): number {
    const { low, high } = this
    let out = 0
    if (x < low[0]) out += low[0] - x
    else if (x > high[0]) out += x - high[0]
    if (y < low[1]) out += low[1] - y
    else if (y > high[1]) out += y - high[1]
    if (z < low[2]) out += low[2] - z
    else if (z > high[2]) out += z - high[2]
    return readField(this.grid, x, y, z) + out
  }
}

/**
 * Share of its sky a spot sees, from how far the nearest flesh is after `e` straight out. A wall
 * that meets it at a right angle hides half.
 */
const seen = (free: number, e: number): number => {
  const s = 0.5 + (0.5 * free) / e
  return s < 0 ? 0 : s > 1 ? 1 : s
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
  const field = new Field(grid)
  const sheet = new Uint8Array(surface.count)
  for (const id of surface.thin) sheet[id] = 1
  for (let id = 0; id < surface.count; id++) {
    const i = id * 3
    const k = id * 4
    const x = p[i]
    const y = p[i + 1]
    const z = p[i + 2]
    const nx = n[i]
    const ny = n[i + 1]
    const nz = n[i + 2]
    const out = (e: number) => field.at(x + nx * e, y + ny * e, z + nz * e)
    let open: number
    if (id < plan.skinCorners) {
      open = 0.5 * seen(out(NEAR), NEAR) + 0.5 * seen(out(WIDE), WIDE)
      const deep = Math.max(-out(-SHALLOW), -out(-DEEP))
      light[k + 1] = Math.round(255 * (1 - smoothstep(0.018, 0.085, deep)))
      if (plan.stone) light[k + 2] = STUFF.gem
      light[k + 3] = 255
    } else {
      open = seen(out(PART), PART)
      if (sheet[id] === 1) {
        if (light[k + 1] === 0) light[k + 1] = 225
      } else if (light[k + 2] === 0 && coat[k + 2] === 0 && coat[k + 1] >= 0.25) {
        // Horn, claw and beak: polished, with no coat on them
        light[k + 2] = STUFF.horn
      }
      light[k + 3] = 0
    }
    light[k] = Math.round(255 * (0.25 + 0.75 * smoothstep(0.2, 0.97, open)))
  }
}
