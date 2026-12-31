import { sceneryReady } from '@rendering/scene/scenery-loader'
import { EXPEDITION_MAPS } from '@systems/maps'
import { createRng } from '@systems/terrain/noise-utils'
import * as THREE from 'three'
import { beforeAll, describe, expect, it } from 'vitest'
import { buildMountains, type HazeUniforms } from './backdrop'
import { buildCavern } from './cavern'
import { createGroundMaterial } from './ground'
import { GroundMap } from './ground-map'
import { LampField } from './lamps'
import { buildLiquid } from './liquids'
import { type PropKind, propGeometry } from './plant-library'
import { plantMaterial } from './plant-material'
import { buildFloatingIsland, buildStoneArch } from './rocks'
import { movingSurfaceMaterial, surfaceMaterial } from './surface-material'
import { themeFor } from './theme-for'
import { buildVolcano } from './volcano'
import { createPoolMaterial } from './water'
import { WeatherField } from './weather'
import { insertAfter, setPlainWorld, worldUniforms } from './world-uniforms'

beforeAll(() => sceneryReady)

const haze: HazeUniforms = {
  uHaze: { value: new THREE.Color() },
  uHazeDepth: { value: 600 },
  uPeaks: { value: [0, 1, 2, 3].map(() => new THREE.Color()) },
  uPeakLook: { value: new THREE.Vector2(72, 0) },
}

describe('world geometry', () => {
  const kinds: PropKind[] = [
    'pine',
    'oak',
    'birch',
    'blossom',
    'willow',
    'dead',
    'bush',
    'fern',
    'daisy',
    'poppy',
    'lavender',
    'buttercup',
    'reeds',
    'cattails',
    'lily',
    'toadstool',
    'glowcap',
    'boulder',
    'slab',
    'spire',
    'cluster',
    'dark-boulder',
    'crystal',
    'snow-pine',
    'snow-bush',
    'ice',
    'charred',
    'emberleaf',
    'basalt',
    'vent',
    'brain-coral',
    'staghorn',
    'table-coral',
    'tube-sponge',
    'sea-fan',
    'anemone',
    'seagrass',
    'kelp',
    'sea-pen',
    'lantern-coral',
    'tube-worms',
    'smoker',
    'palm',
    'sea-star',
  ]
  const builders: Record<string, () => THREE.BufferGeometry> = {
    ...Object.fromEntries(kinds.map((kind) => [kind, () => propGeometry(kind, 0)])),
    arch: () => buildStoneArch(createRng(5)),
    island: () => buildFloatingIsland(createRng(5)),
  }
  for (const [name, build] of Object.entries(builders)) {
    it(`${name} is a finite, fully coloured mesh`, () => {
      const { position, color, normal } = build().attributes
      expect(position.count).toBeGreaterThan(0)
      expect(color.count).toBe(position.count)
      expect(normal.count).toBe(position.count)
      expect(position.array.every(Number.isFinite)).toBe(true)
      expect(color.array.every(Number.isFinite)).toBe(true)
      expect(normal.array.every(Number.isFinite)).toBe(true)
    })
  }

  it('grows trees and rocks out of the ground rather than floating above it', () => {
    for (const kind of [
      'pine',
      'snow-pine',
      'oak',
      'birch',
      'blossom',
      'willow',
      'dead',
      'charred',
    ] as const) {
      const geometry = propGeometry(kind, 0)
      geometry.computeBoundingBox()
      expect(geometry.boundingBox?.min.y, kind).toBeLessThanOrEqual(0.05)
      expect(geometry.boundingBox?.min.y, kind).toBeGreaterThan(-1)
      expect(geometry.boundingBox?.max.y, kind).toBeGreaterThan(2.5)
    }
    const rock = propGeometry('boulder', 0)
    rock.computeBoundingBox()
    expect(rock.boundingBox?.min.y).toBeCloseTo(0, 1)
  })

  it('makes each kind of plant once and shares it', () => {
    expect(propGeometry('oak', 0)).toBe(propGeometry('oak', 0))
  })

  it('stands the mountains and the cavern round the player, facing in', () => {
    const cone = buildVolcano().getObjectByName('VolcanoCone') as THREE.Mesh
    for (const mesh of [buildMountains(haze), buildCavern(haze), cone]) {
      const { position, normal } = mesh.geometry.attributes
      expect(position.array.every(Number.isFinite), mesh.name).toBe(true)
      expect(normal.array.every(Number.isFinite), mesh.name).toBe(true)
    }
    // Slopes are lit from above: a range built inside out shows only its dark back
    const { normal } = buildMountains(haze).geometry.attributes
    let up = 0
    for (let i = 0; i < normal.count; i++) if (normal.getY(i) > 0) up++
    expect(up / normal.count).toBeGreaterThan(0.95)
  })
})

