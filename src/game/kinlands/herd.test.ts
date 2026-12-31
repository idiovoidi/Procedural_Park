import { denSpots } from '@rendering/world/kin-camp'
import type { CreatureInstance } from '@systems/creatures'
import type { CreatureDrive } from '@systems/creatures/types'
import { Evolution, SITES } from '@systems/evolution'
import { WATER_LEVEL } from '@systems/terrain/terrain-height'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { mouthOf } from './camps'
import { HERD, Herd } from './herd'

const SEED = 7707

/** A herd in a flat land, with bodies that walk as the game's do but have no shape. */
function setUp(seasons = 120, heightAt: (x: number, z: number) => number = () => 1) {
  const world = Evolution.begin(SEED)
  for (let i = 0; i < seasons; i++) world.step()
  const alive = new Set<CreatureInstance>()
  const herd = new Herd(world, {
    spawn: (genome, x, z) => {
      const creature = {
        genome,
        anchor: new THREE.Vector3(x, 0, z),
        group: new THREE.Group(),
        drive: null,
      } as unknown as CreatureInstance
      alive.add(creature)
      return creature
    },
    remove: (creature) => alive.delete(creature),
    heightAt,
  })
  const busiest = [...world.state.camps].sort((a, b) => b.members.length - a.members.length)[0]
  const at = { x: SITES[busiest.site].x + 14, z: SITES[busiest.site].z }
  const live = (seconds: number, dt = 0.1) => {
    for (let t = 0; t < seconds; t += dt) {
      herd.update(dt, at)
      for (const { drive, anchor } of alive) {
        if (!drive) continue
        anchor.x += Math.sin(drive.heading) * drive.pace * dt
        anchor.z += Math.cos(drive.heading) * drive.pace * dt
      }
    }
  }
  return { world, herd, alive, at, live, busiest }
}

describe('the herd near the player', () => {
  it('gives bodies to the camps in reach, never more than it can afford', () => {
    const { world, herd, alive, at } = setUp()
    herd.arrive(at)
    expect(herd.count()).toBeGreaterThan(3)
    expect(herd.count()).toBeLessThanOrEqual(HERD.MAX_BODIES)
    expect(alive.size).toBe(herd.count())
    const members = new Set(world.state.camps.flatMap((c) => c.members.map((m) => m.seed)))
    for (const { genome } of alive) expect(members.has(genome.seed)).toBe(true)
  })

  it('is full size on arrival, so nobody is seen popping up', () => {
    const { herd, alive, at, live } = setUp()
    herd.arrive(at)
    live(0.1)
    for (const { group } of alive) expect(group.scale.x).toBeGreaterThan(0.4)
  })

  it('lets go of everyone once the player is far away, and leaves the camps as they were', () => {
    const { world, herd, alive, at } = setUp()
    herd.arrive(at)
    const before = world.population()
    for (let i = 0; i < 10; i++) herd.update(0.1, { x: at.x + 5000, z: at.z })
    expect(alive.size).toBe(0)
    expect(world.population()).toBe(before)
  })

  it('stays about its camp and tells the simulation how its foraging went', () => {
    const { herd, at, live, world } = setUp()
    herd.arrive(at)
    live(70)
    for (const { creature, campId } of herd.list()) {
      const camp = world.state.camps.find((c) => c.id === campId)
      const site = SITES[camp?.site ?? 0]
      const away = Math.hypot(creature.anchor.x - site.x, creature.anchor.z - site.z)
      expect(away).toBeLessThan(HERD.HUNT_M[1] + 6)
    }
    herd.handBack()
    const forage = [...herd.list()].map((b) => b.member.forage ?? 1)
    expect(Math.max(...forage)).toBeGreaterThan(1)
    expect(Math.max(...forage)).toBeLessThanOrEqual(1.25)
  })

  it('keeps step with the simulation through seasons lived in front of the player', () => {
    const { world, herd, alive, at, live } = setUp()
    herd.arrive(at)
    for (let i = 0; i < 25; i++) {
      herd.handBack()
      herd.play(world.step())
      live(6, 0.2)
    }
    live(20, 0.2)
    const members = new Set(world.state.camps.flatMap((c) => c.members.map((m) => m.seed)))
    for (const body of herd.list()) expect(members.has(body.member.seed)).toBe(true)
    expect(alive.size).toBe(herd.count())
    expect(herd.count()).toBeLessThanOrEqual(HERD.MAX_BODIES)
  })

  it('walks round the dens and the stone, not through them', () => {
    const { world, herd, at, live } = setUp()
    herd.arrive(at)
    live(20)
    for (let i = 0; i < 40; i++) {
      live(1)
      for (const { creature, campId, leaving, out } of herd.list()) {
        const camp = world.state.camps.find((c) => c.id === campId)
        if (leaving || out < 1 || !camp) continue
        const site = SITES[camp.site]
        for (const den of denSpots(camp.level, camp.id, mouthOf(site))) {
          const d = Math.hypot(
            creature.anchor.x - site.x - den.x,
            creature.anchor.z - site.z - den.z
          )
          // The step after the last check may bring it a little way back in
          expect(d).toBeGreaterThan(HERD.DEN_M - 0.6)
        }
      }
    }
  })

  it('does not walk into the water', () => {
    // A lake to one side of the busiest camp
    const probe = setUp()
    const shore = probe.at.x - 14 + 9
    const { herd, alive, at, live } = setUp(120, (x) => (x > shore ? WATER_LEVEL - 2 : 1))
    herd.arrive({ ...at, x: at.x - 40 })
    const dry = [...alive].filter((c) => c.anchor.x < shore)
    live(60)
    for (const { anchor } of dry) expect(anchor.x).toBeLessThan(shore + 3)
  })

  it('forgets a crated creature without removing it', () => {
    const { herd, alive, at } = setUp()
    herd.arrive(at)
    const [creature] = alive
    herd.release(creature)
    expect(herd.bodyOf(creature)).toBeNull()
    expect(creature.drive).toBeNull()
    expect(alive.has(creature)).toBe(true)
  })

  it('leaves a creature alone while something else is steering it', () => {
    const { herd, alive, at, live } = setUp()
    herd.arrive(at)
    live(1)
    const [creature] = alive
    const theirs: CreatureDrive = {
      state: 'idle',
      heading: 0,
      pace: 0,
      face: 0,
      crouch: 0,
      tired: 0,
    }
    creature.drive = theirs
    live(3)
    expect(creature.drive).toBe(theirs)
  })
})
