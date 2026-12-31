import { GAME_CONFIG } from '@core/constants'
import { shapesOverlap } from '@systems/layout'
import { parkFootprints } from '@systems/layout/park-sites'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { Shopkeeper } from './Shopkeeper'
import { COUNTER, fromStore, STAND } from './site'

const { NOTICE_RANGE_M, FORGET_RANGE_M } = GAME_CONFIG.SHOPKEEPER

/** Where the player's eyes are, straight out from the counter. */
const eyeAt = (metres: number) => {
  const { x, z } = fromStore(STAND.x, STAND.z + metres)
  return new THREE.Vector3(x, 1.7, z)
}
const run = (keeper: Shopkeeper, seconds: number, eye: THREE.Vector3) => {
  const seen = new Set<string>()
  for (let i = 0; i < seconds * 20; i++) {
    keeper.update(1 / 20, eye)
    seen.add(keeper.getMove())
  }
  return seen
}

describe('the shopkeeper', () => {
  it('keeps busy with nobody about, by day and by night', () => {
    const keeper = new Shopkeeper()
    const day = run(keeper, 60, eyeAt(40))
    expect([...day]).toEqual(expect.arrayContaining(['wipe', 'polish', 'stand', 'lean']))
    expect(day.has('wave')).toBe(false)
    keeper.setNight(true)
    expect(run(keeper, 60, eyeAt(40)).size).toBeGreaterThan(2)
    keeper.dispose()
  })

  it('waves once to someone who comes near, and again only after they have been away', () => {
    const keeper = new Shopkeeper()
    run(keeper, 1, eyeAt(30))
    expect(run(keeper, 1, eyeAt(NOTICE_RANGE_M - 1)).has('wave')).toBe(true)
    run(keeper, 4, eyeAt(NOTICE_RANGE_M - 1))
    expect(run(keeper, 20, eyeAt(NOTICE_RANGE_M - 2)).has('wave')).toBe(false)
    run(keeper, 1, eyeAt(FORGET_RANGE_M + 1))
    expect(run(keeper, 1, eyeAt(NOTICE_RANGE_M - 1)).has('wave')).toBe(true)
    keeper.dispose()
  })

  it('leans in to serve at the counter, but does not notice anyone behind the shop', () => {
    const keeper = new Shopkeeper()
    run(keeper, 5, eyeAt(3))
    expect([...run(keeper, 15, eyeAt(3))]).toEqual(['lean'])
    const other = new Shopkeeper()
    expect(run(other, 3, eyeAt(-9)).has('wave')).toBe(false)
    keeper.dispose()
    other.dispose()
  })

  it('can be aimed at over the counter, and is not drawn from far off', () => {
    const keeper = new Shopkeeper()
    const eye = eyeAt(3)
    keeper.update(0.05, eye)
    const { x, z } = fromStore(STAND.x, STAND.z)
    const ray = new THREE.Ray(eye, new THREE.Vector3(x, 1.65, z).sub(eye).normalize())
    expect(ray.intersectsSphere(keeper.getBounds())).toBe(true)
    ray.direction.negate()
    expect(ray.intersectsSphere(keeper.getBounds())).toBe(false)
    keeper.update(0.05, eyeAt(300))
    expect(keeper.group.visible).toBe(false)
    keeper.dispose()
  })

  it('keeps the counter on the ground set aside for the store', () => {
    const at = fromStore(COUNTER.x, COUNTER.z)
    const store = parkFootprints().find((f) => f.id === 'food-store')
    if (!store) throw new Error('no food store')
    const reach = Math.hypot(COUNTER.width, COUNTER.depth) / 2
    expect(shapesOverlap({ type: 'circle', ...at, r: 0.01 }, store.shape)).toBe(true)
    for (const other of parkFootprints()) {
      if (['food-store', 'boundary-fence'].includes(other.id)) continue
      expect(shapesOverlap({ type: 'circle', ...at, r: reach }, other.shape), other.id).toBe(false)
    }
  })
})
