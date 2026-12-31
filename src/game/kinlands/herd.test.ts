import { denSpots } from '@rendering/world/kin-camp'
import type { CreatureInstance } from '@systems/creatures'
import type { CreatureDrive } from '@systems/creatures/types'
import { Evolution, HABITS, NEIGHBOURS, SITES, T } from '@systems/evolution'
import { WATER_LEVEL } from '@systems/terrain/terrain-height'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { mouthOf } from './camps'
import { HERD, Herd } from './herd'
import { wakes } from './patrol'
import { Ways } from './ways'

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
    const members = new Set(world.groups().flatMap((c) => c.members.map((m) => m.seed)))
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
    const members = new Set(world.groups().flatMap((c) => c.members.map((m) => m.seed)))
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

  it('knows which creatures are dying', () => {
    const { world, herd, at, live } = setUp()
    herd.arrive(at)
    let dying = 0
    for (let i = 0; i < 12; i++) {
      herd.play(world.step())
      const alive = new Set(world.groups().flatMap((g) => g.members.map((m) => m.seed)))
      for (const { creature, member } of herd.list()) {
        expect(herd.isDying(creature)).toBe(!alive.has(member.seed))
        if (herd.isDying(creature)) dying++
      }
      live(3, 0.2)
    }
    expect(dying).toBeGreaterThan(0)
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

describe('patrols near the player', () => {
  it('go round the camp and come home again', () => {
    const { world, herd, alive, at, live, busiest } = setUp()
    const site = SITES[busiest.site]
    herd.arrive(at)
    let out = 0
    let furthest = 0
    for (let i = 0; i < 400; i++) {
      live(0.5)
      const party = [...herd.list()].filter((b) => b.task.kind === 'patrol')
      if (party.length > 0) out++
      for (const b of party) {
        const { x, z } = b.creature.anchor
        if (b.campId === busiest.id)
          furthest = Math.max(furthest, Math.hypot(x - site.x, z - site.z))
      }
    }
    expect(out).toBeGreaterThan(20)
    expect(out).toBeLessThan(400)
    const { temperament } = world.kind(busiest.kind)?.form ?? { temperament: 'shy' as const }
    expect(furthest).toBeLessThan(HABITS[temperament].range[1] + 12)
    expect(alive.size).toBe(herd.count())
  })

  it('leave the going round to big eyes at night', () => {
    const { world } = setUp()
    const member = { ...world.state.camps[0].members[0] }
    const eyes = (share: number) => {
      const traits = member.traits.slice()
      traits[T.eye] = share * 255
      return { ...member, traits }
    }
    expect(wakes(eyes(0.95), true)).toBe(true)
    expect(wakes(eyes(0.95), false)).toBe(false)
    expect(wakes(eyes(0.3), true)).toBe(false)
    expect(wakes(eyes(0.3), false)).toBe(true)
  })
})

describe('a group on its way to another region', () => {
  function onTheWay() {
    const all = setUp(150)
    const { world } = all
    const far = () => world.state.treks.find((t) => t.why !== 'room' && t.leg < t.route.length - 1)
    for (let i = 0; i < 500 && !far(); i++) world.step()
    const trek = far()
    if (!trek) throw new Error('Nobody travelled')
    return { ...all, trek }
  }

  it('walks past the player, along the way, together', () => {
    const { herd, trek } = onTheWay()
    herd.setClock(0.4)
    const from = herd.placeOf(trek)
    herd.arrive(from)
    const walkers = [...herd.list()].filter((b) => b.campId === trek.id)
    expect(walkers.length).toBe(trek.members.length)
    for (const { creature } of walkers) {
      const { x, z } = creature.anchor
      expect(Math.hypot(x - from.x, z - from.z)).toBeLessThan(25)
    }
    expect(herd.passing(from, 7)).toBe(trek)
    expect(herd.passing({ x: from.x + 200, z: from.z }, 7)).toBeNull()
    herd.setClock(0.6)
    herd.update(0.1, from)
    const to = herd.placeOf(trek)
    expect(Math.hypot(to.x - from.x, to.z - from.z)).toBeGreaterThan(0.5)
  })

  it('keeps to dry ground', () => {
    const wet = (x: number, z: number) => (Math.hypot(x, z) < 6 ? WATER_LEVEL - 2 : 1)
    const ways = new Ways(wet)
    for (const [from, near] of NEIGHBOURS.entries()) {
      for (const to of near) {
        for (const spot of ways.trace(from, to, 24)) {
          if (Math.hypot(SITES[from].x, SITES[from].z) < 12) continue
          if (Math.hypot(SITES[to].x, SITES[to].z) < 12) continue
          expect(wet(spot.x, spot.z)).toBeGreaterThan(WATER_LEVEL)
        }
      }
    }
  })
})
