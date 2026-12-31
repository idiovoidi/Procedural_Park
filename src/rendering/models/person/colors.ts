import * as THREE from 'three'
import { mix3, smoothstep, type V3 } from '../creature/vec'
import type { PersonLook } from './look'

const _c = new THREE.Color()

/** A paint colour as the linear RGB that vertices carry. */
export function linear(hex: number): V3 {
  _c.setHex(hex)
  return [_c.r, _c.g, _c.b]
}

const TONES = [0xf0cdb4, 0xe2b392, 0xc69675, 0x9a6c50, 0x6c4836, 0x432c22].map(linear)

/** Skin from palest (0) to darkest (1). */
export function skinTone(at: number): V3 {
  const t = Math.min(0.9999, Math.max(0, at)) * (TONES.length - 1)
  const i = Math.floor(t)
  return mix3(TONES[i], TONES[i + 1], t - i)
}

export const shade = (c: V3, s: number): V3 => [c[0] * s, c[1] * s, c[2] * s]

/** Hair colour once age has had its way. */
export function hairColour(look: PersonLook): V3 {
  return mix3(linear(look.hair.color), [0.5, 0.48, 0.45], 0.92 * smoothstep(0.4, 0.8, look.age))
}
