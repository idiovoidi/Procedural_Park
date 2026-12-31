import { Arsenal } from '@systems/weapons/arsenal'
import { describe, expect, it } from 'vitest'
import { GAME_CONFIG } from '../../core/constants'
import { ArenaSystem } from '../arena'
import { BreedingSystem } from '../breeding'
import { CareSystem } from '../care'
import { Codex } from '../codex'
import { ContractBoard } from '../contracts'
import { generateGenome } from '../creatures/genome'
import { CurrencyManager } from '../currency'
import { SimClock } from '../economy'
import { FoodManager } from '../food'
import { shapesOverlap } from '../layout/footprint'
import { buildZoneFootprint, parkFootprints } from '../layout/park-sites'
import { MapManager } from '../maps'
import { MarketSystem } from '../market'
import { PenGrid } from '../park'
import { PhotoPay } from '../photo/PhotoPay'
import { ProductionSystem, ResourceInventory } from '../production'
import { ParkTierTracker } from '../progression'
import { Roster } from '../roster'
import { BreedersAssistant, StaffSystem } from '../staff'
import { Railway, trackFootprints } from '../track'
import {
  awayMinutes,
  capturePark,
  PARK_SAVE_VERSION,
  type ParkTargets,
  restorePark,
} from './ParkSave'

const E = GAME_CONFIG.ECONOMY
const CYCLE = E.FEED_CYCLE_TICKS

/** A complete set of ranch systems wired to the clock exactly as the game wires them. */
function newWorld(): ParkTargets & { advance: (seconds: number) => void } {
  const clock = new SimClock()
  const roster = new Roster()
  const grid = new PenGrid({ minX: 0, minZ: 0, maxX: 9, maxZ: 9 })
  const care = new CareSystem(roster, grid)
  const resources = new ResourceInventory()
  const production = new ProductionSystem(roster, grid, resources)
  const currency = new CurrencyManager(100)
  const market = new MarketSystem(roster, resources, currency)
  const food = new FoodManager()
  const contracts = new ContractBoard(roster, currency, 7)
  const maps = new MapManager()
  const arena = new ArenaSystem(roster, currency)
  const staff = new StaffSystem({
    roster,
    grid,
    care,
    production,
    wallet: currency,
    bag: food,
    prices: () => undefined,
  })
  clock.onTick((tick) => staff.tick(tick))
  const breeding = new BreedingSystem(roster, grid, currency, 1337)
  const codex = new Codex()
  roster.onChange((c) => {
    if (c.reason === 'added') codex.recordOwned(c.creature)
  })

  clock.onTick(() => roster.advanceTicks(1))
  clock.onTick((tick) => care.tick(tick))
  clock.onTick((tick) => production.tick(tick))
  clock.onTick(() => market.tick())
  clock.onTick((tick) => contracts.tick(tick))
  clock.onTick((tick) => breeding.tick(tick))
  const assistant = new BreedersAssistant({ roster, den: breeding, wallet: currency })
  clock.onTick((tick) => assistant.tick(tick))

  return {
    clock,
    roster,
    grid,
    care,
    codex,
    breeding,
    production,
    resources,
    market,
    contracts,
    maps,
    arena,
    staff,
    assistant,
    currency,
    food,
    advance: (seconds) => {
      clock.advanceRealTime(seconds)
    },
  }
}

