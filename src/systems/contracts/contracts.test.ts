import { describe, expect, it } from 'vitest'
import { GAME_CONFIG } from '../../core/constants'
import { generateGenome } from '../creatures/genome'
import { Roster } from '../roster'
import {
  type Contract,
  ContractBoard,
  describeContract,
  generateContract,
  matchesContract,
} from './index'

const C = GAME_CONFIG.ECONOMY.CONTRACTS

function setup(seed = 7) {
  const roster = new Roster()
  const paid: Array<[number, string]> = []
  const board = new ContractBoard(roster, { addMoney: (n, r) => paid.push([n, r ?? '']) }, seed)
  board.tick(0)
  return { roster, board, paid }
}

/** An owned adult built to satisfy a contract: the template the contract came from. */
function matchFor(contract: Contract, seed: number) {
  // Search seeds until a genome meets every requirement (the generator guarantees one exists).
  for (let s = 1; s < 200_000; s++) {
    const g = generateGenome(s + seed)
    if (matchesContract(contract, { genome: g, ageStage: 'adult' })) return g
  }
  throw new Error('no match found')
}

describe('contract generation', () => {
  it('is deterministic and satisfiable by construction', () => {
    for (let n = 1; n <= 30; n++) {
      const a = generateContract(99, n, n % 4, 0)
      const b = generateContract(99, n, n % 4, 0)
      expect(a).toEqual(b)
      expect(a.requirements.length).toBeGreaterThan(0)
      expect(a.reward).toBeGreaterThan(0)
    }
  })

  it('asks for more as the slot number rises', () => {
    const counts = [0, 1, 2, 3].map((slot) => {
      let total = 0
      for (let n = 1; n <= 40; n++) total += generateContract(5, n, slot, 0).requirements.length
      return total / 40
    })
    expect(counts[0]).toBeLessThan(counts[3])
  })

  it('describes requirements in plain words', () => {
    const text = describeContract(generateContract(1, 1, 3, 0))
    expect(text.length).toBeGreaterThan(3)
  })
})

describe('harder contracts as the park grows', () => {
  const T = C.BY_TIER
  const at = (level: number, n: number, slot = 0) => generateContract(7, n, slot, 0, level)
  const tierAsk = (c: Contract) =>
    c.requirements.find((r) => r.kind === 'tier')?.value as number | undefined

  it('leaves Settler, Keeper and Curator contracts as they were', () => {
    for (let n = 1; n <= 20; n++) {
      expect(at(0, n)).toEqual(generateContract(7, n, 0, 0))
      expect(at(1, n)).toEqual(at(0, n))
      expect(at(2, n)).toEqual(at(0, n))
    }
  })

  it('asks for a rarer creature and more traits at Director and Legend, and pays more', () => {
    for (const level of [3, 4]) {
      const minTier = level === 3 ? 1 : 2 // uncommon, then rare
      for (let n = 1; n <= 20; n++) {
        for (let slot = 0; slot < C.BOARD_SLOTS; slot++) {
          const easy = at(0, n, slot)
          const hard = at(level, n, slot)
          expect(tierAsk(hard)).toBeGreaterThanOrEqual(minTier)
          expect(hard.requirements.length).toBeGreaterThanOrEqual(easy.requirements.length)
          expect(hard.requirements.length).toBeLessThanOrEqual(
            easy.requirements.length + T.EXTRA_REQUIREMENTS[level]
          )
          expect(hard.reward).toBeGreaterThan(easy.reward * T.REWARD_MULTIPLIER[level] * 0.999)
        }
      }
    }
  })

  it('adds the extra trait when the template has one to ask for', () => {
    const counts = Array.from({ length: 40 }, (_, i) => at(3, i + 1).requirements.length)
    expect(counts.some((n) => n === C.REQUIREMENTS_BY_SLOT[0] + T.EXTRA_REQUIREMENTS[3])).toBe(true)
  })

  it('treats tiers past the list as the last, and bad levels as Settler', () => {
    expect(at(9, 5)).toEqual(at(4, 5))
    expect(at(-2, 5)).toEqual(at(0, 5))
    expect(at(Number.NaN, 5)).toEqual(at(0, 5))
  })

  it('is still satisfiable at the top tier', () => {
    const c = at(4, 3)
    expect(matchesContract(c, { genome: matchFor(c, 0), ageStage: 'adult' })).toBe(true)
  })

  it('posts new contracts for the level the board is set to, leaving posted ones alone', () => {
    const { board } = setup()
    const before = board.getContracts().map((c) => c.id)
    board.setLevel(4)
    expect(board.getLevel()).toBe(4)
    board.tick(1)
    // The posted ones stay (a Legend board also opens a fifth slot beside them).
    expect(
      board
        .getContracts()
        .slice(0, C.BOARD_SLOTS)
        .map((c) => c.id)
    ).toEqual(before)
    board.tick(C.DURATION_TICKS)
    board.tick(C.DURATION_TICKS + C.REPLACE_DELAY_TICKS)
    const fresh = board.getContracts().slice(0, C.BOARD_SLOTS)
    expect(fresh).toHaveLength(C.BOARD_SLOTS)
    for (const c of fresh) {
      expect(before).not.toContain(c.id)
      expect(tierAsk(c)).toBeGreaterThanOrEqual(2)
    }
    board.setLevel(Number.NaN)
    expect(board.getLevel()).toBe(0)
  })
})

