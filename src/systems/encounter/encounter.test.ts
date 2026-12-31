import { GAME_CONFIG } from '@core/constants'
import { ENCOUNTER } from '@core/constants/encounter-config'
import { type Genome, generateGenome } from '@systems/creatures/genome'
import { getRarityTier } from '@systems/economy'
import { describe, expect, it } from 'vitest'
import {
  type Body,
  type CatchState,
  catchChance,
  chanceWord,
  crateCost,
  flyStep,
  launch,
  predict,
  rollCrate,
  type Senses,
  WildOne,
} from './index'

const { MOOD, STRENGTH, CATCH } = ENCOUNTER

const genome = (changes: Partial<Genome> = {}): Genome => ({
  ...generateGenome(7),
  rarity: 0.1,
  size: 'medium',
  temperament: 'curious',
  ...changes,
})
const state = (changes: Partial<CatchState> = {}): CatchState => ({
  strength: 1,
  trust: 0,
  unseen: false,
  winded: false,
  netted: false,
  wornOut: false,
  breakouts: 0,
  spooked: false,
  ...changes,
})
const flat = () => 0

describe('the chance a crate holds', () => {
  it('goes up with every way of working on it', () => {
    const plain = catchChance(genome(), state())
    for (const better of [
      { strength: 0.5 },
      { trust: 0.5 },
      { unseen: true },
      { winded: true },
      { strength: 0, wornOut: true },
    ])
      expect(catchChance(genome(), state(better))).toBeGreaterThan(plain)
  })

  it('goes down with rarity, temper, crates it has broken and being spooked', () => {
    const open = state({ strength: 0.3 })
    const plain = catchChance(genome(), open)
    const tiers = [0.1, 0.5, 0.7, 0.85, 0.95].map((rarity) => catchChance(genome({ rarity }), open))
    expect(tiers).toEqual([...tiers].sort((a, b) => b - a))
    expect(new Set(tiers).size).toBe(5)
    expect(catchChance(genome({ temperament: 'aggressive' }), open)).toBeLessThan(plain)
    expect(catchChance(genome(), { ...open, breakouts: 2 })).toBeLessThan(plain)
    expect(catchChance(genome(), { ...open, spooked: true })).toBeLessThan(plain / 3)
  })

  it('is certain for one that trusts the player, and never certain otherwise', () => {
    const rare = genome({ rarity: 0.95, temperament: 'aggressive' })
    expect(catchChance(rare, state({ trust: 1 }))).toBe(1)
    const best = state({ strength: 0, trust: 0.99, unseen: true, winded: true, wornOut: true })
    expect(catchChance(genome(), best)).toBe(CATCH.MAX)
    expect(catchChance(rare, state({ breakouts: 9, spooked: true }))).toBe(CATCH.MIN)
  })

  it('copes with nonsense', () => {
    const odd = catchChance(genome(), state({ strength: Number.NaN, trust: -4, breakouts: -1 }))
    expect(odd).toBeGreaterThan(0)
    expect(odd).toBeLessThanOrEqual(CATCH.MAX)
  })

  it('has a word for every chance', () => {
    expect(chanceWord(1)).toBe('Trusts you')
    expect(chanceWord(0.8)).toBe('Very likely')
    expect(chanceWord(0)).toBe('Slim')
  })
})

describe('what happens to a crate', () => {
  it('is the same for the same creature and the same throw, so friends agree', () => {
    for (let nth = 1; nth < 6; nth++)
      expect(rollCrate(42, nth, 0.4)).toEqual(rollCrate(42, nth, 0.4))
  })

  it('holds as often as the chance says', () => {
    for (const chance of [0.1, 0.45, 0.8]) {
      let held = 0
      for (let seed = 0; seed < 4000; seed++) if (rollCrate(seed, 1, chance).holds) held++
      expect(held / 4000).toBeCloseTo(chance, 1)
    }
    expect(rollCrate(5, 1, 1)).toEqual({ holds: true, rocks: 1 })
  })

  it('rocks one to three times, more often when it was close', () => {
    const rocks = [1, 2, 3].map(() => 0)
    for (let seed = 0; seed < 900; seed++) {
      const roll = rollCrate(seed, 2, 0.3)
      expect(roll.rocks).toBeGreaterThanOrEqual(1)
      expect(roll.rocks).toBeLessThanOrEqual(3)
      if (!roll.holds) rocks[roll.rocks - 1]++
    }
    expect(Math.min(...rocks)).toBeGreaterThan(100)
  })

  it('costs a miss nothing, and never pays anything', () => {
    expect(crateCost('misses')).toBe(0)
    expect(crateCost('bursts')).toBeGreaterThan(0)
    expect(crateCost('holds')).toBe(GAME_CONFIG.ECONOMY.CAPTURE.CRATE_COST)
    expect(crateCost('bursts')).toBeLessThan(crateCost('holds'))
  })
})