/** A running ranch: a pen with a trough and bin, two creatures, food in the trough. */
function busyWorld() {
  const w = newWorld()
  for (let x = 2; x <= 4; x++) {
    w.grid.addFence({ x, z: 2, axis: 'h' })
    w.grid.addFence({ x, z: 5, axis: 'h' })
  }
  for (let z = 2; z <= 4; z++) {
    w.grid.addFence({ x: 2, z, axis: 'v' })
    w.grid.addFence({ x: 5, z, axis: 'v' })
  }
  const pen = w.grid.getPens()[0]
  w.grid.addProp({ x: 3, z: 3 }, 'trough')
  w.grid.addProp({ x: 4, z: 3 }, 'bin')
  w.grid.addProp({ x: 3, z: 4 }, 'toy')
  w.grid.addProp({ x: 2, z: 4 }, 'den')

  const a = w.roster.add(generateGenome(1), { name: 'Alpha', penId: pen.id })
  const b = w.roster.add(generateGenome(2), { name: 'Beta', penId: pen.id, ageStage: 'hatchling' })
  w.roster.add(generateGenome(3), { name: 'Stray' }) // no pen
  w.care.addFood(pen.id, 'berry', 12)
  w.care.addFood(pen.id, 'meat', 6)
  w.resources.add('fibre', 9)
  w.resources.add('shards', 2)
  w.market.sellResource('fibre', 4) // depresses demand
  w.food.addFood('berry', 3)
  // A breeding in progress: two adult parents in the den pen.
  const p1 = w.roster.add(
    { ...generateGenome(4), temperament: 'curious', size: 'medium' },
    { penId: pen.id, stats: { fullness: 90, happiness: 90, trust: 90 } }
  )
  const p2 = w.roster.add(
    { ...generateGenome(5), temperament: 'curious', size: 'medium' },
    { penId: pen.id, stats: { fullness: 90, happiness: 90, trust: 90 } }
  )
  w.currency.addMoney(300)
  w.staff?.hire('keeper', pen.id)
  w.currency.addMoney(1000)
  const hired = w.assistant?.hire(pen.id, [{ kind: 'size', value: 'medium' }])
  if (!hired?.ok) throw new Error('test setup: assistant was not hired')
  w.arena?.restore({ version: 1, beaten: 2, fights: 5 })
  w.maps?.unlock('greenwood', w.currency, { ownedSpecies: 0 })
  const started = w.breeding.start(pen.id, p1.id, p2.id)
  if (!started.ok) throw new Error(`test setup: breeding did not start: ${started.reason}`)
  return { ...w, penId: pen.id, ids: [a.id, b.id] }
}

/** Everything observable about a world, for comparing two worlds. */
function snapshotOf(w: ParkTargets) {
  return {
    tick: w.clock.getTick(),
    coins: w.currency.getBalance(),
    roster: w.roster.list().map((c) => ({ ...c })),
    pens: w.grid.getPens().map((p) => ({ id: p.id, cells: p.cells.length, props: p.props })),
    care: w.care.serialize(),
    breeding: w.breeding.serialize(),
    codex: w.codex.serialize(),
    production: w.production.serialize(),
    resources: w.resources.getAll(),
    demand: w.market.serialize(),
    contracts: w.contracts?.serialize(),
    maps: w.maps?.serialize(),
    arena: w.arena?.serialize(),
    staff: w.staff?.serialize(),
    assistant: w.assistant?.serialize(),
    food: w.food.getInventory().map((i) => [i.id, i.quantity]),
  }
}

describe('capturePark', () => {
  it('produces plain JSON that survives a round trip', () => {
    const w = busyWorld()
    w.advance(CYCLE * 3)
    const save = capturePark(w, [11, 22], 1_000_000)
    expect(save.version).toBe(PARK_SAVE_VERSION)
    expect(save.savedAt).toBe(1_000_000)
    expect(save.capturedSeeds).toEqual([11, 22])
    expect(JSON.parse(JSON.stringify(save))).toEqual(save)
  })
})

