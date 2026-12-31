import { EVOLUTION } from '@core/constants/evolution-config'
import { CurrencyManager } from '@systems/currency'
import { MapManager } from '@systems/maps'
import { describe, expect, it } from 'vitest'
import type { GameSystems } from '../SystemsCoordinator'
import { KINLANDS_ID, KinlandsManager } from './KinlandsManager'

const { SEASON_TICKS, MAX_CATCH_UP } = EVOLUTION

function setUp() {
  const maps = new MapManager()
  const kinlands = new KinlandsManager(maps)
  kinlands.initialize({} as GameSystems)
  const open = async () => {
    const paid = maps.unlock(KINLANDS_ID, new CurrencyManager(1e6), { ownedSpecies: 99, tier: 9 })
    expect(paid.ok).toBe(true)
    return await loaded(kinlands)
  }
  return { maps, kinlands, open }
}

async function loaded(kinlands: KinlandsManager) {
  await expect.poll(() => kinlands.getSession(), { timeout: 10000 }).not.toBeNull()
  const session = kinlands.getSession()
  if (!session) throw new Error('not loaded')
  return session
}

describe('KinlandsManager', () => {
  it('neither loads nor saves anything until the world is opened', () => {
    const { kinlands } = setUp()
    for (let i = 0; i < 100; i++) kinlands.tick()
    kinlands.update(0.016)
    expect(kinlands.getSession()).toBeNull()
    expect(kinlands.serialize()).toBeUndefined()
    expect(kinlands.use()).toBe(false)
    expect(kinlands.prompt()).toBeNull()
  })

  it('lives a season every so many ticks of the park clock, wherever the player is', async () => {
    const { kinlands, open } = setUp()
    const session = await open()
    for (let i = 0; i < 20; i++) kinlands.update(0.016)
    const { season } = session.getWorld()
    for (let i = 0; i < SEASON_TICKS * 3; i++) kinlands.tick()
    kinlands.update(0.016)
    expect(session.getWorld().season).toBe(season + 3)
  })

  it('goes on exactly where it was after a save and a reload', async () => {
    const first = setUp()
    const session = await first.open()
    session.addTicks(SEASON_TICKS * 80 + 7)
    for (let i = 0; i < 30; i++) first.kinlands.update(0.016)
    const save = JSON.parse(JSON.stringify(first.kinlands.serialize()))

    const second = setUp()
    second.maps.restore(first.maps.serialize())
    expect(second.kinlands.restore(save)).toBe(true)
    const again = await loaded(second.kinlands)
    expect(again.getWorld().season).toBe(session.getWorld().season)
    expect(second.kinlands.serialize()).toEqual(first.kinlands.serialize())
    for (const s of [session, again]) {
      s.addTicks(SEASON_TICKS * 40)
      for (let i = 0; i < 10; i++) s.update(0.016)
    }
    expect(second.kinlands.serialize()).toEqual(first.kinlands.serialize())
  })

  it('counts time that passes before its save is opened', () => {
    const { kinlands } = setUp()
    const world = { made: 'up' }
    kinlands.restore({ world, ticks: 5 })
    kinlands.tick()
    expect(kinlands.serialize()).toEqual({ world, ticks: 6 })
  })

  it('begins afresh when a save says nothing sensible, or nothing at all', async () => {
    for (const bad of [
      undefined,
      null,
      'x',
      {},
      { world: null, ticks: 1 },
      { world: {}, ticks: 1 },
    ]) {
      const { maps, kinlands } = setUp()
      maps.unlock(KINLANDS_ID, new CurrencyManager(1e6), { ownedSpecies: 99, tier: 9 })
      kinlands.restore(bad)
      const session = await loaded(kinlands)
      expect(session.getWorld().population()).toBeGreaterThan(0)
    }
  })

  it('never works through more than so many missed seasons', async () => {
    const { open } = setUp()
    const session = await open()
    session.addTicks(SEASON_TICKS * 1e6)
    for (let i = 0; i < MAX_CATCH_UP; i++) session.update(0.016)
    expect(session.getWorld().season).toBeLessThanOrEqual(MAX_CATCH_UP + EVOLUTION.HEAD_START)
  })
})
