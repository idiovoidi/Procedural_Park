import { describe, expect, it } from 'vitest'
import { GAME_CONFIG } from '../../core/constants'
import { CareSystem } from '../care'
import { generateGenome } from '../creatures/genome'
import { CurrencyManager } from '../currency'
import { dietEfficiency } from '../economy'
import { PenGrid } from '../park'
import { ProductionSystem, ResourceInventory } from '../production'
import { Roster } from '../roster'
import {
  groomBonus,
  hireCost,
  JOBS,
  keeperSaving,
  levelCap,
  practiceNeeded,
  roundSize,
  trainCost,
  vetGrowthBonus,
  vetValueBonus,
  wageOf,
} from './jobs'
import { StaffSystem } from './StaffSystem'

const S = GAME_CONFIG.ECONOMY.STAFF
const HIRE = S.JOBS.keeper.HIRE_COST
const WAGE = S.JOBS.keeper.WAGE
const CYCLE = GAME_CONFIG.ECONOMY.FEED_CYCLE_TICKS

function setup(coins = 1000, lock?: () => string | null, cap?: () => number) {
  const grid = new PenGrid({ minX: 0, minZ: 0, maxX: 19, maxZ: 9 })
  for (let x = 1; x <= 3; x++) {
    grid.addFence({ x, z: 1, axis: 'h' })
    grid.addFence({ x, z: 4, axis: 'h' })
  }
  for (let z = 1; z <= 3; z++) {
    grid.addFence({ x: 1, z, axis: 'v' })
    grid.addFence({ x: 4, z, axis: 'v' })
  }
  const penId = grid.getPens()[0].id
  grid.addProp({ x: 2, z: 2 }, 'trough')
  grid.addProp({ x: 3, z: 2 }, 'bin')

  const roster = new Roster()
  const care = new CareSystem(roster, grid)
  const inventory = new ResourceInventory()
  const production = new ProductionSystem(roster, grid, inventory)
  const wallet = new CurrencyManager(coins)
  const bag = new Map<string, number>()
  const prices: Record<string, number> = { berry: 10, meat: 25, fish: 25, crystal: 40, energy: 30 }
  const staff = new StaffSystem({
    roster,
    grid,
    care,
    production,
    wallet,
    prices: (id) => prices[id],
    lock,
    levelCap: cap,
    bag: {
      getInventory: () => [...bag].map(([id, quantity]) => ({ id, quantity })),
      removeFood: (id, q) => {
        const have = bag.get(id) ?? 0
        if (have < q) return false
        bag.set(id, have - q)
        return true
      },
      addFood: (id, q) => {
        bag.set(id, (bag.get(id) ?? 0) + q)
        return true
      },
    },
  })
  const genome = {
    ...generateGenome(1),
    archetype: 'terrestrial' as const,
    size: 'medium' as const,
    temperament: 'shy' as const,
  }
  const creature = roster.add(genome, { penId, stats: { fullness: 100, happiness: 50, trust: 80 } })
  /** Another closed pen, `n` places along, with a trough and bin. */
  const addPen = (n: number) => {
    const x0 = 1 + n * 4
    for (let i = 0; i < 3; i++) {
      grid.addFence({ x: x0 + i, z: 1, axis: 'h' })
      grid.addFence({ x: x0 + i, z: 4, axis: 'h' })
      grid.addFence({ x: x0, z: 1 + i, axis: 'v' })
      grid.addFence({ x: x0 + 3, z: 1 + i, axis: 'v' })
    }
    grid.addProp({ x: x0 + 1, z: 2 }, 'trough')
    grid.addProp({ x: x0 + 2, z: 2 }, 'bin')
    return grid.getPenAt({ x: x0, z: 1 })?.id as string
  }
  const run = (cycles: number) => {
    for (let i = 1; i <= cycles; i++) {
      care.tick(i * CYCLE)
      production.tick(i * CYCLE)
      staff.tick(i * CYCLE)
    }
  }
  return {
    grid,
    penId,
    roster,
    care,
    production,
    inventory,
    wallet,
    bag,
    staff,
    creature,
    genome,
    addPen,
    run,
  }
}

/** Hire someone and hand them over, failing the test if it didn't work. */
function hired(staff: StaffSystem, ...args: Parameters<StaffSystem['hire']>) {
  const r = staff.hire(...args)
  if (!r.ok) throw new Error(r.reason)
  return r.employee
}