describe('restorePark', () => {
  it('rebuilds an identical ranch in fresh systems', () => {
    const a = busyWorld()
    a.advance(CYCLE * 4)
    const save = JSON.parse(JSON.stringify(capturePark(a, [5], 5_000)))

    const b = newWorld()
    const result = restorePark(b, save, 5_000) // restored at the moment of saving: no time away
    expect(result.ok).toBe(true)
    expect(result.failed).toEqual([])
    expect(result.restored.sort()).toEqual(
      [
        'arena',
        'breeding',
        'captured',
        'care',
        'clock',
        'codex',
        'coins',
        'contracts',
        'food',
        'grid',
        'maps',
        'market',
        'production',
        'resources',
        'roster',
        'staff',
        'assistant',
      ].sort()
    )
    expect(result.offlineTicks).toBe(0)
    expect(result.capturedSeeds).toEqual([5])
    expect(snapshotOf(b)).toEqual(snapshotOf(a))
  })

  it('keeps creatures, their pens and lineage intact', () => {
    const a = busyWorld()
    const save = JSON.parse(JSON.stringify(capturePark(a, [], 0)))
    const b = newWorld()
    restorePark(b, save, 0)

    expect(b.roster.count()).toBe(5) // Alpha, Beta, Stray and the two parents of the egg
    expect(b.roster.get(a.ids[0])?.name).toBe('Alpha')
    expect(b.roster.get(a.ids[1])?.ageStage).toBe('hatchling')
    expect(b.roster.getByPen(a.penId)).toHaveLength(4)
    expect(b.grid.getPen(a.penId)).toBeDefined() // same pen id after a reload
    expect(b.care.getTroughFood(a.penId)).toEqual({ berry: 12, meat: 6 })
    // New creatures keep getting fresh ids.
    expect(['c1', 'c2', 'c3']).not.toContain(b.roster.add(generateGenome(9)).id)
  })

  it('catches the economy up for time spent away, exactly as if it had kept running', () => {
    const AWAY = CYCLE * 10 // ten minutes

    // World A never stops.
    const a = busyWorld()
    a.advance(CYCLE * 2)
    const save = JSON.parse(JSON.stringify(capturePark(a, [], 1_000)))
    a.advance(AWAY)

    // World B is saved, closed, and reopened AWAY seconds later.
    const b = newWorld()
    const result = restorePark(b, save, 1_000 + AWAY * 1000)

    expect(result.offlineTicks).toBe(AWAY)
    expect(awayMinutes(result)).toBe(10)
    expect(snapshotOf(b)).toEqual(snapshotOf(a))
    // And something actually happened while away: output stored, food eaten, creatures aged.
    expect(b.production.getBinTotal(a.penId)).toBeGreaterThan(0)
    expect(b.care.getTroughTotal(a.penId)).toBeLessThan(18)
    // The egg that was in progress hatched while away, in both worlds.
    expect(b.roster.count()).toBe(6)
    expect(b.breeding.getJobs()).toHaveLength(0)
  })

  it('caps catch-up at the offline limit', () => {
    const a = busyWorld()
    const save = JSON.parse(JSON.stringify(capturePark(a, [], 0)))
    const b = newWorld()
    const result = restorePark(b, save, 100 * 3600 * 1000) // away 100 hours
    expect(result.awaySeconds).toBe(100 * 3600)
    expect(result.offlineTicks).toBe(E.OFFLINE_CAP_SECONDS)
    expect(awayMinutes(result)).toBe(E.OFFLINE_CAP_SECONDS / 60)
  })

  it('does not run the clock backwards or ahead when the save is dated in the future', () => {
    const a = busyWorld()
    const save = JSON.parse(JSON.stringify(capturePark(a, [], 10_000)))
    const b = newWorld()
    const result = restorePark(b, save, 5_000) // device clock is earlier than the save
    expect(result.offlineTicks).toBe(0)
    expect(b.clock.getTick()).toBe(a.clock.getTick())
  })

  it('keeps going when one section is corrupt, losing only that section', () => {
    const a = busyWorld()
    a.advance(CYCLE * 2)
    const save = JSON.parse(JSON.stringify(capturePark(a, [], 0))) as Record<string, unknown>
    save.roster = { version: 99, junk: true }
    save.coins = 'a lot'
    save.market = null

    const b = newWorld()
    const result = restorePark(b, save, 0)
    expect(result.ok).toBe(true)
    expect(result.failed.sort()).toEqual(['coins', 'market', 'roster'])
    expect(result.restored).toContain('grid')
    expect(result.restored).toContain('care')
    expect(b.grid.getPens()).toHaveLength(1) // the pen survived
    expect(b.currency.getBalance()).toBe(100) // untouched default
    expect(b.roster.count()).toBe(0)
  })

  it('repairs bad food entries and coin values', () => {
    const a = busyWorld()
    const save = JSON.parse(JSON.stringify(capturePark(a, [], 0))) as Record<string, unknown>
    save.food = [
      { id: 'berry', quantity: 4 },
      { id: 'berry', quantity: 2.5 },
      { id: 'pizza', quantity: 3 },
      { id: 'meat', quantity: -1 },
      { id: 'fish', quantity: 1e9 },
      null,
      'junk',
    ]
    save.coins = 12.9

    const b = newWorld()
    restorePark(b, save, 0)
    const inv = Object.fromEntries(b.food.getInventory().map((i) => [i.id, i.quantity]))
    expect(inv).toEqual({ berry: 4, fish: 9999 })
    expect(b.currency.getBalance()).toBe(12)
  })

  it('filters junk out of the captured-creature list', () => {
    const a = busyWorld()
    const save = JSON.parse(JSON.stringify(capturePark(a, [1, 2], 0))) as Record<string, unknown>
    save.capturedSeeds = [1, 'two', Number.NaN, null, 3]
    const b = newWorld()
    expect(restorePark(b, save, 0).capturedSeeds).toEqual([1, 3])
  })

  it('rebuilds the codex from the roster when loading a save that predates it', () => {
    const a = busyWorld()
    const save = JSON.parse(JSON.stringify(capturePark(a, [], 0))) as Record<string, unknown>
    save.codex = undefined
    const b = newWorld()
    const result = restorePark(b, save, 0)
    expect(result.failed).toEqual([])
    expect(b.codex.ownedCount()).toBeGreaterThan(0)
    expect(b.codex.ownedCount()).toBe(new Set(b.roster.list().map((c) => c.genome.speciesId)).size)
  })

  it('refuses data that is not a park save, without changing anything', () => {
    const b = busyWorld()
    const before = snapshotOf(b)
    for (const bad of [null, undefined, 42, 'x', [], {}, { version: 2 }, { version: 'one' }]) {
      const result = restorePark(b, bad, 0)
      expect(result.ok).toBe(false)
      expect(result.restored).toEqual([])
    }
    expect(snapshotOf(b)).toEqual(before)
  })

  it('never throws on hostile data', () => {
    const b = newWorld()
    const hostile = {
      version: 1,
      savedAt: 'later',
      coins: {},
      food: 'berry',
      clock: [],
      roster: { version: 1, nextId: 'x', creatures: [{ id: 'c1', genome: { bodyPlan: 7 } }] },
      grid: { version: 1, bounds: {}, fences: 7 },
      care: { version: 1, troughs: 5 },
      production: { version: 1, bins: {} },
      resources: [],
      market: { version: 1, demand: 'high' },
      capturedSeeds: 9,
    }
    expect(() => restorePark(b, hostile, 0)).not.toThrow()
    expect(restorePark(b, hostile, 0).ok).toBe(true)
  })
})

