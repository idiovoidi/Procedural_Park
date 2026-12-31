import { ENCOUNTER } from '@core/constants/encounter-config'
import { createSeededRandom, type Genome, generateGenome } from '@systems/creatures/genome'
import { describe, expect, it } from 'vitest'
import {
  type Foe,
  fightingWorth,
  Partner,
  type PartnerSenses,
  partnerStrikes,
  REACH_M,
  type Senses,
  WildOne,
  wildStrikes,
} from './index'

const { KIT } = ENCOUNTER
const STEP = 1 / 30

const genome = (seed: number, changes: Partial<Genome> = {}): Genome => ({
  ...generateGenome(seed),
  ...changes,
})
const plain = (seed: number, changes: Partial<Genome> = {}): Genome =>
  genome(seed, { rarity: 0.1, size: 'medium', temperament: 'curious', ...changes })

interface Options {
  partner?: Genome
  /** The player uses darts as fast as they load, and the net whenever it is back. */
  darts?: boolean
  nets?: boolean
  /** The player steps out of the way of charges. */
  dodges?: boolean
  seconds?: number
}

/** A whole fight in the flat: the player stands six metres off. */
function fight(wildGenome: Genome, options: Options) {
  const wild = new WildOne(wildGenome)
  const partner = options.partner ? new Partner(options.partner) : null
  const rand = createSeededRandom(1)
  const at = { wild: { x: 0, z: 0 }, partner: { x: 2, z: 6 }, player: { x: 0, z: 7 } }
  const facing = { wild: 0, partner: Math.PI }
  let [darts, nets, bumps, open] = [0, 0, 0, 0]
  let [dartIn, netIn, sidestep] = [0, 0, 0]
  let t = 0
  const go = (p: { x: number; z: number }, m: { heading: number; pace: number }) => {
    p.x += Math.sin(m.heading) * m.pace * STEP
    p.z += Math.cos(m.heading) * m.pace * STEP
  }
  for (; t < (options.seconds ?? 120); t += STEP) {
    if (wild.getMood() === 'wornOut' || (partner && partner.getStrength() <= 0)) break
    const foe: Foe | null = partner && {
      ...at.partner,
      reach: REACH_M[partner.genome.size],
    }
    const senses: Senses = {
      self: at.wild,
      facing: facing.wild,
      player: at.player,
      running: false,
      threat: true,
      foe,
      canStand: () => true,
    }
    const move = wild.step(STEP, senses)
    go(at.wild, move)
    facing.wild = move.face
    if (wild.isOpen()) open += STEP
    for (const event of wild.takeEvents()) {
      if (event === 'struck' && partner) {
        const hit = wildStrikes(wild, partner, rand)
        if (hit) partner.hurt(hit.damage)
      }
      if (event === 'bumped') bumps++
      if (event === 'charged' && options.dodges) sidestep = 0.5
    }
    if (sidestep > 0) {
      sidestep -= STEP
      at.player.x += 5 * STEP
    }
    if (partner) {
      const s: PartnerSenses = {
        self: at.partner,
        facing: facing.partner,
        player: at.player,
        playerFacing: Math.PI,
        foe: { ...at.wild, reach: REACH_M[wildGenome.size], down: false },
        canStand: () => true,
      }
      const step = partner.step(STEP, s)
      go(at.partner, step)
      facing.partner = step.face
      for (const event of partner.takeEvents()) {
        if (event !== 'struck') continue
        const hit = partnerStrikes(partner, wild, rand)
        if (hit) wild.hurt(hit.damage, at.partner, at.wild)
      }
    }
    dartIn -= STEP
    netIn -= STEP
    const close = Math.hypot(at.wild.x - at.player.x, at.wild.z - at.player.z) < 18
    if (options.darts && dartIn <= 0 && close) {
      wild.dart(at.player, at.wild)
      darts++
      dartIn = KIT.DART_AGAIN_S
    }
    if (options.nets && netIn <= 0 && close && wild.net()) {
      nets++
      netIn = KIT.NET_AGAIN_S
    }
  }
  return {
    won: wild.getMood() === 'wornOut',
    seconds: t,
    left: partner?.getStrength() ?? 1,
    darts,
    nets,
    bumps,
    open,
  }
}