describe('hiring', () => {
  it('costs the hire fee, one keeper per pen, and refuses without coins or a pen', () => {
    const { staff, penId, wallet } = setup(HIRE)
    expect(staff.hire('keeper', 'nope').ok).toBe(false)
    expect(staff.hire('keeper', penId).ok).toBe(true)
    expect(wallet.getBalance()).toBe(0)
    expect(staff.hasKeeper(penId)).toBe(true)
    expect(staff.hire('keeper', penId).ok).toBe(false)

    const poor = setup(HIRE - 1)
    expect(poor.staff.hire('keeper', poor.penId).ok).toBe(false)
    expect(poor.wallet.getBalance()).toBe(HIRE - 1)
  })

  it('costs more for each person in the same job, and no more for another job', () => {
    const { staff } = setup(5000)
    const groomer = staff.getHireCost('groomer')
    staff.hire('keeper')
    expect(staff.getHireCost('keeper')).toBe(HIRE * S.HIRE_GROWTH)
    expect(staff.getHireCost('groomer')).toBe(groomer)
  })

  it('refuses while the park tier has not opened keepers, and charges nothing', () => {
    let reason: string | null = 'Opens at the Keeper park tier'
    const { staff, penId, wallet } = setup(1000, () => reason)
    expect(staff.hire('keeper', penId)).toEqual({
      ok: false,
      reason: 'Opens at the Keeper park tier',
    })
    expect(wallet.getBalance()).toBe(1000)
    reason = null
    expect(staff.hire('keeper', penId).ok).toBe(true)
  })

  it('keeps a keeper hired before the gate at work (an old save keeps what it owns)', () => {
    const open = setup(1000)
    open.staff.hire('keeper', open.penId)
    const locked = setup(1000, () => 'Opens at the Keeper park tier')
    expect(locked.staff.restore(open.staff.serialize())).toBe(true)
    expect(locked.staff.hasKeeper(locked.penId)).toBe(true)
    const before = locked.wallet.getBalance()
    locked.run(1)
    // Paid and working like any other keeper.
    expect(locked.wallet.getBalance()).toBeLessThan(before)
    expect(locked.staff.isUnpaid(locked.penId)).toBe(false)
  })

  it('dismissing stops the work and the wage', () => {
    const { staff, penId, wallet, run } = setup()
    staff.dismiss(hired(staff, 'keeper', penId).id)
    const before = wallet.getBalance()
    run(5)
    expect(wallet.getBalance()).toBe(before)
    expect(staff.hasKeeper(penId)).toBe(false)
  })

  it('gives everyone a different name while there are names left', () => {
    const { staff } = setup(1e9)
    for (let i = 0; i < 20; i++) staff.hire(JOBS[i % JOBS.length])
    expect(new Set(staff.getTeam().map((e) => e.name)).size).toBe(20)
  })
})

describe('rounds', () => {
  it('start with the fullest pen nobody does yet', () => {
    const { staff, penId, addPen } = setup(5000)
    const empty = addPen(1)
    expect(hired(staff, 'keeper').pens).toEqual([penId])
    expect(hired(staff, 'keeper').pens).toEqual([empty])
    expect(hired(staff, 'groomer').pens).toEqual([penId]) // another job does the pen too
  })

  it('hold one pen at first, and a pen moves to whoever takes it over', () => {
    const { staff, penId, addPen } = setup(5000)
    const second = addPen(1)
    const a = hired(staff, 'keeper', penId)
    const b = hired(staff, 'keeper', second)
    expect(staff.assign(a.id, second).ok).toBe(false) // a round of one is full
    staff.unassign(a.id, penId)
    expect(staff.get(a.id)?.status).toBe('resting')
    expect(staff.assign(a.id, second).ok).toBe(true)
    expect(staff.whoDoes('keeper', second)?.id).toBe(a.id)
    expect(staff.get(b.id)?.pens).toEqual([])
    expect(staff.get(b.id)?.status).toBe('resting')
  })

  it('cost no wage while there is no pen to do', () => {
    const { staff, penId, wallet, run } = setup(5000)
    staff.unassign(hired(staff, 'keeper', penId).id, penId)
    const before = wallet.getBalance()
    run(3)
    expect(wallet.getBalance()).toBe(before)
  })

  it('lose a pen that is opened up, and pick it up again once it is closed', () => {
    const { staff, penId, grid, run, wallet } = setup(5000)
    const e = hired(staff, 'keeper', penId)
    grid.removeFence({ x: 1, z: 1, axis: 'h' })
    const before = wallet.getBalance()
    run(1)
    expect(staff.hasKeeper(penId)).toBe(false)
    expect(staff.get(e.id)?.status).toBe('resting')
    expect(wallet.getBalance()).toBe(before)
    grid.addFence({ x: 1, z: 1, axis: 'h' })
    run(1)
    expect(staff.hasKeeper(penId)).toBe(true)
    expect(staff.get(e.id)?.status).toBe('working')
  })
})