describe('park tier in a save', () => {
  it('keeps the tier reached, even when the park has since shrunk', () => {
    const a = { ...busyWorld(), tier: new ParkTierTracker() }
    a.tier.restore({ version: 1, reached: 3 }) // Director, more than this small park earns now
    const save = JSON.parse(JSON.stringify(capturePark(a, [], 0)))
    expect(save.tier).toEqual({ version: 1, reached: 3 })

    const b = { ...newWorld(), tier: new ParkTierTracker() }
    const heard: string[] = []
    b.tier.onChange((t) => heard.push(t.id))
    const result = restorePark(b, save, 0)
    expect(result.restored).toContain('tier')
    expect(b.tier.getTier().id).toBe('director')
    expect(heard).toEqual([]) // loading is not a promotion
  })

  it('works the tier out for an older save that has none', () => {
    const a = busyWorld()
    a.currency.addMoney(5000)
    // Three more species and a second pen: enough for Keeper.
    for (let seed = 10; seed < 13; seed++) a.roster.add(generateGenome(seed), { penId: a.penId })
    for (let x = 6; x <= 7; x++) {
      a.grid.addFence({ x, z: 6, axis: 'h' })
      a.grid.addFence({ x, z: 8, axis: 'h' })
    }
    for (let z = 6; z <= 7; z++) {
      a.grid.addFence({ x: 6, z, axis: 'v' })
      a.grid.addFence({ x: 8, z, axis: 'v' })
    }
    expect(a.grid.getPens().length).toBeGreaterThanOrEqual(2)
    const save = JSON.parse(JSON.stringify(capturePark(a, [], 0)))
    delete save.tier

    const b = { ...newWorld(), tier: new ParkTierTracker() }
    b.tier.restore({ version: 1, reached: 4 }) // left over from another park: must not stick
    const result = restorePark(b, save, 0)
    expect(result.failed).toEqual([])
    expect(b.tier.getTier().id).toBe('keeper')
  })

  it('a corrupt tier loses only itself', () => {
    const a = { ...busyWorld(), tier: new ParkTierTracker() }
    const save = JSON.parse(JSON.stringify(capturePark(a, [], 0)))
    save.tier = { version: 1, reached: 'legend' }
    const b = { ...newWorld(), tier: new ParkTierTracker() }
    const result = restorePark(b, save, 0)
    expect(result.failed).toEqual(['tier'])
    expect(result.restored).toContain('roster')
    expect(b.tier.getTier().id).toBe('settler')
  })
})

