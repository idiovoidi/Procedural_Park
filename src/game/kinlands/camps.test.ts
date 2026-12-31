import { Evolution, SITES } from '@systems/evolution'
import { describe, expect, it } from 'vitest'
import { CampField, mouthOf } from './camps'

/** Far from every camp. */
const AWAY = { x: 5000, z: 0 }
/** The camps, not the homes creatures built, which stand in a group of their own. */
const standing = (field: CampField) =>
  field.group.children.filter((part) => part.name !== 'KinHomes').length

describe('the camps that stand in the Kinlands', () => {
  it('are all there on arrival', () => {
    const world = Evolution.begin(7707)
    for (let i = 0; i < 60; i++) world.step()
    const field = new CampField(world, () => 1, null)
    field.sync(true)
    expect(standing(field)).toBe(world.state.camps.length)
    field.dispose()
    expect(standing(field)).toBe(0)
  })

  it('change one a frame after a season, and end up as the simulation has them', () => {
    const world = Evolution.begin(7707)
    for (let i = 0; i < 60; i++) world.step()
    const field = new CampField(world, () => 1, null)
    field.sync(true)
    for (let season = 0; season < 40; season++) {
      world.step()
      field.sync()
      const before = standing(field)
      field.update(0.016, AWAY)
      expect(Math.abs(standing(field) - before)).toBeLessThanOrEqual(1)
      for (let i = 0; i < 60; i++) field.update(0.016, AWAY)
      expect(standing(field)).toBe(world.state.camps.length)
    }
  })

  it('open toward the middle of the land', () => {
    for (const site of SITES) {
      const at = mouthOf(site)
      const out = Math.hypot(site.x, site.z)
      const step = Math.hypot(site.x + Math.sin(at) * 5, site.z + Math.cos(at) * 5)
      if (out > 5) expect(step).toBeLessThan(out)
    }
  })
})