describe('a keeper at work', () => {
  it('buys food and keeps the creature fed with no player action, for a wage', () => {
    const { staff, penId, wallet, roster, creature, run } = setup(2000)
    staff.hire('keeper', penId)
    const before = wallet.getBalance()
    run(30)
    expect(roster.get(creature.id)?.fullness).toBeGreaterThan(0)
    expect(wallet.getBalance()).toBeLessThan(before - 30 * WAGE + 1) // wages plus food
  })

  it('without a keeper the same pen starves', () => {
    const { roster, creature, run } = setup(2000)
    run(30)
    expect(roster.get(creature.id)?.fullness).toBe(0)
  })

  it('uses the player’s food bag before spending coins', () => {
    const { staff, penId, wallet, bag, genome, run, care } = setup(2000)
    const food = (['berry', 'meat', 'fish', 'crystal', 'energy'] as const)
      .map((id) => ({ id, eff: dietEfficiency(genome, id) }))
      .sort((a, b) => b.eff - a.eff)[0].id
    bag.set(food, 40)
    staff.hire('keeper', penId)
    const before = wallet.getBalance()
    run(1)
    expect(wallet.getBalance()).toBe(before - WAGE) // only the wage was paid
    expect(care.getTroughTotal(penId) + care.getHopperTotal(penId)).toBeGreaterThan(0)
  })

  it('feeds everyone in a mixed pen, however full the trough was of food for one of them', () => {
    const { staff, penId, roster, care, genome, run } = setup(50_000)
    const mates = (['crystalline', 'aquatic'] as const).map((archetype) =>
      roster.add({ ...genome, archetype, rarity: 0.7 }, { penId, stats: { fullness: 40 } })
    )
    care.addFood(penId, 'berry', 20)
    staff.hire('keeper', penId)
    run(40)
    for (const c of roster.list()) expect(c.fullness).toBeGreaterThan(0)
    expect(mates).toHaveLength(2)
  })

  it('puts food nobody there will eat back in the bag', () => {
    const { staff, penId, roster, care, bag, creature, genome, run } = setup(5000)
    roster.remove(creature.id)
    const picky = { ...genome, archetype: 'crystalline' as const, rarity: 0.95 }
    const c = roster.add(picky, { penId, stats: { fullness: 40 } })
    care.addFood(penId, 'berry', 20)
    staff.hire('keeper', penId)
    run(20)
    expect(roster.get(c.id)?.fullness).toBeGreaterThan(0)
    expect(bag.get('berry')).toBe(20)
    expect(care.getTroughFood(penId).berry).toBeUndefined()
  })

  it('empties the bin into the inventory and cheers the creatures up', () => {
    const { staff, penId, inventory, roster, creature, run } = setup(2000)
    staff.hire('keeper', penId)
    const happy0 = roster.get(creature.id)?.happiness ?? 0
    run(12)
    expect(Object.values(inventory.getAll()).reduce((a, b) => a + b, 0)).toBeGreaterThan(0)
    expect(roster.get(creature.id)?.happiness).toBeGreaterThan(happy0)
  })

  it('stops working, without harm, when the wage cannot be paid', () => {
    const { staff, penId, wallet, run, roster, creature } = setup(HIRE)
    staff.hire('keeper', penId)
    expect(wallet.getBalance()).toBe(0)
    run(3)
    expect(staff.isUnpaid(penId)).toBe(true)
    expect(staff.getTeam()[0].practice).toBe(0)
    expect(roster.has(creature.id)).toBe(true) // nothing is lost, they just do not work
    wallet.addMoney(500)
    run(1)
    // Cycle numbering restarts in this helper; pay once and the keeper is back at work.
    expect(staff.isUnpaid(penId)).toBe(false)
  })

  it('still empties the bin when there is no wage, so there is something to sell', () => {
    const { staff, penId, production, inventory, run } = setup(HIRE)
    staff.hire('keeper', penId)
    production.restore({ version: 1, bins: [{ penId, contents: { fibre: 5 } }] })
    run(1)
    expect(staff.isUnpaid(penId)).toBe(true)
    expect(inventory.get('fibre')).toBeGreaterThanOrEqual(5)
  })

  it('says when a pen has no trough, or there are no coins for food', () => {
    const bare = setup(5000)
    bare.staff.hire('keeper', bare.penId)
    bare.grid.removeProp({ x: 2, z: 2 }, 'trough')
    bare.run(1)
    expect(bare.staff.getTeam()[0].status).toBe('noTrough')

    const poor = setup(HIRE + WAGE)
    poor.staff.hire('keeper', poor.penId)
    poor.run(1)
    expect(poor.staff.getTeam()[0].status).toBe('noFood')
  })
})