describe('photo pay in a save', () => {
  it("keeps today's photo payments, so a reload doesn't pay the same shot again", () => {
    const a = { ...busyWorld(), photoPay: new PhotoPay() }
    expect(a.photoPay.claim(42, 30, 2)).toBe(30)
    const save = JSON.parse(JSON.stringify(capturePark(a, [], 0)))
    expect(save.photoPay).toEqual({ version: 1, day: 2, paid: [[42, 30]] })

    const b = { ...newWorld(), photoPay: new PhotoPay() }
    const result = restorePark(b, save, 0)
    expect(result.restored).toContain('photoPay')
    expect(b.photoPay.claim(42, 30, 2)).toBe(0)
    expect(b.photoPay.claim(42, 50, 2)).toBe(20)
  })

  it('an older save with none starts with nothing paid', () => {
    const a = busyWorld()
    const save = JSON.parse(JSON.stringify(capturePark(a, [], 0)))
    const b = { ...newWorld(), photoPay: new PhotoPay() }
    b.photoPay.claim(42, 30, 0) // left over from another park: must not stick
    const result = restorePark(b, save, 0)
    expect(result.failed).toEqual([])
    expect(b.photoPay.claim(42, 30, 0)).toBe(30)
  })

  it('a corrupt photo pay record loses only itself', () => {
    const a = { ...busyWorld(), photoPay: new PhotoPay() }
    const save = JSON.parse(JSON.stringify(capturePark(a, [], 0)))
    save.photoPay = { version: 1, day: 'tuesday' }
    const b = { ...newWorld(), photoPay: new PhotoPay() }
    const result = restorePark(b, save, 0)
    expect(result.failed).toEqual(['photoPay'])
    expect(result.restored).toContain('roster')
  })
})

describe('the railway in a save', () => {
  const sites = parkFootprints().filter((f) => f.kind !== 'boundary' && f.kind !== 'build-zone')
  const withRailway = <T extends object>(world: T) => ({
    ...world,
    grid: new PenGrid(),
    railway: new Railway(() => 0, sites, buildZoneFootprint()),
  })
  const reload = (save: unknown) => JSON.parse(JSON.stringify(save))

  it('comes back the same on every load, over whatever track the page started with', () => {
    const a = withRailway(newWorld())
    let save = reload(capturePark(a, [], 0))
    for (let load = 0; load < 3; load++) {
      const b = withRailway(newWorld())
      expect(b.railway.serialize()).not.toEqual(a.railway.serialize())
      const result = restorePark(b, save, 0)
      expect(result.restored).toContain('railway')
      expect(b.railway.serialize()).toEqual(a.railway.serialize())
      save = reload(capturePark(b, [], 0))
    }
  })

  it('belongs to its slot: loading another park brings that park’s track', () => {
    const one = withRailway(newWorld())
    const two = withRailway(newWorld())
    const slots = [one, two].map((w) => reload(capturePark(w, [], 0)))
    const game = withRailway(newWorld())
    for (const slot of [0, 1, 0]) {
      restorePark(game, slots[slot], 0)
      expect(game.railway.serialize()).toEqual(slots[slot].railway)
    }
  })

  it('an older save keeps its land and gets one steady track clear of it', () => {
    const a = withRailway(newWorld())
    a.grid.expandBounds({ minX: 6, maxX: 4, minZ: 2 })
    a.grid.addFence({ x: -10, z: 0, axis: 'v' })
    const { railway: _, ...older } = reload(capturePark(a, [], 0))

    const loads = [withRailway(newWorld()), withRailway(newWorld())]
    for (const b of loads) {
      const result = restorePark(b, older, 0)
      expect(result.failed).toEqual([])
      expect(b.grid.serialize()).toEqual(a.grid.serialize())
      const { trackCurve, stations } = b.railway.getPath()
      const land = buildZoneFootprint(b.grid.getBounds())
      for (const piece of trackFootprints(trackCurve, stations)) {
        expect(shapesOverlap(piece.shape, land.shape), piece.label).toBe(false)
      }
    }
    expect(loads[0].railway.serialize()).toEqual(loads[1].railway.serialize())
  })

  it('a corrupt track loses only itself, and the park still gets one clear of its land', () => {
    const a = withRailway(newWorld())
    a.grid.expandBounds({ maxX: 6 })
    const save = reload(capturePark(a, [], 0))
    save.railway.line = 'bent'
    const b = withRailway(newWorld())
    const result = restorePark(b, save, 0)
    expect(result.failed).toEqual(['railway'])
    expect(result.restored).toContain('grid')
    const { trackCurve, stations } = b.railway.getPath()
    const land = buildZoneFootprint(b.grid.getBounds())
    for (const piece of trackFootprints(trackCurve, stations)) {
      expect(shapesOverlap(piece.shape, land.shape), piece.label).toBe(false)
    }
  })
})

