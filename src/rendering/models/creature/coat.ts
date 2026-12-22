/**
 * Colouring. A creature's palette (body, accent and pattern hues from its genes) becomes a coat
 * that runs over the whole skin the way real animals are coloured: darker along the back, pale
 * and softer below, darkening toward feet, muzzle and tail tip, shaded where parts fold.
 */

import { patternColour } from '@systems/creatures/genome/colour'
import type { GenomePalette } from '@systems/creatures/genome/types'
import type { CreatureArchetype } from '@systems/creatures/types'
import * as THREE from 'three'
import type { Paint } from './surface'
import { clamp, mix, mix3, scale, smoothstep, type V3 } from './vec'

const _color = new THREE.Color()

/** Hue, saturation and lightness to linear RGB. */
export function hsl(h: number, s: number, l: number): V3 {
  _color.setHSL(((h % 1) + 1) % 1, clamp(s), clamp(l))
  return [_color.r, _color.g, _color.b]
}

export type Coat = {
  body: V3
  back: V3
  belly: V3
  accent: V3
  /** Feet, muzzle and tail tip. */
  points: V3
  pattern: V3
  /** Horn, claw and beak. */
  horn: V3
  hornTip: V3
  /** Bare skin: inner ears, lids, wing skin. */
  bare: V3
  mouth: V3
  nose: V3
  eye: { pupil: V3; iris: V3; irisRim: V3; white: V3 }
  crystal: { root: V3; tip: V3 }
}

export type CoatRolls = {
  /** 0..1: how dark the feet, muzzle and tail tip go. */
  points: number
  /** 0..1: how pale the underside is. */
  pale: number
  /** 0..1: picks horn colour. */
  horn: number
  /** 0..1: picks the eye colour. */
  eye: number
}

export function makeCoat(
  palette: GenomePalette,
  archetype: CreatureArchetype,
  rolls: CoatRolls
): Coat {
  const { baseHue: hue, accentHue, saturation: s, lightness: l } = palette
  const pattern = patternColour(palette)
  const furred = archetype === 'terrestrial' || archetype === 'aerial'
  // Living colour: the palette's hue, a little less pure than paint
  const sat = s * (furred ? 0.82 : 0.9)
  const spirit = archetype === 'ethereal'
  const dark = furred && rolls.points > 0.45
  // Eyes stand apart from the skin: amber, gold or green on cool bodies, blue or teal on warm
  const warm = hue < 0.17 || hue > 0.92
  const eyeHue = rolls.eye < 0.45 ? accentHue : warm ? mix(0.08, 0.14, rolls.eye) : 0.11
  const hornHue = mix(0.07, 0.12, rolls.horn)
  return {
    body: hsl(hue, sat, l),
    back: hsl(hue - 0.012, sat, l * (spirit ? 0.88 : 0.68)),
    belly: hsl(
      hue + 0.02,
      sat * mix(0.75, 0.5, rolls.pale),
      Math.min(0.9, l + mix(0.12, 0.3, rolls.pale))
    ),
    accent: hsl(accentHue, Math.min(0.9, s), Math.min(0.78, l + 0.04)),
    points: dark ? hsl(hue - 0.02, sat * 0.7, l * 0.36) : hsl(accentHue, sat * 0.85, l * 0.8),
    pattern: [pattern.r, pattern.g, pattern.b],
    horn: hsl(hornHue, 0.28, mix(0.2, 0.5, rolls.horn)),
    hornTip: hsl(hornHue, 0.22, mix(0.09, 0.72, rolls.horn > 0.5 ? 0 : 1)),
    bare: hsl(mix(hue, 0.98, furred ? 0.6 : 0.1), 0.4, mix(l, 0.6, 0.5)),
    mouth: hsl(0.985, 0.45, 0.16),
    nose: hsl(hue, 0.18, 0.12),
    eye: {
      pupil: [0.004, 0.004, 0.006],
      iris: hsl(eyeHue, 0.75, 0.42),
      irisRim: hsl(eyeHue + 0.03, 0.8, 0.26),
      white: hsl(0.09, 0.25, spirit ? 0.85 : 0.5),
    },
    crystal: {
      root: hsl(accentHue, s, l * 0.45),
      tip: hsl(accentHue + 0.04, Math.min(0.85, s), Math.min(0.82, l + 0.22)),
    },
  }
}

export type SkinSpot = {
  /** Skin direction: 1 faces up, -1 down. */
  up: number
  /** 0 on the trunk, 1 at the end of a limb, muzzle or tail. */
  far: number
  /** How folded-in the spot is: 0 open, 1 deep in a crease. */
  fold: number
  /** 1 on the face, where patterns thin out. */
  face: number
  grain: number
  flow: number
  lip?: Paint['lip']
}

/** The coat at one spot of skin. */
export function skinPaint(coat: Coat, spot: SkinSpot, gloss: number): Paint {
  const below = 1 - smoothstep(-0.75, 0.1, spot.up)
  const above = smoothstep(0.25, 1, spot.up)
  let color = mix3(coat.body, coat.back, above * 0.85 * (1 - spot.far * 0.5))
  color = mix3(color, coat.belly, below * (1 - spot.far * 0.7))
  // Limbs take on the accent colour down their length, then darken at the very ends
  color = mix3(color, coat.accent, smoothstep(0.1, 0.5, spot.far) * 0.92 * (1 - spot.face))
  color = mix3(color, coat.points, smoothstep(0.7, 1, spot.far) * 0.85)
  color = scale(color, 1 - 0.55 * spot.fold)
  return {
    color,
    pattern:
      (1 - below * 0.9) * (1 - 0.7 * spot.face) * (1 - 0.85 * smoothstep(0.6, 0.95, spot.far)),
    gloss,
    grain: spot.grain,
    flow: spot.flow,
    lip: spot.lip,
  }
}
