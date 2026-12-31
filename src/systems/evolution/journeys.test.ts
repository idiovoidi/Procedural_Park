import { describe, expect, it } from 'vitest'
import { Evolution, type Trek } from './Evolution'
import { around, has, stretches, wayTo } from './journeys'
import { NEIGHBOURS, SITES } from './layout'
import { loadWorld, saveWorld } from './snapshot'

function worldAfter(seasons: number, seed = 7707): Evolution {
  const world = Evolution.begin(seed)
  for (let i = 0; i < seasons; i++) world.step()
  return world
}

/** Step until something holds, or give up. */
function until(world: Evolution, holds: () => boolean, limit = 400): void {
  for (let i = 0; i < limit && !holds(); i++) world.step()
  expect(holds()).toBe(true)
}

const far = (trek: Trek) => trek.why !== 'room' && trek.route.length > 2
const regionOf = (site: number) => SITES[site].region

describe('ways', () => {
  it('lead from every site to every other by short hops', () => {
    for (const a of SITES) {
      for (const b of SITES) {
        const way = wayTo(a.id, b.id)
        expect(way[0]).toBe(a.id)
        expect(way[way.length - 1]).toBe(b.id)
        for (let i = 1; i < way.length; i++) expect(NEIGHBOURS[way[i - 1]]).toContain(way[i])
      }
    }
  })

  it('know what lies within so many hops', () => {
    const near = around(0, 2)
    for (const { id } of SITES) expect(has(near, id)).toBe(stretches(0, id) <= 2)
  })
})

describe('migration', () => {
  it('moves groups to other regions, some of whom settle and some of whom do not', () => {
    const { state } = worldAfter(700)
    const over = state.journeys.filter((j) => j.fate !== 'walking')
    expect(over.length).toBeGreaterThan(8)
    for (const j of over) {
      const home = regionOf(j.route[0]) === regionOf(j.route[j.route.length - 1])
      if (j.fate === 'settled' || j.fate === 'joined') expect(home).toBe(false)
      if (j.fate === 'back') expect(home).toBe(true)
      expect(j.ended).toBeGreaterThan(j.set)
      expect(j.came).toBeLessThanOrEqual(j.went)
      if (j.fate === 'lost') expect(j.came).toBe(0)
    }
    expect(over.some((j) => j.fate === 'settled')).toBe(true)
  })

  it('walks one hop a season, and has everyone in one place at a time', () => {
    const world = worldAfter(60)
    let checked = 0
    for (let i = 0; i < 400; i++) {
      const before = new Map(world.state.treks.map((t) => [t.id, t.leg]))
      world.step()
      const seeds = world.groups().flatMap((g) => g.members.map((m) => m.seed))
      expect(new Set(seeds).size).toBe(seeds.length)
      for (const trek of world.state.treks) {
        const was = before.get(trek.id)
        if (was === undefined) continue
        expect(trek.leg).toBe(was + 1)
        checked++
      }
    }
    expect(checked).toBeGreaterThan(5)
  })

  it('splits a kind in two: descendants of those who moved become a kind of their own', () => {
    const worlds = [7707, 11, 12].map((seed) => worldAfter(700, seed))
    const became = worlds.flatMap((w) => w.state.journeys.filter((j) => j.became >= 0))
    expect(became.length).toBeGreaterThan(0)
  })

  it('only goes to places patrols have seen', () => {
    const world = worldAfter(100)
    for (let i = 0; i < 300; i++) {
      const homes = new Map(world.state.camps.map((c) => [c.site, c.known]))
      world.step()
      for (const trek of world.state.treks) {
        if (trek.leg > 0) continue
        const known = homes.get(trek.route[0])
        if (known !== undefined) expect(trek.known).toBeGreaterThanOrEqual(known)
        expect(has(trek.known, trek.route[trek.route.length - 1])).toBe(true)
      }
    }
  })

  it('makes a frightened camp leave', () => {
    const world = worldAfter(200)
    const camp = [...world.state.camps].sort((a, b) => b.members.length - a.members.length)[0]
    const seeds = new Set(camp.members.map((m) => m.seed))
    let left = false
    for (let i = 0; i < 40 && !left; i++) {
      const someone = camp.members[0]
      if (!someone) break
      world.frighten(someone.seed, 1)
      world.step()
      left = world.state.treks.some(
        (t) => t.why === 'danger' && t.members.some((m) => seeds.has(m.seed))
      )
      for (const m of camp.members) seeds.add(m.seed)
    }
    expect(left).toBe(true)
  })

  it('lives on when a whole camp and a whole travelling group are killed', () => {
    const world = worldAfter(200)
    until(world, () => world.state.treks.some(far))
    const trek = world.state.treks.find(far) as Trek
    const camp = world.state.camps[0]
    for (const { seed } of [...camp.members, ...trek.members]) {
      world.frighten(seed, 1)
      expect(world.take(seed)).toBe(true)
    }
    expect(loadWorld(JSON.parse(JSON.stringify(saveWorld(world))))).not.toBeNull()
    for (let i = 0; i < 20; i++) world.step()
    expect(world.state.camps.some((c) => c.id === camp.id)).toBe(false)
    expect(world.state.journeys.find((j) => j.id === trek.id)?.fate).toBe('lost')
    expect(world.population()).toBeGreaterThan(0)
  })

  it('remembers camps that were left, until someone settles there again', () => {
    const { state } = worldAfter(500)
    const taken = new Set(state.camps.map((c) => c.site))
    expect(state.ruins.length).toBeGreaterThan(0)
    for (const ruin of state.ruins) {
      expect(taken.has(ruin.site)).toBe(false)
      expect(ruin.left).toBeGreaterThanOrEqual(ruin.founded)
      expect(state.kinds.some((k) => k.id === ruin.kind)).toBe(true)
    }
  })
})

