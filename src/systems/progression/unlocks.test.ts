import { describe, expect, it } from 'vitest'
import { GAME_CONFIG } from '../../core/constants'
import {
  featureTierIndex,
  isFeatureUnlocked,
  tierIndexOf,
  tierLockReason,
  unlocksAt,
  unlocksBetween,
} from './unlocks'

const [SETTLER, KEEPER, CURATOR, DIRECTOR, LEGEND] = [0, 1, 2, 3, 4]

describe('tier unlocks', () => {
  it('find tier indexes by id, treating an unknown id as the first tier', () => {
    expect(GAME_CONFIG.PARK_TIERS.map((t) => tierIndexOf(t.id))).toEqual([0, 1, 2, 3, 4])
    expect(tierIndexOf('nope')).toBe(0)
  })

  it('open each feature at its tier and not before', () => {
    expect(featureTierIndex('keepers')).toBe(KEEPER)
    expect(featureTierIndex('silo')).toBe(CURATOR)
    expect(featureTierIndex('valve')).toBe(CURATOR)
    expect(featureTierIndex('assistant')).toBe(DIRECTOR)
    expect(featureTierIndex('groomers')).toBe(CURATOR)
    expect(featureTierIndex('vets')).toBe(DIRECTOR)
    expect(featureTierIndex('contractSlot')).toBe(LEGEND)

    expect(isFeatureUnlocked('keepers', SETTLER)).toBe(false)
    expect(isFeatureUnlocked('keepers', KEEPER)).toBe(true)
    expect(tierLockReason('valve', KEEPER)).toBe('Opens at the Curator park tier')
    expect(tierLockReason('valve', CURATOR)).toBeNull()
    expect(tierLockReason('assistant', LEGEND)).toBeNull()
  })

  it('give every tier above Settler something new, maps first', () => {
    expect(unlocksAt(SETTLER)).toEqual([])
    expect(unlocksAt(KEEPER)).toEqual([
      'The Saltmarsh map',
      'The Cloudreach map',
      'The Kinlands map',
      'Keepers for your pens',
    ])
    expect(unlocksAt(CURATOR)).toEqual([
      'The Glimmer Caves map',
      'Groomers',
      'Resource silos',
      'Auto-sell valves',
    ])
    for (const i of [KEEPER, CURATOR, DIRECTOR, LEGEND])
      expect(unlocksAt(i).length).toBeGreaterThan(0)
  })

  it('list everything opened by a jump of more than one tier, in order', () => {
    expect(unlocksBetween(SETTLER, CURATOR)).toEqual([...unlocksAt(KEEPER), ...unlocksAt(CURATOR)])
    expect(unlocksBetween(CURATOR, CURATOR)).toEqual([])
  })
})
