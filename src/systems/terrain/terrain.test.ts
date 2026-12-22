import { sceneryReady } from '@rendering/scene/scenery-loader'
import { buildLand } from '@rendering/world/land'
import type { Scatter } from '@rendering/world/scatter'
import { themeFor } from '@rendering/world/themes'
import { buildLandmarks, growWilds, WILD_RADIUS } from '@rendering/world/wilds'
import * as THREE from 'three'
import { beforeAll, describe, expect, it } from 'vitest'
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
    for (const id of ['greenwood', 'saltmarsh', 'glimmer-caves']) {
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
