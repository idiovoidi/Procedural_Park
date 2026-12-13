import { makePalette } from '@rendering/models/creature/palette'
import * as THREE from 'three'
import { crossover, mutate } from './breed'
import { deriveAnatomy } from './derive'
import { generateGenome } from './genome'
import { hashSeed } from './random'
import { generateSpeciesName } from './species-name'
import type { Genes, Genome } from './types'

/**
 * Measures how varied generated creatures are, from code alone, so changes to generation can be
 * checked without looking at creatures in a browser. `npm run variety` prints the report;
 * `variety.test.ts` keeps the guard rails.
 */

const GENE_KEYS = [
  'girth',
  'length',
  'head',
  'eye',
  'limb',
  'tail',
  'wing',
] as const satisfies readonly (keyof Genes)[]

export interface WildVariety {
  count: number
  /** Share of creatures per archetype, body plan, pattern and size. */
  archetypes: Record<string, number>
  plans: Record<string, number>
  patterns: Record<string, number>
  sizes: Record<string, number>
  /** Distinct species among the creatures. */
  species: number
  /** Share of species whose name is also used by a different species. */
  nameClashes: number
  /** Share of creatures in each twelfth of the colour wheel (by body colour). */
  hueBins: number[]
  /** Average spread (standard deviation) of the body-shape genes. */
  geneSpread: number
  /** Of creatures with a visible pattern, the median contrast between body and pattern colour. */
  patternContrast: number
  /** Of creatures with a visible pattern, the share whose pattern is hard to see (contrast < 1.5). */
  faintPatterns: number
  /** Share with no pattern and no optional part at all (no horns, ears, antennae, spines, fur, scales). */
  plain: number
}

export interface BreedingDrift {
  generations: number
  /** Gene spread of the last generation divided by the first (1 = kept, near 0 = all look alike). */
  geneSpreadKept: number
  /** Body-colour spread of the last generation divided by the first. */
  hueSpreadKept: number
  /** Distinct species in the last generation divided by the first. */
  speciesKept: number
}

const share = <T extends string>(values: T[]): Record<string, number> => {
  const out: Record<string, number> = {}
  for (const v of values) out[v] = (out[v] ?? 0) + 1 / values.length
  return out
}

const spread = (values: number[]): number => {
  const mean = values.reduce((a, b) => a + b, 0) / values.length
  return Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length)
}

/** Spread of hues on the colour wheel (so 0.95 and 0.05 count as close). */
const hueSpread = (hues: number[]): number => {
  const x = hues.reduce((a, h) => a + Math.cos(h * 2 * Math.PI), 0) / hues.length
  const y = hues.reduce((a, h) => a + Math.sin(h * 2 * Math.PI), 0) / hues.length
  // Circular standard deviation, in turns.
  const r = Math.min(1, Math.hypot(x, y))
  return Math.sqrt(-2 * Math.log(Math.max(r, 1e-9))) / (2 * Math.PI)
}

const geneSpreadOf = (genomes: Genome[]): number =>
  GENE_KEYS.reduce((sum, key) => sum + spread(genomes.map((g) => g.genes[key])), 0) /
  GENE_KEYS.length