const many = (n: number, one: (i: number) => ReturnType<typeof fight>) => {
  const all = Array.from({ length: n }, (_, i) => one(i))
  const mean = (pick: (r: (typeof all)[0]) => number) => all.reduce((s, r) => s + pick(r), 0) / n
  return {
    won: mean((r) => (r.won ? 1 : 0)),
    seconds: mean((r) => r.seconds),
    left: mean((r) => (r.won ? r.left : 0)),
    darts: mean((r) => r.darts),
    bumps: mean((r) => r.bumps),
  }
}

const TEMPERS = ['shy', 'curious', 'playful', 'aggressive', 'territorial'] as const
/** Forty fights of everyday partners against wild ones of this rarity and temper. */
const bouts = (rarity: number, temperament: Genome['temperament'], options: Options) =>
  many(40, (i) =>
    fight(genome(i * 7 + 3, { rarity, temperament }), {
      ...options,
      partner: options.partner && genome(i * 13 + 5, { rarity: 0.2 }),
    })
  )
const PARTNER = plain(1)
const PLAYER = { darts: true, nets: true, dodges: true }

describe('fighting side by side', () => {
  it('is a fair fight for the partner alone, and harder against rare ones', () => {
    for (const temperament of ['curious', 'aggressive'] as const) {
      const common = bouts(0.1, temperament, { partner: PARTNER })
      const legendary = bouts(0.95, temperament, { partner: PARTNER })
      expect(common.won).toBeGreaterThan(0.6)
      expect(legendary.won).toBeLessThan(0.6)
      expect(legendary.won).toBeGreaterThan(0.2)
      expect(common.seconds).toBeGreaterThan(12)
    }
  })

  it('goes better, faster and with more to spare when the player does their part', () => {
    for (const temperament of TEMPERS) {
      const alone = bouts(0.7, temperament, { partner: PARTNER })
      const both = bouts(0.7, temperament, { partner: PARTNER, ...PLAYER })
      expect(both.won).toBeGreaterThan(0.9)
      expect(both.won).toBeGreaterThanOrEqual(alone.won)
      expect(both.seconds).toBeLessThan(alone.seconds * 0.8)
      expect(both.seconds).toBeGreaterThan(5)
      expect(both.left).toBeGreaterThanOrEqual(alone.left)
    }
  })

  it('can be done with darts alone, but slowly and for more than a crate costs', () => {
    const solo = bouts(0.1, 'aggressive', PLAYER)
    const both = bouts(0.1, 'aggressive', { partner: PARTNER, ...PLAYER })
    expect(solo.won).toBe(1)
    expect(solo.seconds).toBeGreaterThan(both.seconds * 2)
    expect(solo.darts * KIT.DART_COST).toBeGreaterThan(50)
    // Shy ones are off before the darts tell
    expect(bouts(0.1, 'shy', PLAYER).won).toBeLessThan(0.4)
  })

  it('comes out the same every time', () => {
    const run = () =>
      fight(plain(9, { temperament: 'aggressive' }), { partner: plain(4), ...PLAYER })
    expect(run()).toEqual(run())
  })
})

describe('the net and the darts', () => {
  const self = { x: 0, z: 0 }
  const player = { x: 0, z: 6 }
  const senses = (changes: Partial<Senses> = {}): Senses => ({
    self,
    facing: 0,
    player,
    running: false,
    threat: true,
    foe: null,
    canStand: () => true,
    ...changes,
  })
  const held = (g: Genome) => {
    const wild = new WildOne(g)
    expect(wild.net()).toBe(true)
    let t = 0
    for (; wild.getMood() === 'netted'; t += STEP) {
      expect(wild.isOpen()).toBe(true)
      expect(wild.step(STEP, senses()).pace === 0 || wild.getMood() !== 'netted').toBe(true)
    }
    expect(wild.takeEvents()).toContain('freed')
    return t
  }

  it('holds small and gentle ones longest', () => {
    expect(held(plain(1, { size: 'tiny' }))).toBeGreaterThan(held(plain(1, { size: 'huge' })) * 2)
    expect(held(plain(1))).toBeGreaterThan(held(plain(1, { temperament: 'aggressive' })))
    expect(held(plain(1))).toBeLessThan(KIT.NET_AGAIN_S)
  })

  it('stops a charge, and makes every hit count for more', () => {
    const wild = new WildOne(plain(3, { temperament: 'aggressive' }))
    for (let t = 0; wild.getMood() !== 'charging' && t < 10; t += STEP) wild.step(STEP, senses())
    const partner = new Partner(plain(8))
    const roll = () => 0.99
    partner.isFirstHit()
    const before = partnerStrikes(partner, wild, roll)
    wild.net()
    const after = partnerStrikes(partner, wild, roll)
    expect(after?.open).toBe(true)
    expect(after?.damage).toBeGreaterThan((before?.damage ?? 0) * 1.3)
  })

  it('has nothing to hold once it is down or in a crate', () => {
    const wild = new WildOne(plain(3))
    wild.hurt(1e4, player, self)
    expect(wild.net()).toBe(false)
    expect(wild.dart(player, self)).toBe(0)
  })

  it('slows a creature down with a dart', () => {
    const run = (dart: boolean) => {
      const wild = new WildOne(plain(3, { temperament: 'shy' }))
      wild.hurt(1, player, self)
      if (dart) wild.dart(player, self)
      return wild.step(STEP, senses()).pace
    }
    expect(run(true)).toBeLessThan(run(false) * 0.7)
  })
})

