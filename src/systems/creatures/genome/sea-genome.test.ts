import { describe, expect, it } from 'vitest'
import { crossover, gainTrait, mutate } from './breed'
import { generateGenome, generateSeaGenome } from './genome'
import { hashString } from './random'
import { SEA_PLAN_IDS } from './sea-plans'
import { generateSpeciesName } from './species-name'
import { validateGenome } from './validate'

const SEEDS = Array.from({ length: 60 }, (_, i) => i)
const print = (from: number) => {
  let text = ''
  for (let seed = from; seed < from + 1000; seed++) {
    const genome = generateGenome(seed)
    text += JSON.stringify(genome) + generateSpeciesName(genome)
  }
  return hashString(text)
}

describe('sea creatures', () => {
  it('left every creature from before they existed exactly as it was', () => {
    // Taken from the game before the sea plans were added. If this fails, every wild creature,
    // species name and shared seed has changed for everyone.
    expect([0, 1000, 2000, 500000].map(print)).toEqual([
      3575007866, 1097474911, 4000673423, 407740396,
    ])
    let bred = ''
    for (let i = 0; i < 500; i++) {
      const child = crossover(generateGenome(i), generateGenome(i + 7000), i)
      bred += JSON.stringify(child)
      bred += JSON.stringify(mutate(child, 0.4, i)) + JSON.stringify(gainTrait(child, i))
    }
    expect(hashString(bred)).toBe(3545975774)
  })

  it('are never picked by chance', () => {
    const sea = new Set<string>(SEA_PLAN_IDS)
    for (let seed = 0; seed < 5000; seed++) {
      expect(sea.has(generateGenome(seed).bodyPlan)).toBe(false)
    }
  })

  it.each(SEA_PLAN_IDS)('%s: valid, repeatable and safe to save', (plan) => {
    for (const seed of SEEDS) {
      const genome = generateSeaGenome(seed, plan)
      expect(genome.bodyPlan).toBe(plan)
      expect(genome.archetype).toBe('aquatic')
      expect(validateGenome(genome)).toEqual([])
      expect(generateSeaGenome(seed, plan)).toEqual(genome)
      expect(JSON.parse(JSON.stringify(genome))).toEqual(genome)
      expect(generateSpeciesName(genome)).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+$/)
    }
  })

  it('breed with each other and with land creatures, and mutate, inside the rules', () => {
    for (const seed of SEEDS) {
      const a = generateSeaGenome(seed, SEA_PLAN_IDS[seed % SEA_PLAN_IDS.length])
      const b = generateSeaGenome(seed + 1, SEA_PLAN_IDS[(seed * 5 + 1) % SEA_PLAN_IDS.length])
      for (const other of [b, generateGenome(seed)]) {
        const child = crossover(a, other, seed)
        expect(validateGenome(child)).toEqual([])
        expect(validateGenome(mutate(child, 0.4, seed))).toEqual([])
        expect(validateGenome(gainTrait(child, seed).genome)).toEqual([])
      }
    }
  })
})
