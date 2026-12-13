import * as THREE from 'three'
import type { GenomePalette } from './types'

/** Relative brightness of a colour as it shows on screen (0 black to 1 white). */
function luminance(c: THREE.Color): number {
  const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  // Read the colour back as sRGB, whatever working space three.js keeps it in.
  const rgb = c.getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace)
  return 0.2126 * lin(rgb.r) + 0.7152 * lin(rgb.g) + 0.0722 * lin(rgb.b)
}

/** WCAG-style contrast ratio between two colours (1 = identical brightness, 21 = black on white). */
export function contrast(a: THREE.Color, b: THREE.Color): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** The body colour, as `makePalette` paints it. */
export function bodyColour(palette: GenomePalette): THREE.Color {
  return new THREE.Color().setHSL(palette.baseHue, palette.saturation, palette.lightness)
}

/** Contrast a pattern aims for against the body; 1.5 and below is hard to see. */
export const PATTERN_CONTRAST = 2.2

/**
 * The pattern colour: the palette's pattern hue, stepped darker or lighter than the body (whichever
 * gets there sooner, darker on a tie) until it stands out by `PATTERN_CONTRAST`, or as far as it
 * can. A fixed lightness made half of all patterns nearly invisible (docs/CREATURES.md).
 */
export function patternColour(palette: GenomePalette): THREE.Color {
  const body = bodyColour(palette)
  const saturation = Math.min(0.9, palette.saturation + 0.1)
  const tryDirection = (direction: number) => {
    const colour = new THREE.Color()
    for (let step = 1; step <= 16; step++) {
      const lightness = Math.min(0.9, Math.max(0.1, palette.lightness + direction * 0.05 * step))
      colour.setHSL(palette.patternHue, saturation, lightness)
      const c = contrast(body, colour)
      if (c >= PATTERN_CONTRAST) return { colour, steps: step, contrast: c }
    }
    return { colour, steps: Infinity, contrast: contrast(body, colour) }
  }
  const darker = tryDirection(-1)
  const lighter = tryDirection(1)
  if (darker.steps !== lighter.steps)
    return darker.steps < lighter.steps ? darker.colour : lighter.colour
  if (darker.steps !== Infinity) return darker.colour
  return darker.contrast >= lighter.contrast ? darker.colour : lighter.colour
}
