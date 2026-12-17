import { describe, expect, it } from 'vitest'
import { GAME_CONFIG } from '../../core/constants'
import { BreedingSystem } from '../breeding'
import type { Requirement } from '../contracts'
import { type Genome, generateGenome } from '../creatures/genome'
import { CurrencyManager } from '../currency'
import { PenGrid } from '../park'
import { Roster } from '../roster'
import { assistantTargets, targetId } from './assistantTargets'
import { BreedersAssistant, scorePair } from './BreedersAssistant'

const A = GAME_CONFIG.ECONOMY.STAFF.ASSISTANT
const CYCLE = GAME_CONFIG.ECONOMY.FEED_CYCLE_TICKS
const GOOD = { fullness: 80, happiness: 80, trust: 80 }
const WINGS: Requirement[] = [{ kind: 'part', value: 'wings' }]

const genome = (seed: number, wings: number): Genome => {
  const g = generateGenome(seed)
  return {
    ...g,
    archetype: 'terrestrial',
    bodyPlan: 'quadruped',
    locomotion: 'walk',
    size: 'medium',
    temperament: 'curious',
    rarity: 0.1,
    wings: { ...g.wings, pairs: wings },
  }
}

/** A 5x5 pen with `dens` dens and a second pen with none. */
function setup(options: { dens?: number; coins?: number; lock?: () => string | null } = {}) {
  const grid = new PenGrid({ minX: 0, minZ: 0, maxX: 19, maxZ: 9 })
  const fence = (x0: number, z0: number, n: number) => {
    for (let x = x0; x < x0 + n; x++) {
      grid.addFence({ x, z: z0, axis: 'h' })
      grid.addFence({ x, z: z0 + n, axis: 'h' })
    }
    for (let z = z0; z < z0 + n; z++) {
      grid.addFence({ x: x0, z, axis: 'v' })
      grid.addFence({ x: x0 + n, z, axis: 'v' })
    }
  }
  fence(1, 1, 5)
  fence(10, 1, 3)
  const penId = grid.getPenAt({ x: 2, z: 2 })?.id as string
  const otherPen = grid.getPenAt({ x: 11, z: 2 })?.id as string
  for (let i = 0; i < (options.dens ?? 1); i++) grid.addProp({ x: 1 + i, z: 1 }, 'den')

  const roster = new Roster()
  const wallet = new CurrencyManager(options.coins ?? 2000)
  const breeding = new BreedingSystem(roster, grid, wallet, 1337)
  const assistant = new BreedersAssistant({ roster, den: breeding, wallet, lock: options.lock })
  const add = (g: Genome) => roster.add(g, { penId, stats: GOOD })
  /** Run whole feeding cycles, ticking breeding every tick as the game does. */
  let t = 0
  const runCycles = (cycles: number) => {
    const end = t + cycles * CYCLE
    while (t < end) {
      t++
      breeding.tick(t)
      assistant.tick(t)
    }
  }
  return { grid, roster, wallet, breeding, assistant, penId, otherPen, add, runCycles }
}

