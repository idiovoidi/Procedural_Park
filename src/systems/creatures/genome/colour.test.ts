import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { bodyColour, contrast, PATTERN_CONTRAST, patternColour } from './colour'
import type { GenomePalette } from './types'

const palette = (baseHue: number, lightness: number, saturation = 0.6): GenomePalette => ({
  scheme: 'analogous',
  baseHue,
  accentHue: baseHue,
  patternHue: (baseHue + 0.07) % 1,
  saturation,
  lightness,
})

describe('colour', () => {
  it('contrast is 1 for the same colour and 21 for black on white', () => {
    const red = new THREE.Color(1, 0, 0)
    expect(contrast(red, red)).toBeCloseTo(1)
    expect(contrast(new THREE.Color(0, 0, 0), new THREE.Color(1, 1, 1))).toBeCloseTo(21)
  })

  it('a pattern stands out from the body across the colour wheel', () => {
    for (let hue = 0; hue < 1; hue += 0.05) {
      for (const lightness of [0.4, 0.5, 0.6, 0.78]) {
        const p = palette(hue, lightness)
        expect(contrast(bodyColour(p), patternColour(p))).toBeGreaterThanOrEqual(PATTERN_CONTRAST)
      }
    }
  })

  it('the pattern keeps its own hue', () => {
    const p = palette(0.6, 0.5)
    const hsl = { h: 0, s: 0, l: 0 }
    patternColour(p).getHSL(hsl)
    expect(hsl.h).toBeCloseTo(p.patternHue, 2)
  })
})