describe('weapons in a save', () => {
  it('brings back what was bought and which wild creatures died', () => {
    const a = { ...busyWorld(), arsenal: new Arsenal() }
    a.arsenal.add('thumper')
    a.arsenal.lose(42, 100)
    const save = JSON.parse(JSON.stringify(capturePark(a, [], 1000)))
    const b = { ...newWorld(), arsenal: new Arsenal() }
    expect(restorePark(b, save, 1000).restored).toContain('arsenal')
    expect(b.arsenal.list()).toEqual(['spear', 'thumper'])
    expect(b.arsenal.isGone(42, 101)).toBe(true)
  })

  it('opens a park from before weapons with just the spear, whatever was in hand', () => {
    const save = JSON.parse(JSON.stringify(capturePark(busyWorld(), [], 1000)))
    const b = { ...newWorld(), arsenal: new Arsenal() }
    b.arsenal.add('rifle')
    b.arsenal.lose(42, 100)
    const result = restorePark(b, save, 1000)
    expect(result.failed).toEqual([])
    expect(b.arsenal.serialize()).toEqual({ version: 1, owned: ['spear'], gone: [] })
  })

  it('loses only itself when it is damaged', () => {
    const save = JSON.parse(JSON.stringify(capturePark(busyWorld(), [], 1000)))
    save.arsenal = { version: 1, owned: 'all of them' }
    const b = { ...newWorld(), arsenal: new Arsenal() }
    expect(restorePark(b, save, 1000).failed).toEqual(['arsenal'])
    expect(b.arsenal.list()).toEqual(['spear'])
  })
})

describe('the Kinlands in a save', () => {
  const living = () => {
    let held: unknown = { world: 'theirs', ticks: 3 }
    return {
      serialize: () => held,
      restore: (data: unknown) => {
        held = data
        return data !== 'broken'
      },
    }
  }

  it('come back as they were left', () => {
    const from = { ...newWorld(), kinlands: living() }
    const to = { ...newWorld(), kinlands: living() }
    to.kinlands.restore(null)
    const save = JSON.parse(JSON.stringify(capturePark(from, [])))
    expect(restorePark(to, save).failed).toEqual([])
    expect(to.kinlands.serialize()).toEqual({ world: 'theirs', ticks: 3 })
  })

  it('start afresh from an older save, which has none', () => {
    const { kinlands: _, ...older } = capturePark({ ...newWorld(), kinlands: living() }, [])
    const to = { ...newWorld(), kinlands: living() }
    expect(restorePark(to, JSON.parse(JSON.stringify(older))).failed).toEqual([])
    expect(to.kinlands.serialize()).toBeUndefined()
  })

  it('are reported and leave the rest standing when their part is damaged', () => {
    const from = newWorld()
    from.currency.addMoney(77, 'test')
    const save = { ...capturePark(from, []), kinlands: 'broken' }
    const to = { ...newWorld(), kinlands: living() }
    expect(restorePark(to, save).failed).toEqual(['kinlands'])
    expect(to.currency.getBalance()).toBe(from.currency.getBalance())
  })
})
