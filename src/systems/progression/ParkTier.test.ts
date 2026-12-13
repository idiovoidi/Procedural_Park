import { describe, expect, it } from 'vitest'
import { PARK_TIERS, ParkTierTracker, parkTierHint, tierFor, tierProgress } from './ParkTier'

const at = (i: number) => {
  const t = PARK_TIERS[i]
  return { netWorth: t.netWorth, species: t.species, pens: t.pens }
}

describe('tierFor', () => {
  it('starts every park as a Settler', () => {
    expect(PARK_TIERS[tierFor({ netWorth: 0, species: 0, pens: 0 })].id).toBe('settler')
  })

  it('reaches each tier exactly at its thresholds', () => {
    for (let i = 1; i < PARK_TIERS.length; i++) {
      expect(tierFor(at(i))).toBe(i)
    }
  })

  it('needs every threshold of a tier, not just one', () => {
    for (let i = 1; i < PARK_TIERS.length; i++) {
      const s = at(i)
      expect(tierFor({ ...s, netWorth: s.netWorth - 1 })).toBe(i - 1)
      expect(tierFor({ ...s, species: s.species - 1 })).toBe(i - 1)
      expect(tierFor({ ...s, pens: s.pens - 1 })).toBe(i - 1)
    }
  })

  it('climbs in order: a rich park with one pen stays a Settler', () => {
    expect(tierFor({ netWorth: 1e9, species: 999, pens: 1 })).toBe(0)
  })

  it('has thresholds that rise from tier to tier', () => {
    for (let i = 1; i < PARK_TIERS.length; i++) {
      expect(PARK_TIERS[i].netWorth).toBeGreaterThan(PARK_TIERS[i - 1].netWorth)
      expect(PARK_TIERS[i].species).toBeGreaterThan(PARK_TIERS[i - 1].species)
      expect(PARK_TIERS[i].pens).toBeGreaterThan(PARK_TIERS[i - 1].pens)
    }
  })
})

describe('ParkTierTracker', () => {
  it('rises, tells listeners once, and never drops', () => {
    const t = new ParkTierTracker()
    const heard: string[] = []
    t.onChange((tier, previous) => heard.push(`${previous.id}>${tier.id}`))

    expect(t.update(at(0))).toBeNull()
    expect(t.update(at(2))?.id).toBe('curator')
    expect(t.update(at(2))).toBeNull() // no change, no news
    expect(t.update({ netWorth: 0, species: 0, pens: 0 })).toBeNull() // sold everything
    expect(t.getTier().id).toBe('curator')
    expect(heard).toEqual(['settler>curator'])
    expect(t.getNext()?.id).toBe('director')
  })

  it('stops telling a listener once it unsubscribes', () => {
    const t = new ParkTierTracker()
    let calls = 0
    const off = t.onChange(() => calls++)
    off()
    t.update(at(1))
    expect(calls).toBe(0)
  })

  it('round-trips through a save', () => {
    const a = new ParkTierTracker()
    a.update(at(3))
    const b = new ParkTierTracker()
    expect(b.restore(JSON.parse(JSON.stringify(a.serialize())))).toBe(true)
    expect(b.getTier().id).toBe('director')
  })

  it('refuses bad saved data and keeps its tier', () => {
    const t = new ParkTierTracker()
    t.update(at(1))
    for (const bad of [
      null,
      'keeper',
      { version: 2, reached: 1 },
      { version: 1, reached: -1 },
      { version: 1, reached: 99 },
      { version: 1, reached: 1.5 },
      { version: 1 },
    ]) {
      expect(t.restore(bad)).toBe(false)
    }
    expect(t.getTier().id).toBe('keeper')
  })

  it('goes back to Settler for a new game', () => {
    const t = new ParkTierTracker()
    t.update(at(4))
    t.reset()
    expect(t.getTier().id).toBe('settler')
    expect(t.getNext()?.id).toBe('keeper')
  })
})

describe('parkTierHint', () => {
  it('says what the next tier needs', () => {
    expect(parkTierHint(PARK_TIERS[1])).toBe(
      `Next: Keeper at ${PARK_TIERS[1].netWorth.toLocaleString('en-US')} net worth, ${PARK_TIERS[1].species} species and ${PARK_TIERS[1].pens} pens. Click for progress.`
    )
    expect(parkTierHint(null)).toContain('top')
  })
})

describe('tierProgress', () => {
  it('sets the park against each threshold of the next tier', () => {
    const p = tierProgress({ netWorth: 900.7, species: 5, pens: 1 }, 0)
    expect(p.tier.id).toBe('settler')
    expect(p.next?.id).toBe('keeper')
    expect(p.rows).toEqual([
      { label: 'Net worth', have: 900, need: PARK_TIERS[1].netWorth },
      { label: 'Species owned', have: 5, need: PARK_TIERS[1].species },
      { label: 'Pens built', have: 1, need: PARK_TIERS[1].pens },
    ])
  })

  it('goes by the tier reached, not by what the park would earn now', () => {
    // Reached Director, then sold down: progress is still toward Legend.
    const p = tierProgress({ netWorth: 10, species: 1, pens: 1 }, 3)
    expect(p.tier.id).toBe('director')
    expect(p.next?.id).toBe('legend')
  })

  it('has nothing left to show at the top tier', () => {
    const p = tierProgress({ netWorth: 1e9, species: 999, pens: 99 }, PARK_TIERS.length - 1)
    expect(p.next).toBeNull()
    expect(p.rows).toEqual([])
  })
})
