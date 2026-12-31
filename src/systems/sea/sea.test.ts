import { GAME_CONFIG } from '@core/constants'
import { sceneryReady } from '@rendering/scene/scenery-loader'
import { seabedHeight, seaZoneAt } from '@rendering/world/sea/seabed'
import { themeFor } from '@rendering/world/theme-for'
import type { SwimWish } from '@systems/camera/types'
import { createSeededRandom, generateSeaGenome, SEA_PLAN_IDS } from '@systems/creatures/genome'
import type { SwimBody } from '@systems/creatures/types'
import { EXPEDITION_MAPS, generateWildPopulation } from '@systems/maps'
import { clampToPen } from '@systems/park'
import { TerrainSystem } from '@systems/terrain'
import { WATER_LEVEL } from '@systems/terrain/terrain-height'
import * as THREE from 'three'
import { beforeAll, describe, expect, it } from 'vitest'
import { SeaLife, swimsIn } from './SeaLife'
import { Swimmer } from './Swimmer'

const SWIM = GAME_CONFIG.MAPS.SWIM
const map = EXPEDITION_MAPS.find((m) => m.id === 'coraldeep')
if (!map) throw new Error('no sea')
const floor = seabedHeight(map.seed)

const wish = (over: Partial<SwimWish> = {}): SwimWish => ({
  forward: 0,
  right: 0,
  rise: 0,
  fast: false,
  yaw: 0,
  pitch: 0,
  ...over,
})
const body = (at: THREE.Vector3): SwimBody => ({
  at,
  state: 'idle',
  targetSpeed: 0,
  below: 0.4,
  above: 0.4,
  yaw: 0,
  pitch: 0,
  roll: 0,
  speed: 0,
})

describe('the sea floor', () => {
  it('lands travellers on a dry sandbar, with all five parts of the sea round it', () => {
    for (const [x, z] of [
      [0, 0],
      [0, 5],
      [-6, 4],
    ]) {
      expect(floor(x, z)).toBeGreaterThan(WATER_LEVEL + 0.15)
    }
    expect(floor(0, 0)).toBeGreaterThan(WATER_LEVEL + 0.8)
    const zones = new Map<string, number[]>()
    for (let x = -126; x <= 126; x += 6) {
      for (let z = -126; z <= 126; z += 6) {
        const y = floor(x, z)
        expect(Number.isFinite(y)).toBe(true)
        const zone = seaZoneAt(x, z)
        zones.set(zone, [...(zones.get(zone) ?? []), y])
      }
    }
    expect([...zones.keys()].sort()).toEqual(['blue', 'kelp', 'meadow', 'reef', 'trench'])
    const deepest = (zone: string) => Math.min(...(zones.get(zone) ?? []))
    expect(deepest('trench')).toBeLessThan(-50)
    for (const zone of ['blue', 'kelp', 'meadow', 'reef']) {
      expect(deepest(zone), zone).toBeGreaterThan(-45)
    }
    // Nothing but the sandbar and rocks at the reef stands out of the water
    for (const zone of ['blue', 'kelp', 'meadow', 'trench']) {
      expect(Math.max(...(zones.get(zone) ?? [])), zone).toBeLessThan(WATER_LEVEL - 1)
    }
  })
})

describe('Coraldeep', () => {
  beforeAll(() => sceneryReady)

  it('is planted, stocked with fish and drawn on the map as sea and sand', () => {
    const scene = new THREE.Scene()
    const world = new TerrainSystem(scene)
    world.generateTerrain(map.seed, false, themeFor('coraldeep'))
    const names = new Set<string>()
    scene.traverse((o) => {
      names.add(o.name.split('-')[0] === 'School' ? 'School' : o.name)
    })
    for (const name of ['staghorn', 'kelp', 'seagrass', 'lantern-coral', 'smoker', 'School']) {
      expect(names, name).toContain(name)
    }
    for (const name of ['pine', 'oak', 'daisy', 'reeds']) expect(names, name).not.toContain(name)
    expect(world.getFloorHeightAt(40, -60)).toBeCloseTo(floor(40, -60), 5)
  })
})

