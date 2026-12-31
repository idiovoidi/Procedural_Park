/**
 * Map definitions and wild founders (GDD 10.1)
 * Each expedition map has a seed and a species lean, so the same map always holds the same
 * founders, and a shared seed reproduces them for friends.
 */

import { GAME_CONFIG } from '@core/constants'
import {
  createSeededRandom,
  type Genome,
  generateGenome,
  generateSeaGenome,
  hashSeed,
  SEA_PLAN_IDS,
} from '@systems/creatures/genome'

type CreatureArchetype = Genome['archetype']

export interface MapDef {
  id: string
  name: string
  description: string
  biome: string
  seed: number
  wildCount: number
  archetypeLean: Readonly<Record<CreatureArchetype, number>>
  rarityBonus: number
  /** The place's own colouring, which its founders share. */
  coat?: { hue: number; saturation: number; lightness: number; share: number }
  /** Under water, where the sea creatures live. */
  sea?: boolean
  /** Picks its founders, where the seed of the land gives a poor mix. */
  founders?: number
  /** `tier` is the park tier id (`GAME_CONFIG.PARK_TIERS`) the map opens at. */
  unlock: { coins: number; ownedSpecies: number; tier: string }
}

export const EXPEDITION_MAPS: readonly MapDef[] = GAME_CONFIG.MAPS.EXPEDITIONS as readonly MapDef[]

export const HUB_ID: string = GAME_CONFIG.MAPS.HUB_ID

export function getMapDef(id: string): MapDef | undefined {
  return EXPEDITION_MAPS.find((m) => m.id === id)
}

/** Candidate genomes tried per founder before giving up on the lean. */
const MAX_ATTEMPTS = 40

/**
 * Founder number `index` of a map. Deterministic: each founder has its own seed, so adding or
 * removing one never reshuffles the rest. Candidates whose archetype the map rarely holds are
 * skipped, then the map's rarity bonus is applied.
 */
export function generateWildForMap(map: MapDef, index: number): Genome {
  const base = hashSeed(map.founders ?? map.seed, index)
  const rand = createSeededRandom(hashSeed(base, 0x6c65616e))
  // In the sea three founders in four are sea creatures, every kind in turn, and the rest are fish
  const fish = !map.sea || index % 4 === 3
  let genome = fish
    ? generateGenome(hashSeed(base, 0))
    : generateSeaGenome(
        hashSeed(base, 0),
        SEA_PLAN_IDS[(index - (index >> 2)) % SEA_PLAN_IDS.length]
      )
  for (let attempt = 0; fish && attempt < MAX_ATTEMPTS; attempt++) {
    const candidate = generateGenome(hashSeed(base, attempt))
    genome = candidate
    if (map.sea ? isFish(candidate) : rand() < (map.archetypeLean[candidate.archetype] ?? 0)) break
  }
  const rarity = Math.min(1, genome.rarity + map.rarityBonus)
  return {
    ...genome,
    rarity,
    palette: map.coat ? wearCoat(genome.palette, map.coat) : genome.palette,
    // The same rule `crossover` uses, so very rare founders glow.
    genes: { ...genome.genes, glow: Math.max(0, (rarity - 0.75) / 0.25) },
  }
}

const isFish = (g: Genome) => g.archetype === 'aquatic' && g.locomotion === 'swim'

/** Draw a creature's main colours toward its homeland's; its markings keep their own hue. */
function wearCoat(
  palette: Genome['palette'],
  { hue, saturation, lightness, share }: NonNullable<MapDef['coat']>
): Genome['palette'] {
  // The short way round the colour wheel
  const turn = ((((hue - palette.baseHue + 0.5) % 1) + 1) % 1) - 0.5
  return {
    ...palette,
    baseHue: (palette.baseHue + turn * share + 1) % 1,
    saturation: palette.saturation + (saturation - palette.saturation) * share,
    lightness: palette.lightness + (lightness - palette.lightness) * share,
  }
}

export function generateWildPopulation(map: MapDef): Genome[] {
  return Array.from({ length: map.wildCount }, (_, i) => generateWildForMap(map, i))
}
