import { WEAPONS, type WeaponId } from '@core/constants/weapon-config'
import { type Genome, generateGenome } from '@systems/creatures/genome'
import { type Body, type Senses, WildOne } from '@systems/encounter'
import { describe, expect, it } from 'vitest'
import {
  type Act,
  Arsenal,
  arrowDamage,
  arrowSpeed,
  fan,
  firstHit,
  flyOn,
  meets,
  newHandlings,
  pelletDamage,
  weigh,
} from './index'

const { spear, bow, thumper, rifle, HIT, DEATH } = WEAPONS
const STEP = 1 / 60
const genome = (seed: number, changes: Partial<Genome> = {}): Genome => ({
  ...generateGenome(seed),
  ...changes,
})
const plain = (seed: number, changes: Partial<Genome> = {}): Genome =>
  genome(seed, { rarity: 0.1, size: 'medium', temperament: 'curious', scales: false, ...changes })
const flat = () => 0
const body = (x: number, z: number, changes: Partial<Body> = {}): Body => ({
  x,
  z,
  low: 0,
  high: 1.5,
  radius: 0.6,
  ...changes,
})
const eye = { x: 0, y: 1.6, z: 0 }

describe('how each weapon handles', () => {
  const run = (id: WeaponId) => {
    const weapon = newHandlings()[id]
    const acts: Act['type'][] = []
    const wait = (seconds: number) => {
      for (let t = 0; t < seconds - 1e-9; t += STEP) {
        weapon.update(STEP)
        acts.push(...weapon.takeActs().map((a) => a.type))
      }
    }
    return { weapon, acts, wait }
  }

  it('thrusts a spear on a tap, and throws it after a long hold', () => {
    const { weapon, acts, wait } = run('spear')
    weapon.press()
    weapon.release()
    wait(1)
    expect(acts).toEqual(['thrust'])
    weapon.press()
    wait(1)
    expect(weapon.drawn()).toBe(1)
    weapon.release()
    wait(0.1)
    expect(acts).toEqual(['thrust', 'thrust', 'throw'])
    expect(weapon.left()).toBe(0)
    // Empty hands until it is fetched, or comes back by itself
    weapon.press()
    weapon.release()
    wait(0.1)
    expect(acts.at(-1)).toBe('empty')
    wait(spear.RETURNS_S)
    expect(weapon.left()).toBeNull()
  })

  it('shoots an arrow only from a drawn bow, and runs out of them', () => {
    const { weapon, acts, wait } = run('bow')
    weapon.press()
    wait(0.05)
    weapon.release()
    wait(0.05)
    expect(acts).toEqual([])
    for (let i = 0; i < bow.ARROWS; i++) {
      weapon.press()
      wait(bow.DRAW_S * 0.5)
      weapon.release()
      wait(bow.NOCK_S + 0.05)
    }
    expect(acts.filter((a) => a === 'loose')).toHaveLength(bow.ARROWS)
    const left = weapon.left() ?? 0
    expect(left).toBeLessThan(3)
    wait(bow.NEW_ARROW_S * bow.ARROWS)
    expect(weapon.left()).toBe(bow.ARROWS)
  })

  it('fires the thumper once a press, with a long wait to load', () => {
    const { weapon, acts, wait } = run('thumper')
    weapon.press()
    wait(1)
    weapon.release()
    weapon.press()
    wait(0.5)
    expect(acts).toEqual(['shot'])
    weapon.release()
    // Pressed just before it is ready still counts
    wait(thumper.RELOAD_S - 1.5 - 0.1)
    weapon.press()
    weapon.release()
    wait(0.3)
    expect(acts).toEqual(['shot', 'shot'])
  })

  it('keeps the rifle firing while held until it is too hot, then lets it cool', () => {
    const { weapon, acts, wait } = run('rifle')
    weapon.press()
    wait(rifle.SHOTS_TO_HOT * rifle.AGAIN_S + 0.4)
    expect(acts.filter((a) => a === 'shot')).toHaveLength(rifle.SHOTS_TO_HOT)
    expect(acts).toContain('overheated')
    weapon.release()
    wait(rifle.COOL_S + rifle.COOL_AFTER_S)
    weapon.press()
    wait(0.05)
    expect(acts.filter((a) => a === 'shot')).toHaveLength(rifle.SHOTS_TO_HOT + 1)
  })

  it('forgets what was started when it is put away', () => {
    const { weapon, acts, wait } = run('bow')
    weapon.press()
    wait(1)
    weapon.cancel()
    weapon.release()
    wait(0.2)
    expect(acts).toEqual([])
    expect(weapon.left()).toBe(bow.ARROWS)
  })
})