describe('swimming', () => {
  const swimmer = () => new Swimmer(floor)

  it('takes over from walking once it is deep enough, and hands back at the shore', () => {
    const s = swimmer()
    expect(s.move(new THREE.Vector3(0, 2, 0), wish(), 0.016)).toBe(false)
    expect(s.isSwimming()).toBe(false)
    const at = new THREE.Vector3(0, 0, -90)
    expect(s.move(at, wish(), 0.016)).toBe(true)
    expect(s.isSwimming()).toBe(true)
  })

  it('goes where the swimmer looks, stays between the floor and the air, and never drowns', () => {
    const s = swimmer()
    const at = new THREE.Vector3(0, -2, -90)
    for (let i = 0; i < 60 * 30; i++) s.move(at, wish({ forward: 1, pitch: -1.4 }), 1 / 60)
    expect(at.y).toBeCloseTo(floor(at.x, at.z) + SWIM.CLEAR_M, 0)
    for (let i = 0; i < 60 * 40; i++) s.move(at, wish({ rise: 1 }), 1 / 60)
    expect(at.y).toBeCloseTo(WATER_LEVEL + SWIM.FLOAT_M, 1)
    // Along the surface, a glance down doesn't dive
    const from = at.clone()
    for (let i = 0; i < 60; i++) s.move(at, wish({ forward: 1, pitch: -0.2 }), 1 / 60)
    expect(at.y).toBeCloseTo(from.y, 1)
    expect(at.z).toBeLessThan(from.z - 2)
  })

  it('stops softly at the edge of the map, whichever way it is swum', () => {
    const s = swimmer()
    for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const at = new THREE.Vector3(0, -3, 0)
      at.x = -Math.sin(yaw) * 100
      at.z = -Math.cos(yaw) * 100
      for (let i = 0; i < 60 * 25; i++) s.move(at, wish({ forward: 1, yaw, fast: true }), 1 / 60)
      expect(Math.max(Math.abs(at.x), Math.abs(at.z))).toBeLessThanOrEqual(SWIM.EDGE_M)
      expect(Math.max(Math.abs(at.x), Math.abs(at.z))).toBeGreaterThan(SWIM.EDGE_M - 14)
    }
  })
})

describe('life in the sea', () => {
  const life = new SeaLife(floor, 300)

  it('gives each creature the same home every time, in water that suits it', () => {
    for (const genome of generateWildPopulation(map)) {
      const home = life.homeFor(genome)
      expect(home.toArray()).toEqual(life.homeFor(genome).toArray())
      expect(home.y, genome.bodyPlan).toBeLessThan(WATER_LEVEL)
      expect(home.y, genome.bodyPlan).toBeGreaterThanOrEqual(floor(home.x, home.z) - 1e-6)
      if (genome.bodyPlan === 'angler') expect(seaZoneAt(home.x, home.z)).toBe('trench')
    }
  })

  it('keeps every swimmer in the water for minutes on end, moving but never far off', () => {
    for (const plan of SEA_PLAN_IDS) {
      const genome = generateSeaGenome(5, plan)
      const swims = life.swimsAs(genome, createSeededRandom(3))
      if (plan === 'crab') {
        expect(swims).toBeUndefined()
        continue
      }
      const home = life.homeFor(genome)
      const b = body(home.clone())
      let far = 0
      for (let i = 0; i < 30 * 120; i++) {
        swims?.(b, 1 / 30, i / 30)
        far = Math.max(far, b.at.distanceTo(home))
        expect(b.at.y).toBeLessThan(WATER_LEVEL)
        expect(b.at.y).toBeGreaterThan(floor(b.at.x, b.at.z) - 0.5)
      }
      expect(far, plan).toBeGreaterThan(1)
      expect(far, plan).toBeLessThan(80)
    }
  })

  it('keeps a creature inside the glass of a tank at home', () => {
    const cells = [
      { x: 0, z: 0 },
      { x: 1, z: 0 },
      { x: 0, z: 1 },
    ]
    const water = {
      floorAt: () => 0,
      level: 3,
      within: (x: number, z: number) => clampToPen(cells, x, z, 0.5),
    }
    const swims = swimsIn(water, generateSeaGenome(2, 'plesiosaur'), createSeededRandom(4))
    const b = body(new THREE.Vector3(1, 1.4, 1))
    const seen = new Set<string>()
    for (let i = 0; i < 30 * 90; i++) {
      // Its mood may want to be somewhere quite different
      b.target = i % 900 > 700 ? new THREE.Vector3(50, 0, 50) : undefined
      swims?.(b, 1 / 30, i / 30)
      const held = clampToPen(cells, b.at.x, b.at.z, 0.5)
      expect(Math.hypot(held.x - b.at.x, held.z - b.at.z)).toBeLessThan(1e-6)
      expect(b.at.y).toBeGreaterThan(0)
      expect(b.at.y).toBeLessThan(3)
      seen.add(`${Math.floor(b.at.x / 2)},${Math.floor(b.at.z / 2)}`)
    }
    expect(seen.size).toBeGreaterThan(1)
  })
})
