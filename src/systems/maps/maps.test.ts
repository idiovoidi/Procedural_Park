import { describe, expect, it } from 'vitest'
import { GAME_CONFIG } from '../../core/constants'
import { requiresNight } from '../capture'
import { SEA_PLAN_IDS } from '../creatures/genome'
import { MapManager } from './MapManager'
import {
  EXPEDITION_MAPS,
  generateWildForMap,
  generateWildPopulation,
  getMapDef,
  HUB_ID,
} from './maps'

const wallet = (coins: number) => {
  let balance = coins
  return {
    canAfford: (n: number) => balance >= n,
    removeMoney: (n: number) => {
      if (balance < n) return false
      balance -= n
      return true
    },
    balance: () => balance,
  }
}

describe('map definitions', () => {
  it('have unique ids, seeds and a hub that is not an expedition', () => {
    const ids = EXPEDITION_MAPS.map((m) => m.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(new Set(EXPEDITION_MAPS.map((m) => m.seed)).size).toBe(ids.length)
    expect(ids).not.toContain(HUB_ID)
    expect(HUB_ID).toBe(GAME_CONFIG.MAPS.HUB_ID)
  })

  it('get harder to reach as they get richer', () => {
    const costs = EXPEDITION_MAPS.map((m) => m.unlock.coins)
    expect(costs).toEqual([...costs].sort((a, b) => a - b))
    const bonus = EXPEDITION_MAPS.map((m) => m.rarityBonus)
    expect(bonus).toEqual([...bonus].sort((a, b) => a - b))
  })
})

describe('wild founders', () => {
  it('are deterministic per map and index, and differ between maps', () => {
    const [a, b] = EXPEDITION_MAPS
    expect(generateWildForMap(a, 3)).toEqual(generateWildForMap(a, 3))
    expect(generateWildForMap(a, 3)).not.toEqual(generateWildForMap(b, 3))
    expect(generateWildPopulation(a)).toHaveLength(a.wildCount)
  })

  it('lean toward the archetype the map is known for', () => {
    for (const map of EXPEDITION_MAPS) {
      const counts: Record<string, number> = {}
      for (const g of generateWildPopulation(map))
        counts[g.archetype] = (counts[g.archetype] ?? 0) + 1
      const top = Object.entries(map.archetypeLean).sort((x, y) => y[1] - x[1])[0][0]
      const mostCommon = Object.entries(counts).sort((x, y) => y[1] - x[1])[0][0]
      // The strongest-leaning archetype is among the two most common on the map.
      const ranked = Object.entries(counts)
        .sort((x, y) => y[1] - x[1])
        .map(([k]) => k)
      expect(ranked.slice(0, 2)).toContain(top)
      expect(mostCommon).toBeTruthy()
    }
  })

  it('wear the colours of a homeland that has its own, which breeding can pass on', () => {
    const near = (a: number, b: number) => Math.abs(((((a - b + 0.5) % 1) + 1) % 1) - 0.5)
    for (const map of EXPEDITION_MAPS) {
      if (!map.coat) continue
      const { coat } = map
      const plain = generateWildPopulation({ ...map, coat: undefined })
      const coated = generateWildPopulation(map)
      coated.forEach((g, i) => {
        expect(near(g.palette.baseHue, coat.hue)).toBeLessThanOrEqual(
          near(plain[i].palette.baseHue, coat.hue) + 1e-6
        )
        expect(g.palette.baseHue).toBeGreaterThanOrEqual(0)
        expect(g.palette.baseHue).toBeLessThan(1)
        // Only the coat changes: same body, same rarity
        expect({ ...g, palette: null }).toEqual({ ...plain[i], palette: null })
      })
    }
  })

  it('are rarer on richer maps and glow when rare enough', () => {
    const avg = (id: string) => {
      const pop = generateWildPopulation(getMapDef(id) as never)
      return pop.reduce((s, g) => s + g.rarity, 0) / pop.length
    }
    expect(avg('glimmer-caves')).toBeGreaterThan(avg('greenwood'))
    for (const g of generateWildPopulation(EXPEDITION_MAPS[2])) {
      expect(g.rarity).toBeLessThanOrEqual(1)
      expect(g.genes.glow > 0).toBe(g.rarity > 0.75)
    }
  })
})

describe('map manager', () => {
  const free = EXPEDITION_MAPS[0]
  const paid = EXPEDITION_MAPS[1]

  it('starts at the hub, with only the hub open', () => {
    const m = new MapManager()
    expect(m.isAtHub()).toBe(true)
    expect(m.isUnlocked(HUB_ID)).toBe(true)
    expect(m.isUnlocked(free.id)).toBe(false)
    expect(m.travel(free.id)).toBe(false)
  })

  it('unlocks for coins and codex species, charging only on success', () => {
    const m = new MapManager()
    const w = wallet(paid.unlock.coins)
    expect(m.unlock(paid.id, w, { ownedSpecies: paid.unlock.ownedSpecies - 1 }).ok).toBe(false)
    expect(w.balance()).toBe(paid.unlock.coins)
    const poor = wallet(paid.unlock.coins - 1)
    expect(m.unlock(paid.id, poor, { ownedSpecies: 99 }).ok).toBe(false)
    expect(poor.balance()).toBe(paid.unlock.coins - 1)

    expect(m.unlock(paid.id, w, { ownedSpecies: paid.unlock.ownedSpecies }).ok).toBe(true)
    expect(w.balance()).toBe(0)
    expect(m.isUnlocked(paid.id)).toBe(true)
    expect(m.unlock(paid.id, w, { ownedSpecies: 99 }).ok).toBe(false) // already unlocked
    expect(m.unlock('nowhere', w, { ownedSpecies: 99 }).ok).toBe(false)
  })

  it('opens each map only at its park tier, and keeps a map an old save already unlocked', () => {
    const tierOf = (id: string) => GAME_CONFIG.PARK_TIERS.findIndex((t) => t.id === id)
    const keeper = tierOf('keeper')
    const saltmarsh = getMapDef('saltmarsh')
    const caves = getMapDef('glimmer-caves')
    expect(free.unlock.tier).toBe('settler')
    expect(saltmarsh?.unlock.tier).toBe('keeper')
    expect(caves?.unlock.tier).toBe('curator')

    const m = new MapManager()
    const w = wallet(10_000)
    expect(m.unlock(free.id, w, { ownedSpecies: 0, tier: 0 }).ok).toBe(true)
    expect(m.unlock('saltmarsh', w, { ownedSpecies: 99, tier: keeper - 1 })).toEqual({
      ok: false,
      reason: 'Opens at the Keeper park tier',
    })
    expect(w.balance()).toBe(10_000)
    expect(m.unlock('saltmarsh', w, { ownedSpecies: 99, tier: keeper }).ok).toBe(true)
    expect(m.unlock('glimmer-caves', w, { ownedSpecies: 99, tier: keeper }).ok).toBe(false)

    // A save that unlocked the caves before tiers gated them can still travel there.
    const old = new MapManager()
    expect(old.restore({ version: 1, unlocked: ['glimmer-caves'] })).toBe(true)
    expect(old.travel('glimmer-caves')).toBe(true)
  })

  it('lists what a locked map asks for, ticked off as it is met', () => {
    const m = new MapManager()
    const steps = m.getUnlockSteps('cinderlands', wallet(8000), { ownedSpecies: 5, tier: 1 })
    expect(steps.map((s) => s.done)).toEqual([false, false, true])
    expect(steps[1].label).toContain('5 so far')
    expect(m.getUnlockSteps('greenwood', wallet(0), { ownedSpecies: 0, tier: 0 })).toEqual([])
    m.unlock('greenwood', wallet(0), { ownedSpecies: 0, tier: 0 })
    expect(m.getUnlockSteps('greenwood', wallet(0), { ownedSpecies: 0, tier: 0 })).toEqual([])
    expect(m.getUnlockSteps('nowhere', wallet(0), { ownedSpecies: 0 })).toEqual([])
  })

  it('travels out and back, telling listeners', () => {
    const m = new MapManager()
    m.unlock(free.id, wallet(0), { ownedSpecies: 0 })
    const trips: Array<[string, string]> = []
    m.onTravel((to, from) => trips.push([to, from]))
    expect(m.travel(free.id)).toBe(true)
    expect(m.getCurrentDef()?.id).toBe(free.id)
    expect(m.travel(free.id)).toBe(false) // already there
    expect(m.travel(HUB_ID)).toBe(true)
    expect(trips).toEqual([
      [free.id, HUB_ID],
      [HUB_ID, free.id],
    ])
  })

  it('limits how many founders fit in the crates on a trip, and resets on travel', () => {
    const m = new MapManager()
    m.unlock(free.id, wallet(0), { ownedSpecies: 0 })
    // No limit at the hub.
    for (let i = 0; i < 10; i++) {
      expect(m.canCrate()).toBe(true)
      m.recordCrate()
    }
    expect(m.getTripCrates()).toBe(0)

    m.travel(free.id)
    for (let i = 0; i < GAME_CONFIG.MAPS.CRATE_CARRY_CAPACITY; i++) {
      expect(m.canCrate()).toBe(true)
      m.recordCrate()
    }
    expect(m.canCrate()).toBe(false)

    m.travel(HUB_ID)
    m.travel(free.id)
    expect(m.canCrate()).toBe(true)
    expect(m.getTripCrates()).toBe(0)
  })

  it('saves what is unlocked, always restarts at the hub, and ignores bad data', () => {
    const m = new MapManager()
    m.unlock(free.id, wallet(0), { ownedSpecies: 0 })
    m.travel(free.id)
    const snap = JSON.parse(JSON.stringify(m.serialize()))
    expect(snap.current).toBe(HUB_ID)

    const other = new MapManager()
    expect(other.restore(snap)).toBe(true)
    expect(other.isUnlocked(free.id)).toBe(true)
    expect(other.isAtHub()).toBe(true)

    expect(other.restore(null)).toBe(false)
    expect(other.restore({ version: 1, unlocked: ['bogus', 5, free.id] })).toBe(true)
    expect(other.isUnlocked('bogus')).toBe(false)
    expect(other.isUnlocked(free.id)).toBe(true)
  })
})

describe('elusive founders', () => {
  it('are more common on richer maps', () => {
    const elusive = (id: string) =>
      generateWildPopulation(getMapDef(id) as never).filter(requiresNight).length
    expect(elusive('glimmer-caves')).toBeGreaterThan(elusive('greenwood'))
    expect(elusive('glimmer-caves')).toBeGreaterThan(0)
  })
})

describe('what an expedition is worth', () => {
  it('each richer map holds at least as many legendary founders, and Glimmer Caves far more', () => {
    const legendary = (id: string) =>
      generateWildPopulation(getMapDef(id) as never).filter((g) => g.rarity >= 0.92).length
    expect(legendary('saltmarsh')).toBeGreaterThanOrEqual(legendary('greenwood'))
    expect(legendary('glimmer-caves')).toBeGreaterThan(legendary('saltmarsh') + 3)
    // The Cinderlands are the last to open, and their card promises the most
    for (const { id } of EXPEDITION_MAPS) {
      if (id !== 'cinderlands') expect(legendary('cinderlands')).toBeGreaterThan(legendary(id))
    }
  })

  it('fills the sea with every kind of sea creature and fish, and keeps them out of other maps', () => {
    const plans = (id: string) =>
      generateWildPopulation(getMapDef(id) as never).map((g) => g.bodyPlan as string)
    const sea = new Set<string>(SEA_PLAN_IDS)
    const lives = plans('coraldeep')
    for (const plan of sea) {
      expect(lives.filter((p) => p === plan).length, plan).toBeGreaterThanOrEqual(3)
    }
    expect(lives.filter((p) => !sea.has(p)).length).toBeGreaterThan(8)
    for (const { id } of EXPEDITION_MAPS) {
      if (id !== 'coraldeep')
        expect(
          plans(id).some((p) => sea.has(p)),
          id
        ).toBe(false)
    }
  })

  it('serves each map the archetype that contracts will ask for', () => {
    const top = (id: string) => {
      const counts: Record<string, number> = {}
      for (const g of generateWildPopulation(getMapDef(id) as never)) {
        counts[g.archetype] = (counts[g.archetype] ?? 0) + 1
      }
      return Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0]
    }
    expect(top('greenwood')).toBe('terrestrial')
    expect(top('saltmarsh')).toBe('aquatic')
    expect(['crystalline', 'ethereal']).toContain(top('glimmer-caves'))
    expect(top('frostveil')).toBe('crystalline')
    expect(top('cloudreach')).toBe('aerial')
    expect(top('coraldeep')).toBe('aquatic')
    // The card at the globe says no other world is led by fliers
    for (const { id } of EXPEDITION_MAPS)
      if (id !== 'cloudreach') expect(top(id)).not.toBe('aerial')
  })
})
