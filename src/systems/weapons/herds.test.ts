import { Evolution, loadWorld, saveWorld } from '@systems/evolution'
import { describe, expect, it } from 'vitest'

/** A crate leaves a small camp alone. A weapon doesn't, so the Kinlands have to live with it. */
describe('hunting in the Kinlands', () => {
  const grow = (seasons: number) => {
    const world = Evolution.begin(5)
    for (let i = 0; i < seasons; i++) world.step()
    return world
  }

  it('leaves a camp empty and the rest of the world going on when all of it is killed', () => {
    const world = grow(60)
    const [camp] = world.state.camps
    for (const { seed } of [...camp.members]) expect(world.take(seed)).toBe(true)
    for (let i = 0; i < 60; i++) world.step()
    expect(world.state.camps).not.toContain(camp)
    expect(world.population()).toBeGreaterThan(0)
  })

  it('does not break when nobody is left at all', () => {
    const world = grow(20)
    for (const camp of world.state.camps) for (const m of [...camp.members]) world.take(m.seed)
    expect(world.population()).toBe(0)
    for (let i = 0; i < 40; i++) world.step()
    expect(() => loadWorld(JSON.parse(JSON.stringify(saveWorld(world))))).not.toThrow()
  })
})