describe('the partner', () => {
  const senses = (changes: Partial<PartnerSenses> = {}): PartnerSenses => ({
    self: { x: 0, z: 0 },
    facing: 0,
    player: { x: 0, z: 12 },
    playerFacing: 0,
    foe: null,
    canStand: () => true,
    ...changes,
  })

  it('walks with the player and stops beside them', () => {
    const partner = new Partner(plain(4))
    const s = senses()
    for (let t = 0; t < 12; t += STEP) {
      const m = partner.step(STEP, s)
      s.self = {
        x: s.self.x + Math.sin(m.heading) * m.pace * STEP,
        z: s.self.z + Math.cos(m.heading) * m.pace * STEP,
      }
    }
    const away = Math.hypot(s.self.x - s.player.x, s.self.z - s.player.z)
    expect(away).toBeLessThan(3.5)
    expect(away).toBeGreaterThan(1)
    expect(partner.takeEvents()).toEqual([])
  })

  it('says so when it is left far behind', () => {
    const partner = new Partner(plain(4))
    partner.step(STEP, senses({ player: { x: 0, z: 90 } }))
    expect(partner.takeEvents()).toContain('lost')
  })

  it('leaves one that is down alone, and makes room for the crate', () => {
    const partner = new Partner(plain(4))
    const foe = { x: 0, z: 0, reach: 0.7, down: true }
    // Between the player and the creature: the worst place to be
    const self = { x: 0.1, z: 1.2 }
    const player = { x: 0, z: 7 }
    let pace = 0
    for (let t = 0; t < 5; t += STEP) {
      const move = partner.step(STEP, senses({ foe, self, player }))
      pace = move.pace
      self.x += Math.sin(move.heading) * pace * STEP
      self.z += Math.cos(move.heading) * pace * STEP
    }
    expect(partner.takeEvents()).toEqual([])
    expect(partner.getDoing()).toBe('guard')
    expect(pace).toBe(0)
    expect(Math.hypot(self.x, self.z)).toBeGreaterThan(2)
    expect(Math.abs(Math.atan2(self.x, self.z))).toBeGreaterThan(ENCOUNTER.PARTNER.CLEAR_RAD)
  })

  it('goes round to the side instead of standing in the line of a throw', () => {
    const partner = new Partner(plain(4))
    const foe = { x: 0, z: 0, reach: 0.7, down: false }
    const self = { x: 0.3, z: 5 }
    for (let t = 0; t < 4; t += STEP) {
      const move = partner.step(STEP, senses({ foe, self, player: { x: 0, z: 7 } }))
      self.x += Math.sin(move.heading) * move.pace * STEP
      self.z += Math.cos(move.heading) * move.pace * STEP
    }
    expect(Math.abs(Math.atan2(self.x, self.z))).toBeGreaterThan(0.7)
    expect(partner.takeEvents()).toContain('struck')
  })

  it('is worn out at worst, and rests once things are quiet', () => {
    const partner = new Partner(plain(4))
    partner.hurt(partner.stats.maxHp / 2)
    for (let t = 0; t < 30; t += STEP) partner.step(STEP, senses())
    expect(partner.getStrength()).toBeGreaterThan(0.8)
    partner.hurt(1e5)
    expect(partner.getStrength()).toBe(0)
    expect(partner.takeEvents()).toEqual(['wornOut'])
    expect(partner.step(STEP, senses()).pace).toBe(0)
  })

  it('is offered strongest first', () => {
    const big = plain(4, { size: 'large', temperament: 'aggressive' })
    expect(fightingWorth(big)).toBeGreaterThan(fightingWorth({ ...big, size: 'tiny' }))
  })
})