describe('where shots go', () => {
  it('meets a body from the side, from above, and not past its edge', () => {
    const a = { x: 0, y: 1, z: 0 }
    expect(meets(a, { x: 0, y: 1, z: 10 }, body(0, 5))).toBeCloseTo(0.44)
    expect(meets(a, { x: 0, y: 1, z: 10 }, body(0.7, 5))).toBeNull()
    expect(meets(a, { x: 0, y: 1, z: 10 }, body(0.7, 5), 0.2)).not.toBeNull()
    expect(meets({ x: 0, y: 5, z: 5 }, { x: 0, y: 0, z: 5 }, body(0, 5))).toBeCloseTo(0.7)
    expect(meets({ x: 0, y: 3, z: 0 }, { x: 0, y: 3, z: 10 }, body(0, 5))).toBeNull()
  })

  it('stops at whatever comes first, the ground included', () => {
    const far = { x: 0, y: 1.6, z: 40 }
    const two = [
      ['back', body(0, 20, { high: 3 })],
      ['front', body(0, 9, { high: 3 })],
    ] as const
    const hit = firstHit(eye, far, two, flat)
    expect(hit).toMatchObject({ on: 'body', target: 'front' })
    const hill = (_: number, z: number) => (z > 5 ? 4 : 0)
    expect(firstHit(eye, far, two, hill)).toMatchObject({ on: 'ground' })
    expect(firstHit(eye, { x: 0, y: 0.5, z: 5 }, [], flat)).toBeNull()
  })

  it('never lets anything fast slip through a thin body', () => {
    for (let z = 3; z < 40; z += 0.37) {
      const arrow = {
        at: { ...eye },
        velocity: { x: 0, y: 0, z: arrowSpeed(1) },
        gravity: 0,
        assist: 0,
        seconds: 0,
      }
      let hit = null
      while (!hit && arrow.seconds < 2)
        hit = flyOn(arrow, 0.1, [['it', body(0, z, { radius: 0.05, high: 3 })]], flat)
      expect(hit).toMatchObject({ on: 'body' })
    }
  })

  it('spreads a blast evenly round the look', () => {
    const look = { x: 0.6, y: 0.1, z: Math.sqrt(1 - 0.36 - 0.01) }
    const ways = fan(look, thumper.PELLETS, thumper.SPREAD_RAD, 0.3)
    expect(ways).toHaveLength(thumper.PELLETS)
    for (const w of ways) {
      expect(Math.hypot(w.x, w.y, w.z)).toBeCloseTo(1)
      expect(Math.acos(w.x * look.x + w.y * look.y + w.z * look.z)).toBeLessThan(
        thumper.SPREAD_RAD * 1.01
      )
    }
  })
})

describe('what a hit takes', () => {
  it('counts for more drawn further, closer up, unseen, and against one that is held', () => {
    expect(arrowDamage(1)).toBeGreaterThan(arrowDamage(0.3) * 2)
    expect(pelletDamage(2)).toBe(thumper.PELLET)
    expect(pelletDamage(14)).toBeLessThan(thumper.PELLET * 0.6)
    expect(pelletDamage(30)).toBe(0)
    const wild = new WildOne(plain(3))
    expect(weigh(10, wild)).toEqual({ damage: 10 * HIT.UNSEEN, strong: true })
    wild.startle({ x: 0, z: 5 }, { x: 0, z: 0 })
    expect(weigh(10, wild)).toEqual({ damage: 10, strong: false })
    wild.stagger(1)
    expect(weigh(10, wild)).toEqual({ damage: 10 * HIT.OPEN, strong: true })
    const armoured = new WildOne(plain(3, { scales: true as never }))
    expect(weigh(10, armoured).damage).toBeLessThan(10 * HIT.UNSEEN)
  })
})