describe("breeders' assistant", () => {
  it('scores a pair by how many sample children meet the target', () => {
    const both = scorePair(genome(1, 1), genome(2, 1), WINGS)
    const one = scorePair(genome(1, 1), genome(3, 0), WINGS)
    const none = scorePair(genome(3, 0), genome(4, 0), WINGS)
    expect(both.full).toBeGreaterThan(one.full)
    expect(one.full).toBeGreaterThan(none.full)
    expect(scorePair(genome(1, 1), genome(2, 1), []).full).toBe(0)
  })

  it('costs the hire fee, needs a den, one per pen', () => {
    const { assistant, wallet, penId, otherPen } = setup()
    expect(assistant.hire(otherPen, WINGS)).toEqual({
      ok: false,
      reason: 'This pen has no breeding den',
    })
    expect(assistant.hire(penId, WINGS)).toEqual({ ok: true })
    expect(wallet.getBalance()).toBe(2000 - A.HIRE_COST)
    expect(assistant.hire(penId, WINGS).ok).toBe(false)
    const poor = setup({ coins: A.HIRE_COST - 1 })
    expect(poor.assistant.hire(poor.penId, WINGS)).toEqual({
      ok: false,
      reason: `Hiring costs ${A.HIRE_COST} coins`,
    })
  })

  it('refuses while the park tier has not opened assistants, and charges nothing', () => {
    const locked = setup({ lock: () => 'Opens at the Director park tier' })
    expect(locked.assistant.hire(locked.penId, WINGS)).toEqual({
      ok: false,
      reason: 'Opens at the Director park tier',
    })
    expect(locked.wallet.getBalance()).toBe(2000)
    // An assistant from an older save is kept.
    const open = setup()
    open.assistant.hire(open.penId, WINGS)
    expect(locked.assistant.restore(open.assistant.serialize())).toBe(true)
    expect(locked.assistant.hasAssistant(locked.penId)).toBe(true)
  })

  it('picks the pair closest to the target and starts the breed on its own', () => {
    const { assistant, breeding, add, penId, runCycles } = setup()
    const plain = add(genome(3, 0))
    const wingedA = add(genome(1, 1))
    const wingedB = add(genome(2, 1))
    assistant.hire(penId, WINGS)

    const pick = assistant.pickPair(penId)
    expect(new Set([pick?.aId, pick?.bId])).toEqual(new Set([wingedA.id, wingedB.id]))

    runCycles(1)
    const jobs = breeding.getJobs()
    expect(jobs).toHaveLength(1)
    expect(new Set(jobs[0].parentIds)).toEqual(new Set([wingedA.id, wingedB.id]))
    expect(jobs[0].parentIds).not.toContain(plain.id)
  })

  it('follows a new target', () => {
    const { assistant, add, penId } = setup()
    add(genome(3, 0))
    add(genome(1, 1))
    const big = add({ ...genome(5, 0), size: 'large' })
    const big2 = add({ ...genome(6, 0), size: 'large' })
    assistant.hire(penId, WINGS)
    assistant.setTarget(penId, [{ kind: 'size', value: 'large' }])
    const pick = assistant.pickPair(penId)
    expect(new Set([pick?.aId, pick?.bId])).toEqual(new Set([big.id, big2.id]))
  })

  it('breeds nothing without a target, or when no pair gets anywhere near it', () => {
    const { assistant, breeding, add, penId, runCycles } = setup()
    add(genome(3, 0))
    add(genome(4, 0))
    assistant.hire(penId)
    runCycles(2)
    expect(breeding.getJobs()).toHaveLength(0)
    assistant.setTarget(penId, WINGS)
    expect(assistant.pickPair(penId)).toBeNull()
  })

  it('waits while the den is busy', () => {
    const { assistant, breeding, add, penId, runCycles } = setup({ dens: 1 })
    add(genome(1, 1))
    add(genome(2, 1))
    add(genome(7, 1))
    add(genome(8, 1))
    assistant.hire(penId, WINGS)
    runCycles(1)
    expect(breeding.getJobs()).toHaveLength(1)
    const first = breeding.getJobs()[0].id
    // The one den is busy for the whole gestation: no second breed meanwhile.
    const cyclesWhileBusy = Math.floor(GAME_CONFIG.ECONOMY.BREEDING.GESTATION_TICKS / CYCLE) - 1
    if (cyclesWhileBusy > 0) runCycles(cyclesWhileBusy)
    expect(breeding.getJobs().map((j) => j.id)).toEqual([first])
  })

  it('stops, without harm, when the wage cannot be paid, and starts again when it can', () => {
    const { assistant, breeding, wallet, add, penId, runCycles } = setup()
    add(genome(1, 1))
    add(genome(2, 1))
    assistant.hire(penId, WINGS)
    wallet.removeMoney(wallet.getBalance())
    runCycles(1)
    expect(assistant.isUnpaid(penId)).toBe(true)
    expect(breeding.getJobs()).toHaveLength(0)
    wallet.addMoney(500)
    runCycles(1)
    expect(assistant.isUnpaid(penId)).toBe(false)
    expect(breeding.getJobs()).toHaveLength(1)
  })

  it('pays a wage every cycle', () => {
    const { assistant, wallet, penId } = setup()
    assistant.hire(penId)
    const before = wallet.getBalance()
    for (let i = 1; i <= 3; i++) assistant.tick(i * CYCLE)
    expect(wallet.getBalance()).toBe(before - 3 * A.WAGE_PER_CYCLE)
  })

  it('is let go when the pen loses its den', () => {
    const { assistant, grid, penId } = setup()
    assistant.hire(penId, WINGS)
    expect(grid.removeProp({ x: 1, z: 1 }, 'den')).toBe(true)
    assistant.tick(CYCLE)
    expect(assistant.hasAssistant(penId)).toBe(false)
  })

  it('survives save and reload, and ignores junk', () => {
    const { assistant, penId } = setup()
    const target: Requirement[] = [
      { kind: 'part', value: 'wings' },
      { kind: 'tier', value: 2 },
    ]
    assistant.hire(penId, target)
    const snap = JSON.parse(JSON.stringify(assistant.serialize()))

    const other = setup().assistant
    expect(other.restore(snap)).toBe(true)
    expect(other.hasAssistant(penId)).toBe(true)
    expect(other.getTarget(penId)).toEqual(target)

    expect(other.restore(null)).toBe(false)
    expect(other.restore({ version: 2, assistants: [] })).toBe(false)
    expect(
      other.restore({
        version: 1,
        assistants: [
          { penId: '', target: [] },
          { penId: 'pen-1', target: [{ kind: 'colour', value: 'red' }, { kind: 'tier' }] },
        ],
      })
    ).toBe(true)
    expect(other.getAssistants()).toEqual(['pen-1'])
    expect(other.getTarget('pen-1')).toEqual([])
  })

  it('says what the assistant is doing', () => {
    const { assistant, add, penId, wallet } = setup()
    expect(assistant.describeStatus(penId)).toBe('')
    const a = add(genome(1, 1))
    const b = add(genome(2, 1))
    assistant.hire(penId)
    expect(assistant.describeStatus(penId)).toMatch(/Pick a target/)
    assistant.setTarget(penId, [{ kind: 'size', value: 'huge' }])
    expect(assistant.describeStatus(penId)).toMatch(/No pair/)
    assistant.setTarget(penId, WINGS)
    const status = assistant.describeStatus(penId)
    expect(status).toContain(a.name)
    expect(status).toContain(b.name)
    expect(status).toMatch(/% of their young match/)
    wallet.removeMoney(wallet.getBalance())
    assistant.tick(CYCLE)
    expect(assistant.describeStatus(penId)).toMatch(/missed their wage/)
  })
})