describe('groomers and vets', () => {
  it('a groomer lifts what goods sell for, by the share of creatures they reach', () => {
    const { staff, penId, addPen, roster, genome, run, wallet } = setup(5000)
    const other = addPen(1)
    roster.add(genome, { penId: other })
    hired(staff, 'groomer', penId)
    expect(staff.getPriceBonus()).toBe(0) // nothing until they have done a round
    run(1)
    expect(staff.getPriceBonus()).toBeCloseTo(groomBonus(1) / 2)
    wallet.setBalance(0)
    run(1)
    expect(staff.getPriceBonus()).toBe(0) // unpaid
  })

  it('a vet helps the young grow up, builds trust and adds to what a creature is worth', () => {
    const { staff, penId, roster, genome, run } = setup(50_000)
    const young = roster.add(genome, { penId, ageStage: 'hatchling', stats: { trust: 10 } })
    const loose = roster.add(genome, { ageStage: 'hatchling' })
    staff.hire('vet', penId)
    run(4)
    // The clock itself doesn't run in this helper, so this is the vet's share alone.
    expect(roster.get(young.id)?.ageTicks).toBe(4 * CYCLE * vetGrowthBonus(1))
    expect(roster.get(young.id)?.trust).toBe(10 + 4 * S.VET_TRUST)
    expect(roster.get(loose.id)?.ageTicks).toBe(0)
    expect(staff.getValueBonus(young.id)).toBeCloseTo(vetValueBonus(1))
    expect(staff.getValueBonus(loose.id)).toBe(0)
  })

  it('a vet builds trust only as far as breeding needs', () => {
    const { staff, penId, roster, creature, run } = setup(50_000)
    staff.hire('vet', penId)
    run(5)
    expect(roster.get(creature.id)?.trust).toBe(80) // more than that already: left alone
  })
})

describe('training', () => {
  it('needs practice, then coins, and keeps what practice is left over', () => {
    const { staff, penId, wallet, run } = setup(5000)
    const e = hired(staff, 'keeper', penId)
    expect(staff.train(e.id).ok).toBe(false)
    run(practiceNeeded(1) + 2)
    const spare = e.practice - practiceNeeded(1)
    expect(staff.trainLock(e.id)).toBeNull()
    wallet.setBalance(trainCost('keeper', 1) - 1)
    expect(staff.train(e.id).ok).toBe(false)
    wallet.setBalance(trainCost('keeper', 1))
    expect(staff.train(e.id).ok).toBe(true)
    expect(wallet.getBalance()).toBe(0)
    expect(e.level).toBe(2)
    expect(e.practice).toBeCloseTo(spare)
  })

  it('goes faster with creatures they like best', () => {
    const { staff, penId, creature, genome, roster, run } = setup(5000)
    const e = hired(staff, 'keeper', penId)
    roster.remove(creature.id)
    roster.add({ ...genome, archetype: e.favourite }, { penId })
    run(2)
    expect(e.practice).toBe(2 * S.FAVOURITE_PRACTICE)
  })

  it('stops at the park tier’s limit', () => {
    let cap = 1
    const { staff, penId, run } = setup(50_000, undefined, () => cap)
    const e = hired(staff, 'keeper', penId)
    run(30)
    expect(staff.trainLock(e.id)).toMatch(/park tier/)
    expect(staff.train(e.id).ok).toBe(false)
    cap = 2
    expect(staff.train(e.id).ok).toBe(true)
  })

  it('brings more pens, which join the round by themselves', () => {
    const { staff, penId, addPen, run } = setup(1e6)
    const second = addPen(1)
    const e = hired(staff, 'keeper', penId)
    run(200)
    while (roundSize(e.level) < 2) expect(staff.train(e.id).ok).toBe(true)
    expect(e.pens).toEqual([penId, second])
  })

  it('trains everyone who is ready in one go, as far as the coins stretch', () => {
    const { staff, penId, wallet, run } = setup(1e6)
    const team = [hired(staff, 'keeper', penId), hired(staff, 'groomer', penId)]
    run(practiceNeeded(1))
    wallet.setBalance(trainCost('keeper', 1) + 1)
    expect(staff.trainReady()).toBe(1)
    expect(team.map((e) => e.level)).toEqual([2, 1])
  })

  it('counts toward what the park is worth', () => {
    const { staff, penId, run } = setup(1e6)
    const e = hired(staff, 'keeper', penId)
    const before = staff.getTeamValue()
    run(practiceNeeded(1))
    staff.train(e.id)
    expect(staff.getTeamValue() - before).toBe(trainCost('keeper', 1))
  })
})