describe('dying', () => {
  const self = { x: 0, z: 0 }
  const player = { x: 0, z: 6 }
  const senses: Senses = {
    self,
    facing: 0,
    player,
    running: false,
    threat: true,
    foe: null,
    canStand: () => true,
  }
  const down = () => {
    const wild = new WildOne(plain(3))
    wild.strike(1e4, player, self)
    return wild
  }
  const wait = (wild: WildOne, seconds: number) => {
    for (let t = 0; t < seconds; t += STEP) wild.step(STEP, senses)
  }

  it('is never a matter of one hit, however hard', () => {
    const wild = down()
    expect(wild.getMood()).toBe('wornOut')
    expect(wild.strike(1e4, player, self)).toBe(0)
    expect(wild.getMood()).toBe('wornOut')
    expect(wild.getLife()).toBe(1)
  })

  it('takes a weapon after the moment of mercy; nets, darts and bites never do it', () => {
    const wild = down()
    wait(wild, DEATH.MERCY_S + 0.1)
    expect(wild.isMortal()).toBe(true)
    expect(wild.hurt(1e4, player, self)).toBe(0)
    expect(wild.dart(player, self)).toBe(0)
    expect(wild.net()).toBe(false)
    expect(wild.getMood()).toBe('wornOut')
    wild.takeEvents()
    expect(wild.strike(1, player, self)).toBeGreaterThan(0)
    expect(wild.getLife()).toBeLessThan(1)
    expect(wild.getMood()).toBe('wornOut')
    wild.strike(1e4, player, self)
    expect(wild.getMood()).toBe('dead')
    expect(wild.takeEvents()).toEqual(['died'])
  })

  it('is for good: nothing moves, hurts or crates it any more', () => {
    const wild = down()
    wait(wild, 2)
    wild.strike(1e4, player, self)
    wait(wild, 60)
    expect(wild.getMood()).toBe('dead')
    expect(wild.strike(50, player, self)).toBe(0)
    wild.stagger(1)
    wild.alarm(player, self)
    expect(wild.getMood()).toBe('dead')
    expect(wild.step(STEP, senses).pace).toBe(0)
  })

  it('is forgotten when it was let live: it gets up whole again', () => {
    const wild = down()
    wait(wild, 2)
    wild.strike(1, player, self)
    wait(wild, 30)
    expect(wild.getMood()).not.toBe('wornOut')
    expect(wild.getLife()).toBe(1)
    expect(wild.getStrength()).toBeGreaterThan(0)
  })
})

describe('a bang and a stagger', () => {
  const at = { x: 0, z: 0 }
  it('sends the gentle running and the fierce at you', () => {
    const shy = new WildOne(plain(2, { temperament: 'shy' }))
    shy.alarm({ x: 0, z: 30 }, at)
    expect(shy.getMood()).toBe('fleeing')
    const fierce = new WildOne(plain(2, { temperament: 'aggressive' }))
    fierce.alarm({ x: 0, z: 8 }, at)
    expect(fierce.getMood()).toBe('windup')
  })
  it('stops a charge', () => {
    const wild = new WildOne(plain(2, { temperament: 'aggressive' }))
    wild.alarm({ x: 0, z: 8 }, at)
    wild.stagger(1)
    expect(wild.isOpen()).toBe(true)
  })
})

describe('the arsenal', () => {
  it('starts with a spear and remembers what was bought and what died', () => {
    const mine = new Arsenal()
    expect(mine.list()).toEqual(['spear'])
    mine.add('rifle')
    mine.add('bow')
    mine.lose(77, 1000)
    const again = new Arsenal()
    expect(again.restore(JSON.parse(JSON.stringify(mine.serialize())))).toBe(true)
    expect(again.list()).toEqual(['spear', 'bow', 'rifle'])
    expect(again.isGone(77, 1000 + DEATH.GONE_TICKS - 1)).toBe(true)
    expect(again.isGone(77, 1000 + DEATH.GONE_TICKS)).toBe(false)
    expect(again.serialize().gone).toEqual([])
    expect(again.isGone(78, 0)).toBe(false)
  })

  it('puts up with bad data', () => {
    const mine = new Arsenal()
    mine.add('bow')
    for (const bad of [
      null,
      undefined,
      4,
      'x',
      [],
      { version: 2, owned: ['bow'] },
      { version: 1 },
    ]) {
      expect(mine.restore(bad)).toBe(false)
      expect(mine.list()).toEqual(['spear'])
    }
    const mixed = { version: 1, owned: ['bow', 'cannon', 3], gone: [[1, 2], 'x', [3], [4, null]] }
    expect(mine.restore(mixed)).toBe(true)
    expect(mine.serialize()).toEqual({ version: 1, owned: ['spear', 'bow'], gone: [[1, 2]] })
  })
})
