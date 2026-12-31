import { getScenery, sceneryReady } from '@rendering/scene/scenery-loader'
import { buildLand } from '@rendering/world/land'
import type { Scatter } from '@rendering/world/scatter'
import { themeFor } from '@rendering/world/theme-for'
import { buildLandmarks, growWilds, WILD_RADIUS } from '@rendering/world/wilds'
import { EXPEDITION_MAPS } from '@systems/maps'
import * as THREE from 'three'
import { beforeAll, describe, expect, it } from 'vitest'
import { generateBiomeMap } from './biome-generator'
import { TerrainSystem } from './TerrainSystem'
import {
  createHeightSampler,
  HUB_LAKE,
  PARK_FLAT_RADIUS,
  PARK_FLOOR_Y,
  WATER_LEVEL,
} from './terrain-height'

beforeAll(() => sceneryReady)

describe('height sampler', () => {
  const heightAt = createHeightSampler(42)

  it('is deterministic per seed and differs between seeds', () => {
    expect(heightAt(100, -80)).toBe(createHeightSampler(42)(100, -80))
    expect(heightAt(100, -80)).not.toBe(createHeightSampler(43)(100, -80))
  })

  it('is dead flat inside the park so structures and creatures share one floor', () => {
    for (let a = 0; a < 12; a++) {
      const angle = (a / 12) * Math.PI * 2
      for (const r of [0, 20, 45, PARK_FLAT_RADIUS - 1]) {
        expect(heightAt(Math.cos(angle) * r, Math.sin(angle) * r)).toBeCloseTo(PARK_FLOOR_Y, 6)
      }
    }
  })

  it('has real relief in the wilds and falls away at the map edge', () => {
    const wild: number[] = []
    for (let x = -130; x <= 130; x += 5) {
      for (let z = -130; z <= 130; z += 5) {
        if (Math.hypot(x, z) > 110) wild.push(heightAt(x, z))
      }
    }
    expect(Math.max(...wild) - Math.min(...wild)).toBeGreaterThan(4)
    expect(heightAt(149, 0)).toBeLessThan(WATER_LEVEL)
  })

  it('is continuous', () => {
    for (let i = 0; i < 100; i++) {
      const x = -140 + i * 2.8
      expect(Math.abs(heightAt(x, 77) - heightAt(x + 0.1, 77))).toBeLessThan(0.3)
    }
  })

  it('holds a lake outside the flat park and level ground through the main gate', () => {
    expect(heightAt(HUB_LAKE.x, HUB_LAKE.z)).toBeLessThan(WATER_LEVEL - 1)
    for (let z = 60; z <= 76; z += 4) expect(heightAt(0, z)).toBeCloseTo(PARK_FLOOR_Y, 1)
  })

  it('lands travellers on dry ground on every expedition map', () => {
    for (const { id } of EXPEDITION_MAPS) {
      for (let seed = 1; seed < 30; seed++) {
        const away = createHeightSampler(seed, { flatPark: false, ...themeFor(id).land })
        for (const [x, z] of [
          [0, 0],
          [0, 5],
          [-6, 4],
        ]) {
          expect(away(x, z), `${id} ${seed}`).toBeGreaterThan(WATER_LEVEL + 0.8)
        }
      }
    }
  })
})

describe('stepped land', () => {
  const steps = 3
  const land = { flatPark: false, relief: 1.7, lift: -1.1 }
  const smooth = createHeightSampler(7, land)
  const stepped = createHeightSampler(7, { ...land, steps, raise: 1 })

  it('has more level ground than a slope, and never wanders a whole step from it', () => {
    let level = 0
    let levelBefore = 0
    for (let x = -100; x <= 100; x += 4) {
      for (let z = -100; z <= 100; z += 4) {
        if (Math.hypot(x, z) < 30) continue
        if (Math.abs(stepped(x + 1, z) - stepped(x, z)) < 0.05) level++
        if (Math.abs(smooth(x + 1, z) - smooth(x, z)) < 0.05) levelBefore++
        expect(Math.abs(stepped(x, z) - 1 - smooth(x, z))).toBeLessThan(steps)
      }
    }
    expect(level).toBeGreaterThan(levelBefore * 1.5)
  })

  it('stays continuous, so nobody falls through an edge', () => {
    for (let x = -120; x < 120; x += 0.05) {
      expect(Math.abs(stepped(x + 0.05, 33) - stepped(x, 33))).toBeLessThan(0.5)
    }
  })
})

