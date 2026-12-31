import { TAU } from '@core/constants'
import type { Random } from '@core/types'
import { type SeaZone, seaZoneAt } from '@rendering/world/sea/seabed'
import type { Genome } from '@systems/creatures/genome'
import { createSeededRandom, hashSeed } from '@systems/creatures/genome'
import type { SwimBody, Swims } from '@systems/creatures/types'
import { WATER_LEVEL } from '@systems/terrain/terrain-height'
import * as THREE from 'three'

/**
 * How creatures live in the sea: which part of it each kind keeps to, how far off the floor, and
 * how it gets about. Their moods come from the ordinary behaviour; this turns them into swimming.
 */

interface Habit {
  zones: readonly SeaZone[]
  /** Metres above the sea floor it keeps between. */
  over: readonly [low: number, high: number]
  /** Metres a second when it is in no hurry. */
  cruise: number
  /** How far it wanders from home. */
  roam: number
  /** Radians a second it can turn. */
  turn: number
  /** Beats forward and glides instead of keeping one speed (0 steady to 1 in bursts). */
  jet?: number
}

const HABITS: Record<string, Habit> = {
  ray: { zones: ['reef', 'meadow', 'blue'], over: [0.8, 3.5], cruise: 1.1, roam: 22, turn: 0.7 },
  jelly: {
    zones: ['reef', 'kelp', 'blue', 'trench'],
    over: [3, 12],
    cruise: 0.35,
    roam: 9,
    turn: 0.5,
    jet: 0.7,
  },
  octopus: {
    zones: ['reef', 'kelp'],
    over: [0.25, 1.6],
    cruise: 0.5,
    roam: 8,
    turn: 1.4,
    jet: 0.8,
  },
  squid: { zones: ['blue', 'kelp'], over: [4, 13], cruise: 1.3, roam: 20, turn: 1.4, jet: 0.6 },
  nautilus: {
    zones: ['blue', 'trench'],
    over: [2, 9],
    cruise: 0.5,
    roam: 10,
    turn: 0.8,
    jet: 0.6,
  },
  crab: { zones: ['reef', 'meadow', 'trench'], over: [0, 0], cruise: 0, roam: 0, turn: 2 },
  turtle: { zones: ['reef', 'meadow'], over: [1.5, 6], cruise: 1, roam: 24, turn: 0.6 },
  plesiosaur: { zones: ['blue'], over: [5, 15], cruise: 1.8, roam: 34, turn: 0.5 },
  seahorse: {
    zones: ['meadow', 'kelp', 'reef'],
    over: [0.8, 2.6],
    cruise: 0.25,
    roam: 5,
    turn: 1.2,
  },
  eel: { zones: ['reef', 'kelp', 'trench'], over: [0.5, 2.4], cruise: 0.9, roam: 12, turn: 1.3 },
  angler: { zones: ['trench'], over: [1.5, 6], cruise: 0.45, roam: 10, turn: 0.8 },
  radiodont: { zones: ['blue', 'kelp'], over: [2, 8], cruise: 1.1, roam: 20, turn: 0.8 },
}
/** Any other swimmer: a fish of the open water. */
const FISH: Habit = {
  zones: ['reef', 'kelp', 'meadow', 'blue'],
  over: [1.5, 6],
  cruise: 1,
  roam: 16,
  turn: 1,
}

/** Water kept over its back at the surface, and the closest to land anything lives. */
const UNDER_SURFACE = 1.1
const FROM_LANDING = 17
/** Creatures dawdle when someone swims this near, unless they are shy. */
const COMPANY_M = 7

/** A body of water something can swim in: the open sea, or a tank at home. */
export interface Water {
  floorAt: (x: number, z: number) => number
  /** Height of its surface. */
  level: number
  /** A tank's walls: the nearest place inside them. */
  within?: (x: number, z: number) => { x: number; z: number }
}
/** How far ahead it feels for the floor, so it rises over a cliff instead of nosing into it. */
const NOSE_M = 1.6
/** In a tank everything swims slower and turns in less room. */
const TANK_PACE = 0.4

const habitOf = (genome: Genome): Habit => HABITS[genome.bodyPlan] ?? FISH

const _aim = new THREE.Vector3()

export class SeaLife {
  private readonly sea: Water
  private readonly reach: number

  constructor(heightAt: (x: number, z: number) => number, mapSize: number) {
    this.sea = { floorAt: heightAt, level: WATER_LEVEL }
    this.reach = mapSize * 0.4
  }

  /** Where a wild creature lives. The same creature always gets the same home. */
  public homeFor(genome: Genome): THREE.Vector3 {
    const rand = createSeededRandom(hashSeed(genome.seed, 0x686f6d65))
    const habit = habitOf(genome)
    const zone = habit.zones[Math.floor(rand() * habit.zones.length)]
    // The reef is close about the landing; everything else is spread over the whole map
    const range = zone === 'reef' ? 46 : this.reach
    let x = 0
    let z = 0
    for (let tries = 0; tries < 400; tries++) {
      x = (rand() * 2 - 1) * range
      z = (rand() * 2 - 1) * range
      if (Math.hypot(x, z) > FROM_LANDING && seaZoneAt(x, z) === zone) break
    }
    return new THREE.Vector3(x, depthBetween(this.sea, x, z, habit, rand()), z)
  }