describe('assistant targets', () => {
  const contracts = [
    {
      requirements: [
        { kind: 'archetype', value: 'aquatic' },
        { kind: 'part', value: 'tail' },
      ] as Requirement[],
    },
  ]

  it('lists contract asks first, then traits the pen has, then rarity tiers', () => {
    const residents = [genome(1, 1), { ...genome(2, 0), size: 'large' as const }]
    const options = assistantTargets(residents, contracts)
    expect(options[0]).toEqual({ id: '', label: 'No target (does not breed)', target: [] })
    expect(options[1].label).toBe('Contract: aquatic · has tail')
    expect(options[1].id).toBe('archetype:aquatic+part:tail')
    const ids = options.map((o) => o.id)
    expect(ids).toContain('archetype:terrestrial')
    expect(ids).toContain('size:medium')
    expect(ids).toContain('size:large')
    expect(ids).toContain('part:wings')
    expect(ids).toContain('tier:1')
    expect(ids).toContain('tier:4')
    expect(ids).not.toContain('archetype:aquatic')
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('keeps the current target even if nobody has it', () => {
    const current: Requirement[] = [{ kind: 'part', value: 'horns' }]
    const options = assistantTargets([genome(3, 0)], [], current)
    expect(options.map((o) => o.id)).toContain(targetId(current))
  })

  it('lists no part nobody in the pen has', () => {
    const ids = assistantTargets([genome(3, 0)], []).map((o) => o.id)
    expect(ids).not.toContain('part:wings')
  })
})
