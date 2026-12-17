import { describe, expect, it } from 'vitest'
import { ARCHETYPE_THEMES } from './archetype-themes'
import { formatVarietyReport, measureBreedingDrift, measureWildVariety } from './variety'

// `npm run variety` prints the full report. These tests keep the parts that are healthy now
// from slipping; see docs/CREATURES.md for what each measure means.
describe('creature variety', () => {
  const wild = measureWildVariety(2000, 42)

  it('prints the report when asked', () => {
    if (!process.env.VARIETY_REPORT) return
    const drift = [2, 4, 8].map((g) => measureBreedingDrift(g))
    console.log(formatVarietyReport(wild, drift))
  })

  it('every archetype and body plan turns up', () => {
    expect(Object.keys(wild.archetypes)).toHaveLength(5)
    expect(Object.keys(wild.plans)).toHaveLength(8)
    for (const s of Object.values(wild.archetypes)) expect(s).toBeGreaterThan(0.12)
    for (const s of Object.values(wild.plans)) expect(s).toBeGreaterThan(0.03)
  })

  it('every torso outline turns up, and no one outline takes over', () => {
    expect(Object.keys(wild.torsos)).toHaveLength(8)
    for (const s of Object.values(wild.torsos)) expect(s).toBeGreaterThan(0.03)
    for (const s of Object.values(wild.torsos)) expect(s).toBeLessThan(0.3)
  })

  it('most wild creatures are their own species', () => {
    expect(wild.species / wild.count).toBeGreaterThan(0.7)
  })

  it('body colours cover the whole wheel', () => {
    // No twelfth of the colour wheel is empty, and none takes more than a quarter.
    for (const bin of wild.hueBins) {
      expect(bin).toBeGreaterThan(0.01)
      expect(bin).toBeLessThan(0.25)
    }
  })

  it('body-shape genes keep their spread', () => {
    expect(wild.geneSpread).toBeGreaterThan(0.12)
  })

  it('few wild creatures are completely plain', () => {
    expect(wild.plain).toBeLessThan(0.15)
  })

  it('bred lines keep most of their variety', () => {
    // Twenty creatures bred among themselves for 8 generations, averaged over three seeds.
    const runs = [7, 8, 9].map((seed) => measureBreedingDrift(8, 20, seed))
    const avg = (pick: (d: (typeof runs)[number]) => number) =>
      runs.reduce((sum, d) => sum + pick(d), 0) / runs.length
    expect(avg((d) => d.geneSpreadKept)).toBeGreaterThan(0.6)
    expect(avg((d) => d.hueSpreadKept)).toBeGreaterThan(0.5)
  })

  it('patterns stand out from the body', () => {
    expect(wild.patternContrast).toBeGreaterThan(2)
    expect(wild.faintPatterns).toBeLessThan(0.15)
  })

  it('few species share a name with another species', () => {
    expect(wild.nameClashes).toBeLessThan(0.05)
  })

  it('most creatures have a pattern, and every archetype has several', () => {
    expect((wild.patterns.solid ?? 0) + (wild.patterns.gradient ?? 0)).toBeLessThan(0.5)
    for (const theme of Object.values(ARCHETYPE_THEMES)) {
      expect(theme.patterns.length).toBeGreaterThanOrEqual(4)
    }
  })

  it('creatures of one species can be told apart', () => {
    // Body width and length differ by at least 12% between the 10th and 90th percentile.
    expect(wild.individualSpread.girth).toBeGreaterThan(0.12)
    expect(wild.individualSpread.length).toBeGreaterThan(0.12)
  })

  it('few creatures of any archetype grow no optional parts', () => {
    // Headless ethereal wisps have nothing to grow on, so some stay bare on purpose.
    for (const p of Object.values(wild.parts)) expect(p.none).toBeLessThan(0.25)
  })
})