describe('contract board', () => {
  it('fills every slot on the first tick', () => {
    const { board } = setup()
    expect(board.getContracts()).toHaveLength(C.BOARD_SLOTS)
    expect(new Set(board.getContracts().map((c) => c.id)).size).toBe(C.BOARD_SLOTS)
  })

  it('posts a fifth contract once the park is a Legend, and keeps it through a save', () => {
    const legend = GAME_CONFIG.PARK_TIERS.findIndex((t) => t.id === 'legend')
    const { board, roster, paid } = setup()
    board.setLevel(legend - 1)
    board.tick(2)
    expect(board.activeSlots()).toBe(C.BOARD_SLOTS)
    expect(board.getContracts()).toHaveLength(C.BOARD_SLOTS)
    board.setLevel(legend)
    expect(board.activeSlots()).toBe(C.BOARD_SLOTS + 1)
    board.tick(3)
    expect(board.getContracts()).toHaveLength(C.BOARD_SLOTS + 1)
    const extra = board.getContracts()[C.BOARD_SLOTS]
    expect(extra.slot).toBe(C.BOARD_SLOTS)

    const other = new ContractBoard(roster, { addMoney: () => {} }, 42)
    expect(other.restore(JSON.parse(JSON.stringify(board.serialize())))).toBe(true)
    expect(other.get(extra.id)).toBeDefined()
    expect(paid).toEqual([])
  })

  it('replaces a contract when it expires', () => {
    const { board } = setup()
    const first = board.getContracts()[0]
    board.tick(first.expiresTick)
    expect(board.get(first.id)).toBeUndefined()
    board.tick(first.expiresTick + C.REPLACE_DELAY_TICKS)
    expect(board.getContracts()).toHaveLength(C.BOARD_SLOTS)
  })

  it('pays and removes the creature when fulfilled, then posts a new contract', () => {
    const { board, roster, paid } = setup()
    const contract = board.getContracts()[0]
    const owned = roster.add(matchFor(contract, 0), { ageStage: 'adult' })

    expect(board.getCandidates(contract.id).map((c) => c.id)).toContain(owned.id)
    const result = board.fulfil(contract.id, owned.id)
    expect(result.ok).toBe(true)
    expect(paid).toEqual([[contract.reward, `Contract ${contract.id}`]])
    expect(roster.has(owned.id)).toBe(false)
    expect(board.get(contract.id)).toBeUndefined()

    board.tick(C.REPLACE_DELAY_TICKS)
    expect(board.getContracts()).toHaveLength(C.BOARD_SLOTS)
  })

  it('refuses a creature that does not fit, a juvenile, or an unknown contract', () => {
    const { board, roster, paid } = setup()
    const contract = board.getContracts()[0]
    const good = matchFor(contract, 0)
    const young = roster.add(good, { ageStage: 'juvenile' })
    expect(board.fulfil(contract.id, young.id).ok).toBe(false)

    let wrong = generateGenome(1)
    for (let s = 1; matchesContract(contract, { genome: wrong, ageStage: 'adult' }); s++) {
      wrong = generateGenome(s)
    }
    const other = roster.add(wrong)
    expect(board.fulfil(contract.id, other.id).ok).toBe(false)
    expect(board.fulfil('nope', other.id).ok).toBe(false)
    expect(paid).toEqual([])
    expect(roster.has(other.id)).toBe(true)
  })

  it('round-trips through save and restore, and tolerates bad data', () => {
    const { board } = setup()
    board.tick(500)
    const snap = board.serialize()
    const { board: other } = setup(7)
    expect(other.restore(JSON.parse(JSON.stringify(snap)))).toBe(true)
    expect(other.getContracts()).toEqual(board.getContracts())

    expect(other.restore(null)).toBe(false)
    expect(other.restore({ version: 9 })).toBe(false)
    const junk = {
      version: 1,
      nextNumber: 'x',
      now: -4,
      slots: [{ id: 5 }, null, { id: 'a', requirements: [{ kind: 'zzz', value: 1 }] }],
    }
    expect(other.restore(junk)).toBe(true)
    expect(other.getContracts()).toEqual([])
    other.tick(0)
    expect(other.getContracts()).toHaveLength(C.BOARD_SLOTS)
  })

  it('does not repeat contract ids after a restore', () => {
    const { board } = setup()
    const ids = board.getContracts().map((c) => c.id)
    const { board: other } = setup(7)
    other.restore(board.serialize())
    board.tick(10_000)
    other.tick(10_000)
    expect(other.getContracts().map((c) => c.id)).toEqual(board.getContracts().map((c) => c.id))
    expect(
      ids.some((id) =>
        other
          .getContracts()
          .map((c) => c.id)
          .includes(id)
      )
    ).toBe(false)
  })
})

describe('a vet on the team', () => {
  it('raises what a buyer pays for the creatures they look after', () => {
    const { roster, board, paid } = setup()
    const contract = board.getContracts().find((c) => c !== null) as Contract
    const mine = roster.add(matchFor(contract, 0), { ageStage: 'adult' })
    board.setCreatureBonus((id) => (id === mine.id ? 0.25 : 0))
    const reward = Math.round(contract.reward * 1.25)
    expect(board.rewardFor(contract, mine.id)).toBe(reward)
    expect(board.fulfil(contract.id, mine.id)).toMatchObject({ ok: true, reward })
    expect(paid[0][0]).toBe(reward)
  })
})