describe('the throw', () => {
  const eye = { x: 0, y: 1.6, z: 0 }
  const ahead = { x: 0, y: 0, z: 1 }
  const at = (z: number, changes: Partial<Body> = {}): Body => ({
    x: 0,
    z,
    low: 0,
    high: 1.4,
    radius: 0.5,
    ...changes,
  })

  it('lands where the line said', () => {
    const path = predict(eye, ahead, flat, [])
    const flight = launch(eye, ahead)
    let landing = null
    while (!landing) landing = flyStep(flight, flat, [])
    expect(landing).toEqual({ on: 'ground' })
    expect(path.landing).toEqual(landing)
    expect(path.points[path.points.length - 1]).toEqual(flight.at)
  })

  it('reaches a creature ten metres off when looking straight at it', () => {
    const body = at(10)
    const look = { x: 0, y: -0.06, z: 0.998 }
    expect(predict(eye, look, flat, [['deer', body]]).landing).toEqual({
      on: 'creature',
      target: 'deer',
    })
  })

  it('goes further when thrown higher, and stops at the first creature in the way', () => {
    const up = { x: 0, y: Math.sin(0.5), z: Math.cos(0.5) }
    const end = (look: typeof up) => predict(eye, look, flat, []).points.at(-1)?.z ?? 0
    expect(end(up)).toBeGreaterThan(end(ahead) + 5)
    const both = [
      ['far', at(9)],
      ['near', at(6)],
    ] as const
    const down = { x: 0, y: -0.1, z: 0.995 }
    expect(predict(eye, down, flat, both).landing).toEqual({ on: 'creature', target: 'near' })
  })

  it('misses one to the side, and gives up over a bottomless drop', () => {
    expect(predict(eye, ahead, flat, [['deer', at(8, { x: 2 })]]).landing).toEqual({ on: 'ground' })
    const drop = predict(eye, ahead, () => Number.NEGATIVE_INFINITY, [])
    expect(drop.landing).toEqual({ on: 'nothing' })
  })
})

describe('a wild creature', () => {
  const STEP = 1 / 30

  /** Runs one creature with a player who stands still unless told otherwise. */
  function scene(changes: Partial<Genome>, player = { x: 0, z: 6 }) {
    const wild = new WildOne(genome(changes))
    const senses: Senses = {
      self: { x: 0, z: 0 },
      facing: 0,
      player,
      running: false,
      threat: true,
      foe: null,
      canStand: () => true,
    }
    const seen: string[] = []
    const run = (seconds: number) => {
      for (let t = 0; t < seconds; t += STEP) {
        const move = wild.step(STEP, senses)
        senses.self = {
          x: senses.self.x + Math.sin(move.heading) * move.pace * STEP,
          z: senses.self.z + Math.cos(move.heading) * move.pace * STEP,
        }
        senses.facing = move.face
        seen.push(...wild.takeEvents())
      }
    }
    const distance = () =>
      Math.hypot(senses.self.x - senses.player.x, senses.self.z - senses.player.z)
    return { wild, senses, seen, run, distance }
  }

  it('minds its own business until a crate comes out near it', () => {
    const s = scene({ temperament: 'shy' })
    s.senses.threat = false
    s.run(5)
    expect(s.wild.getMood()).toBe('calm')
    expect(s.wild.isSettled()).toBe(true)
    s.senses.threat = true
    s.run(0.1)
    expect(s.seen).toEqual(['noticed'])
  })

  it('can be come up on from behind, but not at a run', () => {
    const s = scene({ temperament: 'curious' }, { x: 0, z: -6 })
    s.run(1)
    expect(s.wild.getMood()).toBe('calm')
    s.senses.running = true
    s.run(0.1)
    expect(s.wild.getMood()).toBe('wary')
  })

  it('runs away if it is shy', () => {
    const s = scene({ temperament: 'shy' })
    const before = s.distance()
    s.run(4)
    expect(s.seen).toContain('fled')
    expect(s.distance()).toBeGreaterThan(before + 6)
  })

  it('stays and watches if it is curious', () => {
    const s = scene({ temperament: 'curious' })
    s.run(15)
    expect(s.seen).toEqual(['noticed'])
    expect(s.distance()).toBe(6)
  })

  it('winds up and charges if it is aggressive, and shoves a player who stands there', () => {
    const s = scene({ temperament: 'aggressive' })
    s.run(4)
    expect(s.seen).toEqual(['noticed', 'windup', 'charged', 'bumped'])
  })

  it('charges past a player who steps aside, and is out of breath after it', () => {
    const s = scene({ temperament: 'aggressive' })
    while (s.wild.getMood() !== 'charging') s.run(STEP)
    s.senses.player = { x: 4, z: 6 }
    while (s.wild.getMood() === 'charging') s.run(STEP)
    expect(s.seen).toContain('dodged')
    expect(s.wild.getMood()).toBe('winded')
    expect(s.wild.catchState(0).winded).toBe(true)
  })

  it('goes round what it cannot cross', () => {
    const s = scene({ temperament: 'shy' })
    s.senses.canStand = (_x, z) => z > -3
    s.run(6)
    expect(s.senses.self.z).toBeGreaterThan(-3.3)
    expect(Math.abs(s.senses.self.x)).toBeGreaterThan(3)
  })

  it('lies down when worn out, gets up again, and never dies', () => {
    const s = scene({ temperament: 'curious' })
    const { maxHp } = s.wild.stats
    expect(s.wild.hurt(maxHp * 0.4, s.senses.player, s.senses.self)).toBeCloseTo(maxHp * 0.4)
    expect(s.wild.getStrength()).toBeCloseTo(0.6)
    s.wild.hurt(maxHp * 5, s.senses.player, s.senses.self)
    expect(s.wild.getMood()).toBe('wornOut')
    expect(s.wild.getStrength()).toBe(0)
    expect(s.wild.hurt(10, s.senses.player, s.senses.self)).toBe(0)
    s.run(STRENGTH.WORN_OUT_S + 0.2)
    expect(s.wild.getStrength()).toBeCloseTo(STRENGTH.GETS_UP_WITH)
    expect(s.seen).toContain('gotUp')
  })

  it('recovers once it is left alone', () => {
    const s = scene({ temperament: 'curious' })
    s.wild.hurt(s.wild.stats.maxHp * 0.5, s.senses.player, s.senses.self)
    s.senses.threat = false
    s.senses.player = { x: 0, z: 80 }
    s.run(60)
    expect(s.wild.isSettled()).toBe(true)
  })

  it('is spooked after breaking out of a few crates, and gets over it', () => {
    const s = scene({ temperament: 'aggressive' })
    for (let i = 1; i <= MOOD.BREAKOUTS; i++) {
      expect(s.wild.shutIn()).toBe(i)
      expect(s.wild.getMood()).toBe('crated')
      s.wild.breakOut(s.senses.player, s.senses.self)
      expect(s.wild.isSpooked()).toBe(i === MOOD.BREAKOUTS)
    }
    expect(s.wild.getMood()).toBe('fleeing')
    s.senses.threat = false
    s.run(MOOD.SPOOKED_S + 1)
    expect(s.wild.isSpooked()).toBe(false)
  })

  it('does the same thing every time', () => {
    const run = () => {
      const s = scene({ temperament: 'playful' })
      s.run(12)
      return [s.seen, s.senses.self]
    }
    expect(run()).toEqual(run())
  })
})