const luminance = (c: THREE.Color): number => {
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

export function measureWildVariety(count = 2000, seed = 42): WildVariety {
  const genomes = Array.from({ length: count }, (_, i) => generateGenome(hashSeed(seed, i)))

  const namesBySpecies = new Map<number, string>()
  for (const g of genomes) namesBySpecies.set(g.speciesId, generateSpeciesName(g))
  const speciesByName = new Map<string, number>()
  for (const name of namesBySpecies.values()) {
    speciesByName.set(name, (speciesByName.get(name) ?? 0) + 1)
  }
  const clashing = [...namesBySpecies.values()].filter((n) => (speciesByName.get(n) ?? 0) > 1)

  const hueBins = new Array(12).fill(0)
  for (const g of genomes) hueBins[Math.floor(g.palette.baseHue * 12) % 12] += 1 / count

  const patterned = genomes.filter((g) => g.pattern !== 'solid')
  const contrasts = patterned
    .map((g) => contrast(makePalette(g.palette).base, deriveAnatomy(g).patternColor))
    .sort((a, b) => a - b)

  const plain = genomes.filter(
    (g) =>
      g.pattern === 'solid' &&
      !g.horns.count &&
      !g.ears.count &&
      !g.antennae.count &&
      !g.spines.count &&
      !g.furTufts &&
      !g.scales
  )

  return {
    count,
    archetypes: share(genomes.map((g) => g.archetype)),
    plans: share(genomes.map((g) => g.bodyPlan)),
    patterns: share(genomes.map((g) => g.pattern)),
    sizes: share(genomes.map((g) => g.size)),
    species: namesBySpecies.size,
    nameClashes: clashing.length / namesBySpecies.size,
    hueBins,
    geneSpread: geneSpreadOf(genomes),
    patternContrast: contrasts[Math.floor(contrasts.length / 2)] ?? 0,
    faintPatterns: contrasts.filter((c) => c < 1.5).length / Math.max(1, contrasts.length),
    plain: plain.length / count,
  }
}

/**
 * Breed a mixed starting population for several generations, the way a player breeding their
 * own stock would (no new wild creatures), and measure how much variety is left.
 */
export function measureBreedingDrift(
  generations = 8,
  population = 20,
  seed = 7,
  mutationChance = 0.2,
  mutationRate = 0.12
): BreedingDrift {
  const first = Array.from({ length: population }, (_, i) => generateGenome(hashSeed(seed, i)))
  let pop = first
  let next = 1
  for (let gen = 1; gen <= generations; gen++) {
    const children: Genome[] = []
    for (let i = 0; i < population; i++) {
      const a = pop[hashSeed(seed, gen, i, 1) % population]
      let b = pop[hashSeed(seed, gen, i, 2) % population]
      if (b === a) b = pop[(pop.indexOf(a) + 1) % population]
      let child = crossover(a, b, hashSeed(seed, 0xc41d, next++))
      if ((hashSeed(seed, 0x6d75, next) % 10_000) / 10_000 < mutationChance) {
        child = mutate(child, mutationRate, hashSeed(seed, 0x6d76, next++))
      }
      children.push(child)
    }
    pop = children
  }
  const speciesCount = (gs: Genome[]) => new Set(gs.map((g) => g.speciesId)).size
  return {
    generations,
    geneSpreadKept: geneSpreadOf(pop) / geneSpreadOf(first),
    hueSpreadKept:
      hueSpread(pop.map((g) => g.palette.baseHue)) / hueSpread(first.map((g) => g.palette.baseHue)),
    speciesKept: speciesCount(pop) / speciesCount(first),
  }
}

const pct = (v: number) => `${Math.round(v * 100)}%`
const shares = (r: Record<string, number>) =>
  Object.entries(r)
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `${k} ${pct(v)}`)
    .join(', ')

/** The report as plain text, for `npm run variety`. */
export function formatVarietyReport(wild: WildVariety, drift: BreedingDrift[]): string {
  return [
    `Wild creatures (${wild.count})`,
    `  archetypes: ${shares(wild.archetypes)}`,
    `  body plans: ${shares(wild.plans)}`,
    `  patterns:   ${shares(wild.patterns)}`,
    `  sizes:      ${shares(wild.sizes)}`,
    `  species: ${wild.species}, sharing a name with another species: ${pct(wild.nameClashes)}`,
    `  body colour by twelfths of the wheel: ${wild.hueBins.map(pct).join(' ')}`,
    `  gene spread: ${wild.geneSpread.toFixed(3)}`,
    `  pattern contrast (median): ${wild.patternContrast.toFixed(2)}, faint: ${pct(wild.faintPatterns)}`,
    `  plain (solid, no optional parts): ${pct(wild.plain)}`,
    'Bred lines (20 creatures, no new blood)',
    ...drift.map(
      (d) =>
        `  after ${d.generations} generations: gene spread kept ${pct(d.geneSpreadKept)}, colour spread kept ${pct(d.hueSpreadKept)}, species kept ${pct(d.speciesKept)}`
    ),
  ].join('\n')
}
