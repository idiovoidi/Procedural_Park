/**
 * One piece of a person grown as a single closed skin: the head, a shirt, a pair of hands. Each
 * is a set of flesh (see creature/field.ts) melted together and meshed, then given its colours
 * and the bones that move it.
 */

import {
  Flesh,
  type FleshShape,
  type Focus,
  growField,
  meshField,
  readField,
} from '../creature/field'
import type { Paint, Pull, Surface } from '../creature/surface'
import { addScaled, clamp, smoothstep, type V3 } from '../creature/vec'

/** What a surface is made of; the material draws each differently. Kept in `Paint.pattern`. */
export const STUFF = {
  skin: 0,
  cloth: 1,
  check: 2,
  hair: 3,
  leather: 4,
  eye: 5,
  metal: 6,
  straw: 7,
}

export type LayerPaint = (at: { p: V3; n: V3; fold: number; bone: number }) => Paint

export class Layer {
  readonly flesh: Flesh[] = []
  readonly focus: Focus[] = []
  readonly step: number

  constructor(step: number) {
    this.step = step
  }

  add(shape: Omit<FleshShape, 'tag'>): this {
    this.flesh.push(new Flesh({ ...shape, tag: 'trunk' }))
    return this
  }

  /** The bones that move a spot on this layer. */
  pullAt(p: V3): Pull {
    const [x, y, z] = p
    const ax = Math.abs(x)
    const near: Array<[f: Flesh, d: number]> = []
    let closest = Infinity
    for (const f of this.flesh) {
      if (f.carve) continue
      const d = f.distance(ax, y, z)
      near.push([f, d])
      if (d < closest) closest = d
    }
    const pull: Array<[number, number]> = []
    for (const [f, d] of near) {
      let w = 1 - (d - closest) / (0.012 + 0.6 * f.girth)
      if (w <= 0) continue
      w *= w
      // Limbs let go of the middle of the body, so left and right never tear it
      if (f.bone !== f.twin) w *= smoothstep(0, 0.03, ax) + 1e-4
      const bone = x >= 0 ? f.bone : f.twin
      const slot = pull.find((s) => s[0] === bone)
      if (slot) slot[1] += w
      else pull.push([bone, w])
    }
    return pull.sort((a, b) => b[1] - a[1])
  }

  /** Mesh it into `out`. `move` can shift each spot on its way (creases, flat soles). */
  grow(
    out: Surface,
    paint: LayerPaint,
    move?: (p: V3, n: V3) => number,
    pull: (p: V3) => Pull = (p) => this.pullAt(p)
  ): void {
    const grid = growField(this.flesh, this.step, this.focus)
    const mesh = meshField(grid)
    const first = out.count
    const { positions, normals } = mesh
    for (let i = 0; i < positions.length; i += 3) {
      const p: V3 = [positions[i], positions[i + 1], positions[i + 2]]
      const n: V3 = [normals[i], normals[i + 1], normals[i + 2]]
      const e = this.step * 2.2
      const open = readField(grid, p[0] + n[0] * e, p[1] + n[1] * e, p[2] + n[2] * e) / e
      const bones = pull(p)
      const spot = { p, n, fold: clamp(1 - open / 0.9), bone: bones[0][0] }
      const at = move ? addScaled(p, n, move(p, n)) : p
      out.vertex(at, n, paint(spot), bones)
    }
    for (const i of mesh.indices) out.solid.push(first + i)
  }

  /** Signed distance to the melted flesh, right or left side. */
  distance(p: V3): number {
    const ax = Math.abs(p[0])
    let v = 1e3
    for (const f of this.flesh) {
      if (f.carve) continue
      const d = f.distance(ax, p[1], p[2])
      const h = Math.max(f.k - Math.abs(v - d), 0) / f.k
      v = Math.min(v, d) - h * h * f.k * 0.25
    }
    return v
  }
}