describe('worlds beyond the park', () => {
  const world = new TerrainSystem(new THREE.Scene())
  const visit = (id: string) => {
    const def = EXPEDITION_MAPS.find((m) => m.id === id)
    world.generateTerrain(def?.seed, false, themeFor(id))
    return world
  }
  /** Every spot on a coarse grid of the land. */
  const grid = Array.from({ length: 60 * 60 }, (_, i) => [
    (i % 60) * 4 - 118,
    ((i / 60) | 0) * 4 - 118,
  ])
  const drawn = () => {
    const names: string[] = []
    ;(world as unknown as { away: { group: THREE.Group } }).away.group.traverse((o) => {
      names.push(o.name)
    })
    return names
  }

  it('lets travellers walk over ice and lava crust, never under it', () => {
    for (const id of ['frostveil', 'cinderlands']) {
      visit(id)
      const covered = grid.filter(([x, z]) => world.getHeightAt(x, z) < WATER_LEVEL - 0.2)
      expect(covered.length, id).toBeGreaterThan(20)
      for (const [x, z] of covered) {
        expect(world.getFloorHeightAt(x, z), id).toBeGreaterThanOrEqual(WATER_LEVEL)
      }
      // The sampler creatures walk by agrees with the one the player does
      const [x, z] = covered[0]
      expect(world.getHeightSampler()(x, z)).toBe(world.getFloorHeightAt(x, z))
    }
  })

  it('is drawn on maps in its own colours, and the park in the usual ones', () => {
    visit('cinderlands')
    const lava = grid.find(([x, z]) => world.getHeightAt(x, z) < WATER_LEVEL) as number[]
    const land = grid.find(([x, z]) => world.getHeightAt(x, z) > 1) as number[]
    expect(world.getMapColorAt(lava[0], lava[1])).toEqual([0xff, 0x5a, 0x14])
    expect(Math.max(...(world.getMapColorAt(land[0], land[1]) ?? [255]))).toBeLessThan(100)
    world.generateTerrain(42)
    expect(world.getMapColorAt(0, 0)).toBeNull()
  })

  it('leaves dry land and hollows in every world', () => {
    for (const { id, seed } of EXPEDITION_MAPS) {
      const { land, biome } = themeFor(id)
      const heightAt = createHeightSampler(seed, { flatPark: false, ...land })
      const dry = grid.filter(([x, z]) => heightAt(x, z) > WATER_LEVEL + 0.3).length
      expect(dry / grid.length, id).toBeGreaterThan(0.3)
      expect(dry / grid.length, id).toBeLessThan(0.995)
      const heights = Array.from({ length: 60 }, (_, x) =>
        Array.from({ length: 60 }, (_, z) => heightAt(x * 5 - 147.5, z * 5 - 147.5))
      )
      const biomes = generateBiomeMap(heights, 60, seed + 1000, biome)
      expect(new Set(biomes.flat()).size, id).toBeGreaterThan(1)
    }
  })

  it('fills each with its own things', () => {
    visit('frostveil')
    expect(drawn()).toEqual(expect.arrayContaining(['snow-pine', 'ice', 'Liquid', 'Weather']))
    expect(drawn()).not.toContain('Water')
    visit('cloudreach')
    expect(drawn().filter((n) => n === 'FloatingIsland').length).toBeGreaterThan(10)
    visit('cinderlands')
    expect(drawn()).toEqual(
      expect.arrayContaining(['charred', 'basalt', 'emberleaf', 'VolcanoCone', 'VolcanoSmoke'])
    )
    // Nothing that needs water or a meadow
    for (const name of ['reeds', 'lily', 'daisy', 'fern', 'pine', 'oak']) {
      expect(drawn(), name).not.toContain(name)
    }
  })

  it('clears a world away without throwing out shapes the others share', () => {
    const shared = getScenery()?.propGeometry('ice', 0)
    let thrown = 0
    shared?.addEventListener('dispose', () => thrown++)
    visit('frostveil')
    visit('greenwood')
    expect(thrown).toBe(0)
    expect(drawn()).toContain('Water')
    world.dispose()
  })
})