  /** The way this creature swims, or undefined for one that walks on the floor. */
  public swimsAs(genome: Genome, rand: Random): Swims | undefined {
    return swimsIn(this.sea, genome, rand)
  }
}

/** How high in the water it swims, from as low as it goes (0) to as high (1). */
function depthBetween(water: Water, x: number, z: number, { over }: Habit, share: number): number {
  const floor = water.floorAt(x, z)
  if (water.within) return floor + 0.5 + Math.max(0, water.level - floor - 1.1) * share
  const high = Math.min(floor + over[1], water.level - UNDER_SURFACE)
  return Math.min(high, floor + over[0] + (over[1] - over[0]) * share)
}

/** The way a creature swims in some water, or undefined for one that walks on the floor. */
export function swimsIn(water: Water, genome: Genome, rand: Random): Swims | undefined {
  if (genome.locomotion === 'walk' || genome.locomotion === 'slither') return undefined
  const { within } = water
  const habit = habitOf(genome)
  const home = new THREE.Vector3()
  const goal = new THREE.Vector3()
  let started = false
  let rethink = 0
  let speed = 0
  let heading = rand() * TAU
  let climb = 0
  const beat = 0.7 + rand() * 0.5

  return (body: SwimBody, dt: number, time: number, camera?: THREE.Camera) => {
    const { at } = body
    if (!started) {
      started = true
      home.copy(at)
      goal.copy(at)
    }
    // Drawn off by bait: make a home where it ended up
    if (Math.hypot(at.x - home.x, at.z - home.z) > habit.roam * 1.6) home.copy(at)

    const near = camera ? at.distanceTo(camera.position) : Number.POSITIVE_INFINITY
    let pace = habit.cruise
    if (body.target) {
      // The ordinary behaviour wants to be somewhere: go there, faster than it would walk
      goal.set(body.target.x, goal.y, body.target.z)
      pace = Math.max(pace, body.targetSpeed * 1.5)
      if (body.state === 'shy') goal.y = depthBetween(water, goal.x, goal.z, habit, 0.1)
    } else {
      rethink -= dt
      if (rethink <= 0 || goal.distanceToSquared(at) < 1.5) {
        const a = rand() * TAU
        const r = Math.sqrt(rand()) * habit.roam
        goal.set(home.x + Math.cos(a) * r, 0, home.z + Math.sin(a) * r)
        if (within) goal.copy(at).add(_aim.set(Math.cos(a) * r, 0, Math.sin(a) * r))
        goal.y = depthBetween(water, goal.x, goal.z, habit, rand())
        rethink = 6 + rand() * 12
      }
      if (near < COMPANY_M && body.state !== 'shy') pace *= 0.3
    }
    if (body.state === 'posing' || body.state === 'feeding') pace *= 0.08
    if (body.state === 'curious' || body.state === 'territorial') pace *= 0.4
    if (habit.jet) {
      // A push, then a long glide
      const push = Math.max(0, Math.sin(time * beat * 2)) ** 3
      pace *= 1 - habit.jet + habit.jet * push * 2.6
    }

    if (within) {
      pace *= TANK_PACE
      Object.assign(goal, within(goal.x, goal.z))
    }

    _aim.subVectors(goal, at)
    const flat = Math.hypot(_aim.x, _aim.z)
    const want = flat > 0.4 ? Math.atan2(_aim.x, _aim.z) : heading
    let off = (((want - heading + Math.PI) % TAU) + TAU) % TAU
    off -= Math.PI
    const turned = Math.max(-habit.turn * dt, Math.min(habit.turn * dt, off * dt * 2))
    heading += turned
    // Slows into tight turns, so it curves round instead of spinning on the spot
    speed += (pace * (1 - 0.55 * Math.min(1, Math.abs(off) / 1.6)) - speed) * Math.min(1, dt * 1.6)
    const rise = Math.max(-0.5, Math.min(0.5, _aim.y / Math.max(2, flat)))
    climb += (rise - climb) * Math.min(1, dt * 1.2)

    at.x += Math.sin(heading) * speed * dt
    at.z += Math.cos(heading) * speed * dt
    at.y += climb * speed * dt
    if (within) Object.assign(at, within(at.x, at.z))
    // Never through the floor, nor out of the water
    const ahead = within ? 0 : NOSE_M
    const floor = Math.max(
      water.floorAt(at.x, at.z),
      water.floorAt(at.x + Math.sin(heading) * ahead, at.z + Math.cos(heading) * ahead)
    )
    const low = floor + body.below + 0.12
    const high = water.level - body.above - 0.25
    if (at.y < low) at.y += (low - at.y) * Math.min(1, dt * 3)
    if (at.y > high) at.y += (Math.max(low, high) - at.y) * Math.min(1, dt * 3)

    body.yaw = heading
    body.pitch += (Math.atan(climb) * Math.min(1, speed / 0.6) - body.pitch) * Math.min(1, dt * 2)
    const lean = dt > 0 ? Math.max(-0.5, Math.min(0.5, (turned / dt) * 0.55)) : 0
    body.roll += (lean * Math.min(1, speed) - body.roll) * Math.min(1, dt * 2)
    body.speed = speed
  }
}
