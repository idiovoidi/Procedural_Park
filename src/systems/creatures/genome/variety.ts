import { crossover, mutate } from './breed'
import { bodyColour, contrast } from './colour'
import { deriveAnatomy } from './derive'
import { generateGenome } from './genome'
import { hashSeed } from './random'
import { generateSpeciesName } from './species-name'
import { GENE_STRETCH, type StretchedGene, stretch } from './stretch'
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
  /** Share of creatures per torso shape (the body's outline). */
  torsos: Record<string, number>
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
  /**
   * How much two creatures of one species differ: for each stretched part, the 90th-percentile
   * creature's size over the 10th's, minus one (0.15 = 15% bigger).
   */
  individualSpread: Record<StretchedGene, number>
  /** Per archetype: average optional parts (horns, ears, antennae, spines, fur, scales), and the share with none. */
  parts: Record<string, { average: number; none: number }>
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

/** Average distance between two creatures' hues on the colour wheel, in turns (0 to 0.5). */
const hueSpread = (hues: number[]): number => {
  let total = 0
  let pairs = 0
  for (let i = 0; i < hues.length; i++) {
    for (let j = i + 1; j < hues.length; j++) {
      const d = Math.abs(hues[i] - hues[j]) % 1
      total += Math.min(d, 1 - d)
      pairs++
    }
  }
  return pairs ? total / pairs : 0
}

const geneSpreadOf = (genomes: Genome[]): number =>
  GENE_KEYS.reduce((sum, key) => sum + spread(genomes.map((g) => g.genes[key])), 0) /
  GENE_KEYS.length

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
    .map((g) => contrast(bodyColour(g.palette), deriveAnatomy(g).patternColor))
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

  const partCount = (g: Genome) =>
    [g.horns.count, g.ears.count, g.antennae.count, g.spines.count, g.furTufts, g.scales].filter(
      Boolean
    ).length
  const parts: WildVariety['parts'] = {}
  for (const archetype of new Set(genomes.map((g) => g.archetype))) {
    const counts = genomes.filter((g) => g.archetype === archetype).map(partCount)
    parts[archetype] = {
      average: counts.reduce((a, b) => a + b, 0) / counts.length,
      none: counts.filter((c) => c === 0).length / counts.length,
    }
  }

  const individualSpread = {} as Record<StretchedGene, number>
  for (const gene of Object.keys(GENE_STRETCH) as StretchedGene[]) {
    const values = genomes.map((g) => g.genes[gene]).sort((a, b) => a - b)
    const p10 = values[Math.floor(values.length * 0.1)]
    const p90 = values[Math.floor(values.length * 0.9)]
    individualSpread[gene] = stretch(gene, p90) / stretch(gene, p10) - 1
  }

  return {
    count,
    archetypes: share(genomes.map((g) => g.archetype)),
    plans: share(genomes.map((g) => g.bodyPlan)),
    torsos: share(genomes.map((g) => g.torsoShape)),
    patterns: share(genomes.map((g) => g.pattern)),
    sizes: share(genomes.map((g) => g.size)),
    species: namesBySpecies.size,
    nameClashes: clashing.length / namesBySpecies.size,
    hueBins,
    geneSpread: geneSpreadOf(genomes),
    patternContrast: contrasts[Math.floor(contrasts.length / 2)] ?? 0,
    faintPatterns: contrasts.filter((c) => c < 1.5).length / Math.max(1, contrasts.length),
    plain: plain.length / count,
    individualSpread,
    parts,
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
    `  torsos:     ${shares(wild.torsos)}`,
    `  patterns:   ${shares(wild.patterns)}`,
    `  sizes:      ${shares(wild.sizes)}`,
    `  species: ${wild.species}, sharing a name with another species: ${pct(wild.nameClashes)}`,
    `  body colour by twelfths of the wheel: ${wild.hueBins.map(pct).join(' ')}`,
    `  gene spread: ${wild.geneSpread.toFixed(3)}`,
    `  pattern contrast (median): ${wild.patternContrast.toFixed(2)}, faint: ${pct(wild.faintPatterns)}`,
    `  plain (solid, no optional parts): ${pct(wild.plain)}`,
    `  optional parts per creature (none): ${Object.entries(wild.parts)
      .map(([a, p]) => `${a} ${p.average.toFixed(1)} (${pct(p.none)})`)
      .join(', ')}`,
    `  one species, 90th vs 10th percentile: ${Object.entries(wild.individualSpread)
      .map(([gene, v]) => `${gene} +${pct(v)}`)
      .join(', ')}`,
    'Bred lines (20 creatures, no new blood)',
    ...drift.map(
      (d) =>
        `  after ${d.generations} generations: gene spread kept ${pct(d.geneSpreadKept)}, colour spread kept ${pct(d.hueSpreadKept)}, species kept ${pct(d.speciesKept)}`
    ),
  ].join('\n')
}