describe('generated world', () => {
  const system = new TerrainSystem(new THREE.Scene())
  system.generateTerrain(42)
  const context = {
    seed: 2042,
    mapSize: 300,
    theme: themeFor('hub'),
    hub: true,
    heightAt: (x: number, z: number) => system.getHeightAt(x, z),
    biomeAt: (x: number, z: number) => system.getBiomeAt(x, z),
  }
  /** Where every placed thing stands. */
  const spots = (scatter: Scatter): Array<{ kind: string; at: THREE.Vector3 }> => {
    const m = new THREE.Matrix4()
    return (scatter.build().children as THREE.InstancedMesh[]).flatMap((mesh) =>
      Array.from({ length: mesh.count }, (_, i) => {
        mesh.getMatrixAt(i, m)
        return { kind: mesh.name, at: new THREE.Vector3().setFromMatrixPosition(m) }
      })
    )
  }

  it('draws a terrain surface that matches the height function', () => {
    const mesh = buildLand(300, context.heightAt, 30)
    const pos = mesh.geometry.attributes.position
    for (let i = 0; i < pos.count; i += 37) {
      expect(pos.getY(i)).toBeCloseTo(system.getHeightAt(pos.getX(i), pos.getZ(i)), 5)
    }
    // Faces point up
    const normals = mesh.geometry.attributes.normal
    let up = 0
    for (let i = 0; i < normals.count; i++) if (normals.getY(i) > 0) up++
    expect(up / normals.count).toBeGreaterThan(0.99)
  })

  it('has a mix of biomes rather than one', () => {
    expect(system.getCurrentBiomes().length).toBeGreaterThanOrEqual(3)
  })

  it('hands creatures the same floor the park is built on', () => {
    expect(system.getFloorHeightAt(10, 10)).toBeCloseTo(PARK_FLOOR_Y, 6)
    expect(system.getFloorHeightAt(10, 10)).toBe(system.getHeightAt(10, 10))
  })

  it('grows plants and rocks that sit on the land, keeping out of the park', () => {
    const grown = spots(growWilds(context))
    expect(new Set(grown.map((s) => s.kind)).size).toBeGreaterThan(8)
    expect(grown.length).toBeGreaterThan(1000)
    for (const { kind, at } of grown) {
      expect(Number.isFinite(at.x + at.y + at.z)).toBe(true)
      // Lily pads sit on the water; everything else on the ground it was placed on
      const ground = system.getHeightAt(at.x, at.z)
      const surface = kind === 'lily' ? Math.max(ground, WATER_LEVEL) : ground
      expect(Math.abs(at.y - surface), kind).toBeLessThan(1.5)
      expect(Math.hypot(at.x, at.z)).toBeGreaterThan(WILD_RADIUS)
    }
  })

  it('leaves the road through the main gate open', () => {
    for (const { at } of spots(growWilds(context))) {
      if (at.z > 60 && at.z < 90) expect(Math.abs(at.x)).toBeGreaterThan(3)
    }
  })

  it('places landmarks beyond the park fence', () => {
    const landmarks = buildLandmarks(context)
    const names = landmarks.children.map((c) => c.name)
    for (const name of ['StoneArch', 'AncientTree', 'CrystalSpire', 'FloatingIsland']) {
      expect(names).toContain(name)
    }
    for (const { position } of landmarks.children) {
      expect(Math.hypot(position.x, position.z)).toBeGreaterThan(75)
    }
  })

  it('keeps the hub while the player is away and brings the same land back', () => {
    const scene = new THREE.Scene()
    const world = new TerrainSystem(scene)
    world.generateTerrain(42)
    const home = world.getGround()
    const height = world.getHeightAt(90, 40)
    world.generateTerrain(7, false, themeFor('saltmarsh'))
    expect(world.getGround()).not.toBe(home)
    expect(world.getHeightAt(90, 40)).not.toBe(height)
    expect(scene.children.filter((c) => c.visible)).toHaveLength(1)
    world.generateTerrain(42)
    expect(world.getGround()).toBe(home)
    expect(world.getHeightAt(90, 40)).toBe(height)
    expect(scene.children).toHaveLength(1)
    world.dispose()
    expect(scene.children).toHaveLength(0)
  })
})