describe('balance: catching by throwing alone', () => {
  /** Throw until it holds: coins spent and crates thrown, waiting out every spooked spell. */
  function hunt(g: Genome, worn: boolean) {
    let coins = 0
    let breakouts = 0
    let spells = 0
    for (let nth = 1; ; nth++) {
      const chance = catchChance(
        g,
        state({ strength: worn ? 0 : 1, wornOut: worn, unseen: breakouts === 0, breakouts })
      )
      if (rollCrate(g.seed, nth, chance).holds)
        return { coins: coins + crateCost('holds'), crates: nth, spells }
      coins += crateCost('bursts')
      if (++breakouts >= MOOD.BREAKOUTS) {
        breakouts = 0
        spells++
      }
    }
  }
  const average = (tier: number, worn: boolean) => {
    const rarity = [0.1, 0.5, 0.7, 0.85, 0.95][tier]
    const runs = Array.from({ length: 1500 }, (_, i) =>
      hunt({ ...generateGenome(i), rarity }, worn)
    )
    const mean = (pick: (r: (typeof runs)[0]) => number) =>
      runs.reduce((n, r) => n + pick(r), 0) / runs.length
    return { crates: mean((r) => r.crates), coins: mean((r) => r.coins) }
  }

  it('takes patience on fresh creatures, and more of it the rarer they are', () => {
    const fresh = [0, 1, 2, 3, 4].map((tier) => average(tier, false))
    for (let t = 1; t < 5; t++) expect(fresh[t].crates).toBeGreaterThan(fresh[t - 1].crates)
    expect(fresh[0].crates).toBeGreaterThan(4)
    expect(fresh[4].crates).toBeGreaterThan(12)
    expect(getRarityTier(0.95).index).toBe(4)
  })

  it('pays to wear one down first, without making it certain', () => {
    for (const tier of [0, 1, 2, 3, 4]) {
      const fresh = average(tier, false)
      const worn = average(tier, true)
      expect(worn.crates).toBeLessThan(fresh.crates / 2.5)
      expect(worn.coins).toBeLessThan(fresh.coins)
      expect(worn.crates).toBeGreaterThan(1.05)
    }
    expect(average(0, true).crates).toBeLessThan(1.6)
    expect(average(4, true).crates).toBeGreaterThan(2.5)
  })
})
