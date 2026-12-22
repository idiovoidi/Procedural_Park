import { describe, expect, it } from 'vitest'
import { penLabel } from '../../systems/park'
import { type GuideState, nextStep } from './HudManager'
import { penProblems } from './ToolBeltManager'

const START: GuideState = {
  riding: true,
  atHub: true,
  foodPicked: false,
  pens: 0,
  owned: 0,
  troughs: 0,
  bins: 0,
}

describe('nextStep', () => {
  it('walks a new player from the train to their first creature', () => {
    expect(nextStep(START)).toContain('[C]')
    const walking = { ...START, riding: false }
    expect(nextStep(walking)).toContain('[J]')
    expect(nextStep({ ...walking, pens: 1 })).toContain('trough')
    expect(nextStep({ ...walking, pens: 1, troughs: 1 })).toContain('bin')
    const ready = { ...walking, pens: 1, troughs: 1, bins: 1 }
    expect(nextStep(ready)).toContain('[B]')
    expect(nextStep({ ...ready, foodPicked: true })).toContain('[F]')
  })

  it('goes quiet once the park is running, and on expeditions', () => {
    expect(nextStep({ ...START, pens: 1, troughs: 1, bins: 1, owned: 1 })).toBeNull()
    expect(nextStep({ ...START, riding: false, atHub: false })).toBeNull()
  })
})

describe('penProblems', () => {
  const fine = { score: 1, status: 'good' as const, detail: 'ok' }
  const good = {
    space: fine,
    water: fine,
    enclosure: fine,
    enrichment: fine,
    biome: fine,
    company: fine,
  }

  it('names each problem once, from the creature worst off', () => {
    const problems = penProblems([
      { ...good, water: { score: 0.5, status: 'bad', detail: '4 of 8 m²' } },
      { ...good, water: { score: 0.1, status: 'bad', detail: '1 of 10 m²' } },
    ])
    expect(problems).toEqual(['Not enough water: 1 of 10 m²'])
  })

  it('says when no ground suits, rather than 0%', () => {
    const biome = { score: 0, status: 'bad' as const, detail: '0% preferred ground' }
    expect(penProblems([{ ...good, biome }])).toEqual(['Wrong ground: none of it suits'])
  })

  it('has nothing to say about a pen that suits everyone', () => {
    expect(penProblems([good, good])).toEqual([])
  })
})

describe('penLabel', () => {
  it('reads as a name', () => {
    expect(penLabel('pen-3')).toBe('Pen 3')
  })
})