describe('saving on the way', () => {
  it('goes on exactly as it was with a group between two regions', () => {
    const world = worldAfter(200)
    until(world, () => world.state.treks.some(far))
    const again = loadWorld(JSON.parse(JSON.stringify(saveWorld(world))))
    expect(again).not.toBeNull()
    if (!again) return
    for (let i = 0; i < 60; i++) {
      world.step()
      again.step()
    }
    expect(saveWorld(again)).toEqual(saveWorld(world))
  })

  it('opens a world saved before anyone could migrate', () => {
    const old = JSON.parse(JSON.stringify(saveWorld(worldAfter(200))))
    for (const key of ['treks', 'journeys', 'ruins']) delete old[key]
    for (const camp of old.camps) {
      for (const key of ['known', 'fear', 'sent', 'journey', 'patrol']) delete camp[key]
    }
    const world = loadWorld(old)
    expect(world).not.toBeNull()
    if (!world) return
    for (let i = 0; i < 300; i++) world.step()
    expect(world.population()).toBeGreaterThan(10)
    expect(world.state.journeys.length).toBeGreaterThan(0)
  })

  it('leaves out a group on a way that leads nowhere, and keeps the world', () => {
    const world = worldAfter(200)
    until(world, () => world.state.treks.some(far))
    const good = JSON.stringify(saveWorld(world))
    const at = world.state.treks.findIndex(far)
    const { id } = world.state.treks[at]
    for (const spoil of [{ route: [0, 9999] }, { leg: 99 }, { kind: -5 }, { route: 'x' }]) {
      const bad = JSON.parse(good)
      Object.assign(bad.treks[at], spoil)
      const back = loadWorld(bad) as Evolution
      expect(back.state.treks.length).toBe(world.state.treks.length - 1)
      expect(back.state.camps.length).toBe(world.state.camps.length)
      expect(back.state.journeys.find((j) => j.id === id)?.fate).toBe('lost')
      for (let i = 0; i < 30; i++) back.step()
    }
  })

  it('keeps a world whose list of journeys got spoiled', () => {
    const save = JSON.parse(JSON.stringify(saveWorld(worldAfter(400))))
    save.journeys[0][2] = 'whim'
    save.journeys[1][3] = [0, 9999]
    save.ruins[0].site = 9999
    const back = loadWorld(save) as Evolution
    expect(back.state.journeys.length).toBe(save.journeys.length - 2)
    expect(back.state.ruins.length).toBe(save.ruins.length - 1)
  })
})