const definesOf = (material: THREE.Material) =>
  (material as THREE.Material & { defines?: Record<string, unknown> }).defines

describe('world shaders', () => {
  it('fit the shaders of the Three.js version in use', () => {
    const materials = {
      surface: surfaceMaterial(),
      moving: movingSurfaceMaterial(),
      plant: plantMaterial(),
      ground: createGroundMaterial(),
      pool: createPoolMaterial(0x2c6673),
      mountains: buildMountains(haze).material as THREE.Material,
      cavern: buildCavern(haze).material as THREE.Material,
      ice: buildLiquid('ice', 300, 0x9fc9dc).material as THREE.Material,
      lava: buildLiquid('lava', 300, 0xff5a14).material as THREE.Material,
      cloud: buildLiquid('cloud', 300, 0xffffff).material as THREE.Material,
      volcano: (buildVolcano().getObjectByName('VolcanoCone') as THREE.Mesh)
        .material as THREE.Material,
    }
    for (const [name, material] of Object.entries(materials)) {
      const { vertexShader, fragmentShader } = THREE.ShaderLib.standard
      const shader = { uniforms: {}, vertexShader, fragmentShader }
      material.onBeforeCompile(
        shader as unknown as Parameters<THREE.Material['onBeforeCompile']>[0],
        null as unknown as THREE.WebGLRenderer
      )
      expect(shader.fragmentShader.length, name).toBeGreaterThan(fragmentShader.length)
      expect(shader.uniforms, name).toMatchObject({ uTime: worldUniforms.uTime })
    }
  })

  it('have a plain version for slow machines, which new materials join and leave', () => {
    const leaves = plantMaterial()
    setPlainWorld(true)
    const later = createGroundMaterial()
    expect(definesOf(leaves)).toHaveProperty('WORLD_LOW')
    expect(definesOf(later)).toHaveProperty('WORLD_LOW')
    setPlainWorld(false)
    expect(definesOf(leaves)).not.toHaveProperty('WORLD_LOW')
    expect(definesOf(later)).not.toHaveProperty('WORLD_LOW')
    expect(definesOf(leaves)).toHaveProperty('STANDARD')
  })

  it('skip the light of lamps that are off or out of reach', () => {
    const chunk = THREE.ShaderChunk.lights_fragment_begin
    expect(chunk.match(/if \( directLight\.visible \) RE_Direct\(/g)).toHaveLength(1)
    // Only for lamps: the sun's own line comes after and is untouched
    expect(chunk.indexOf('if ( directLight.visible )')).toBeLessThan(
      chunk.indexOf('getSpotLightInfo')
    )
  })

  it('says so when a chunk it builds on is gone', () => {
    expect(() => insertAfter('void main() {}', 'common', '')).toThrow(/no #include <common>/)
  })
})

describe('GroundMap', () => {
  const ground = new GroundMap(300)
  ground.fill(
    () => 0,
    (_x, _z, out) => {
      out.setRGB(0.2, 0.3, 0.1)
      return { rock: 0, grass: 0.5 }
    }
  )

  it('starts as open grass', () => {
    expect(ground.read(10, 10, 'grass')).toBeCloseTo(0.5, 1)
    expect(ground.read(10, 10, 'earth')).toBe(0)
  })

  it('wears a path without darkening where its pieces overlap', () => {
    const points = Array.from({ length: 20 }, (_, i) => ({ x: i * 0.5, z: -20 }))
    ground.stampPath(points, 1, 'earth', 0.6)
    expect(ground.read(5, -20, 'earth')).toBeCloseTo(0.6, 1)
    expect(ground.read(5, -14, 'earth')).toBe(0)
  })

  it('stamps shapes and lamplight only where they are', () => {
    ground.stamp({ type: 'circle', x: 40, z: 0, r: 4 }, 'paving', 1)
    ground.stamp({ type: 'rect', x: -40, z: 0, w: 8, d: 4, rot: 0 }, 'grass', 0)
    ground.light(0, 40, 8)
    expect(ground.read(40, 0, 'paving')).toBeCloseTo(1, 1)
    expect(ground.read(46, 0, 'paving')).toBe(0)
    expect(ground.read(-40, 0, 'grass')).toBeCloseTo(0, 1)
    expect(ground.read(-40, 6, 'grass')).toBeCloseTo(0.5, 1)
    expect(ground.read(0, 40, 'lamp')).toBeGreaterThan(0.8)
    expect(ground.read(0, 49, 'lamp')).toBe(0)
  })

  it('goes back to how it was kept', () => {
    ground.keep()
    ground.stamp({ type: 'circle', x: 0, z: 0, r: 5 }, 'grass', 0)
    expect(ground.read(0, 0, 'grass')).toBeCloseTo(0, 1)
    ground.restore()
    expect(ground.read(0, 0, 'grass')).toBeCloseTo(0.5, 1)
    expect(ground.read(40, 0, 'paving')).toBeCloseTo(1, 1)
  })
})

describe('themes', () => {
  it('gives each map its own look, and the hub look to any map without one', () => {
    const ids = ['hub', ...EXPEDITION_MAPS.map((m) => m.id)]
    expect(new Set(ids.map((id) => themeFor(id).day.horizon)).size).toBe(ids.length)
    expect(themeFor('glimmer-caves').backdrop).toBe('cavern')
    expect(themeFor('somewhere-new')).toBe(themeFor('hub'))
  })

  it('thins the weather out on slow machines, down to a share of it', () => {
    const snow = new WeatherField('snow')
    const all = snow.points.geometry.attributes.seed.count
    snow.setShare(0.25)
    expect(snow.points.geometry.drawRange.count).toBe(Math.round(all * 0.25))
    snow.setShare(4)
    expect(snow.points.geometry.drawRange.count).toBe(all)
  })

  it('lights every map from above the horizon, day and night', () => {
    for (const id of ['hub', ...EXPEDITION_MAPS.map((m) => m.id)]) {
      for (const look of [themeFor(id).day, themeFor(id).night]) {
        expect(look.sunFrom[1]).toBeGreaterThan(0.2)
        expect(look.fog[1]).toBeGreaterThan(look.fog[0])
      }
    }
  })
})

describe('lamps on something that moves', () => {
  it('go with it, glow and real light alike', () => {
    const field = new LampField()
    const lamp = (x: number) => ({ x, y: 2, z: 0, color: 0xffffff, reach: 10, strength: 5 })
    const carried = lamp(3)
    field.set([lamp(50)], [carried])
    worldUniforms.uNight.value = 1
    const eye = new THREE.Vector3()
    field.follow(eye, 600)
    carried.x = 7
    field.follow(eye, 600)
    worldUniforms.uNight.value = 0
    const halos = field.group.getObjectByName('LampHalos') as THREE.Points
    expect(halos.geometry.attributes.position.getX(1)).toBe(7)
    const nearest = field.group.children.find((o) => o instanceof THREE.PointLight)
    expect(nearest?.position.x).toBe(7)
  })
})
