import type { Genome } from '@systems/creatures/genome'
import { capturePark, type ParkTargets, restorePark } from '@systems/savegame'
import type { Archetype } from '@systems/staff'
import { beforeEach, describe, expect, it } from 'vitest'
import { type BalanceWorld, createBalanceWorld } from './world'

/**
 * Coming back after a while: a park with keepers but no valve to sell its goods, saved and opened
 * again later. It must be fed as far as it pays its way, and the coins the player left must
 * still be there.
 */

const MINUTE = 60
const HOUR = 60 * MINUTE
const SAVED_AT = 1_800_000_000_000

const targets = (w: BalanceWorld) => w as unknown as ParkTargets

/** A closed pen with a trough and bin, and a common creature of each kind asked for. */
function addPen(w: BalanceWorld, at: number, kinds: Archetype[]): string {
  const x0 = -6 + at * 4
  for (let i = 0; i < 4; i++) {
    w.grid.addFence({ x: x0 + i, z: -6, axis: 'h' })
    w.grid.addFence({ x: x0 + i, z: -2, axis: 'h' })
    w.grid.addFence({ x: x0, z: -6 + i, axis: 'v' })
    w.grid.addFence({ x: x0 + 4, z: -6 + i, axis: 'v' })
  }
  w.grid.addProp({ x: x0, z: -6 }, 'trough')
  w.grid.addProp({ x: x0 + 1, z: -6 }, 'bin')
  w.grid.addProp({ x: x0 + 2, z: -6 }, 'toy')
  w.grid.addProp({ x: x0 + 3, z: -6 }, 'shelter')
  const pen = w.grid.getPens()[at]
  for (const archetype of kinds) {
    const genome: Genome = {
      ...w.wild[0],
      archetype,
      size: 'medium',
      rarity: 0.1,
      temperament: 'shy',
    }
    const c = w.roster.add(genome, { stats: { fullness: 80, happiness: 80, trust: 80 } })
    w.roster.assignToPen(c.id, pen.id)
  }
  return pen.id
}

interface Park {
  coins: number
  goods?: number
  pens?: Archetype[][]
  /** More of the team, on the first pen. */
  extra?: Array<'groomer' | 'vet'>
  /** Everyone's fullness when the player leaves. */
  fullness?: number
}

/** Save a park, open it `seconds` later, and see how it went. */
function goAway(
  seconds: number,
  park: Park,
  change: (save: Record<string, unknown>) => void = () => {}
) {
  const before = createBalanceWorld()
  before.contracts.setLevel(3)
  before.currency.setBalance(1e6)
  const pens = (park.pens ?? [['terrestrial', 'aquatic']]).map((kinds, i) =>
    addPen(before, i, kinds)
  )
  for (const pen of pens) before.staff.hire('keeper', pen)
  for (const job of park.extra ?? []) before.staff.hire(job, pens[0])
  before.currency.setBalance(park.coins)
  if (park.goods) before.resources.add('fibre', park.goods)
  if (park.fullness !== undefined) {
    for (const c of before.roster.list())
      before.roster.adjustStats(c.id, { fullness: park.fullness - c.fullness })
  }
  const save = JSON.parse(JSON.stringify(capturePark(targets(before), [], SAVED_AT)))
  change(save)

  const w = createBalanceWorld()
  const result = restorePark(targets(w), save, SAVED_AT + seconds * 1000)
  expect(result.failed).toEqual([])
  return {
    w,
    coins: w.currency.getBalance(),
    report: w.purse.getReport(),
    starving: w.stats.starvingCreatureCycles / Math.max(1, w.stats.creatureCycles),
    hungriest: Math.min(...w.roster.list().map((c) => c.fullness)),
  }
}

const TIMES = {
  '10 minutes': 10 * MINUTE,
  '3.5 hours': 3.5 * HOUR,
  '8 hours': 8 * HOUR,
  '5 days': 120 * HOUR,
}

describe('coming back to a park with keepers', () => {
  for (const [name, seconds] of Object.entries(TIMES)) {
    for (const coins of [0, 40, 2_484, 500_000]) {
      it(`${name} later, having left ${coins} coins: everyone is fed, the coins are there`, () => {
        const r = goAway(seconds, { coins, goods: 40 })
        expect(r.starving).toBe(0)
        expect(r.hungriest).toBeGreaterThan(50)
        expect(r.coins).toBeGreaterThanOrEqual(coins * 0.75)
        expect(r.report.food).toBeGreaterThan(0)
        // What the player is told adds up.
        expect(r.coins - coins).toBe(r.report.earned - r.report.food - r.report.wages)
      })
    }
  }

  it('feeds every pen of a big park', () => {
    const pens: Archetype[][] = [
      ['terrestrial', 'aquatic'],
      ['aerial', 'aerial', 'terrestrial'],
      ['crystalline', 'aquatic'],
    ]
    const r = goAway(8 * HOUR, { coins: 3_000, pens })
    expect(r.starving).toBeLessThan(0.02)
    expect(r.coins).toBeGreaterThan(2_250)
  })

  it('gets a hungry park with an empty purse going again, from its goods', () => {
    const r = goAway(8 * HOUR, { coins: 0, goods: 60, fullness: 0 })
    expect(r.hungriest).toBeGreaterThan(50)
  })

  it('never takes more than a quarter when the team costs more than the park makes', () => {
    const r = goAway(8 * HOUR, { coins: 1_000, pens: [['terrestrial']], extra: ['groomer', 'vet'] })
    expect(r.coins).toBeGreaterThanOrEqual(750)
    expect(r.coins).toBeLessThan(1_000)
    // Food comes before the others' wages, and nobody is left saying there are no coins.
    expect(r.starving).toBe(0)
    expect(r.w.staff.getTeam().every((e) => e.status === 'working')).toBe(true)
  })

  it('leaves most of the goods the player had saved up', () => {
    const r = goAway(8 * HOUR, { coins: 100, goods: 120, pens: [['aquatic']] })
    expect(r.w.resources.get('fibre')).toBeGreaterThanOrEqual(90)
  })

  it('opens an old save, from before keepers had names, and keeps to the same rule', () => {
    const r = goAway(3.5 * HOUR, { coins: 2_484, goods: 40 }, (save) => {
      const staff = save.staff as { keepers: string[] }
      save.staff = { version: 1, keepers: staff.keepers }
    })
    expect(r.w.staff.getTeam()).toHaveLength(1)
    expect(r.starving).toBe(0)
    expect(r.coins).toBeGreaterThanOrEqual(2_484 * 0.75)
  })
})

describe('a gap in play', () => {
  let w: BalanceWorld
  beforeEach(() => {
    w = createBalanceWorld()
    w.contracts.setLevel(1)
    w.currency.setBalance(2_000)
    w.staff.hire('keeper', addPen(w, 0, ['terrestrial', 'aquatic']))
    w.resources.add('fibre', 100)
  })

  it('a short one is ordinary play: only the player sells goods', () => {
    w.advance(3 * MINUTE)
    expect(w.currency.earned.resourceSales ?? 0).toBe(0)
  })

  it('a long one, in a sleeping tab, counts as being away', () => {
    const coins = w.currency.getBalance()
    w.advance(6 * HOUR)
    expect(w.currency.getBalance()).toBeGreaterThanOrEqual(coins * 0.75)
    expect(w.stats.starvingCreatureCycles).toBe(0)
    const sold = w.currency.earned.resourceSales
    w.advance(MINUTE)
    expect(w.currency.earned.resourceSales).toBe(sold)
  })
})