describe('the numbers behind the jobs', () => {
  it('rise with every level, for ever, without anything becoming free', () => {
    for (let level = 1; level < 60; level++) {
      expect(practiceNeeded(level + 1)).toBeGreaterThan(practiceNeeded(level))
      expect(keeperSaving(level + 1)).toBeGreaterThan(keeperSaving(level))
      expect(keeperSaving(level)).toBeLessThan(1)
      expect(groomBonus(level + 1)).toBeGreaterThan(groomBonus(level))
      expect(vetValueBonus(level + 1)).toBeGreaterThan(vetValueBonus(level))
      expect(vetGrowthBonus(level)).toBeLessThanOrEqual(S.VET_GROWTH_MAX)
      for (const job of JOBS) {
        expect(trainCost(job, level + 1)).toBeGreaterThan(trainCost(job, level))
        expect(wageOf(job, level + 1)).toBeGreaterThanOrEqual(wageOf(job, level))
        expect(hireCost(job, level)).toBeGreaterThan(hireCost(job, level - 1))
      }
    }
  })

  it('cap levels by park tier until Legend, which has no limit', () => {
    const caps = GAME_CONFIG.PARK_TIERS.map((_, i) => levelCap(i))
    expect(caps).toEqual([...caps].sort((a, b) => a - b))
    expect(caps.at(-1)).toBe(Number.POSITIVE_INFINITY)
    expect(levelCap(99)).toBe(Number.POSITIVE_INFINITY)
  })
})

describe('staff saves', () => {
  it('round-trips and ignores junk', () => {
    const { staff, penId, run } = setup(1e6)
    const e = hired(staff, 'keeper', penId)
    hired(staff, 'vet', penId)
    run(30)
    staff.train(e.id)
    const snap = JSON.parse(JSON.stringify(staff.serialize()))
    const other = setup().staff
    expect(other.restore(snap)).toBe(true)
    expect(other.serialize()).toEqual(snap)
    // The next person hired doesn't take the number of someone already here.
    other.dismiss(other.getTeam()[1].id)
    expect(JSON.parse(JSON.stringify(other.serialize())).nextNumber).toBe(3)

    expect(other.restore(null)).toBe(false)
    const junk = [
      null,
      { id: 'x', job: 'keeper' },
      { id: 'e1', job: 'pilot' },
      { id: 'e4', job: 'groomer', level: -2, practice: 'lots', pens: [5, '', 'pen-9', 'pen-9'] },
      { id: 'e4', job: 'vet' },
    ]
    expect(other.restore({ version: 1, keepers: [], team: junk })).toBe(true)
    expect(other.getTeam()).toMatchObject([
      { id: 'e4', job: 'groomer', level: 1, practice: 0, pens: ['pen-9'] },
    ])
  })

  it('opens a save from before employees had levels: its keepers are level 1 people', () => {
    const { staff, penId, run, roster, creature } = setup(5000)
    expect(staff.restore({ version: 1, keepers: [5, '', penId, penId, 'pen-9'] })).toBe(true)
    expect(staff.getTeam()).toMatchObject([
      { job: 'keeper', level: 1, pens: [penId], status: 'working' },
      { job: 'keeper', level: 1, pens: ['pen-9'], status: 'resting' },
    ])
    run(20)
    expect(roster.get(creature.id)?.fullness).toBeGreaterThan(0)
  })

  it('still lists the pens with a keeper the way the game used to read them', () => {
    const { staff, penId } = setup()
    staff.hire('keeper', penId)
    expect(staff.serialize().keepers).toEqual([penId])
  })
})
