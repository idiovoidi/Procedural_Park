import { type Scenery, whenScenery } from '@rendering/scene/scenery-loader'
import { GroundMap } from '@rendering/world/ground-map'
import { buildLand } from '@rendering/world/land'
import type { Scatter } from '@rendering/world/scatter'
import { themeFor } from '@rendering/world/theme-for'
import type { WorldTheme } from '@rendering/world/themes'
import { buildWater } from '@rendering/world/water'
import type { WildsContext } from '@rendering/world/wilds'
import * as THREE from 'three'
import { generateBiomeMap } from './biome-generator'
import { noise2D } from './noise-utils'
import { createHeightSampler, MAP_SIZE, WATER_LEVEL, wildness } from './terrain-height'
import type { BiomeType } from './types'

/** Cells along each side of the biome grid. */
const BIOME_CELLS = 100
/** The kept lawn of the park, sRGB, and how tall it stands (0..1). */
const LAWN = new THREE.Color(0x6f8f3f)
const LAWN_GRASS = 0.46
/** Water reaches well past the land, to the feet of the mountains. */
const WATER_SPAN = 2.6

type RGB = [number, number, number]
const rgb = (hex: number): RGB => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255]

/** Everything built for one map. The hub's is kept while the player is away. */
interface Land {
  group: THREE.Group
  ground: GroundMap
  /** Null until the scenery has downloaded. */
  wilds: Scatter | null
  heightAt: (x: number, z: number) => number
  /** The colours a map of this place is drawn in, by biome, and its lakes'. Null for the hub. */
  mapColors: { ground: Record<string, RGB>; liquid: RGB } | null
  /** What feet meet: the land, or the ice or crust lying over it. */
  floorAt: (x: number, z: number) => number
  weather: InstanceType<Scenery['WeatherField']> | null
  biomes: BiomeType[][]
  /** Thrown away, so nothing more should grow on it. */
  gone: boolean
}

export class TerrainSystem {
  private readonly scene: THREE.Scene
  private readonly mapSize = MAP_SIZE
  private hub: Land | null = null
  private away: Land | null = null
  private current: Land | null = null

  constructor(scene: THREE.Scene) {
    this.scene = scene
  }

  /** `hub` keeps the flat park at the centre; expedition maps pass false for open wilds. */
  public generateTerrain(seed: number = 42, hub = true, theme: WorldTheme = themeFor('hub')) {
    if (this.current) this.current.group.visible = false
    if (this.away) {
      this.discard(this.away)
      this.away = null
    }
    let land = hub ? this.hub : null
    if (!land) {
      land = this.build(seed, hub, theme)
      this.scene.add(land.group)
      if (hub) this.hub = land
      else this.away = land
    }
    land.group.visible = true
    land.ground.show()
    this.current = land
  }

  private build(seed: number, hub: boolean, theme: WorldTheme): Land {
    const heightAt = createHeightSampler(seed, { flatPark: hub, ...theme.land })
    const biomes = theme.biomeAt
      ? this.sampleBiomes(theme.biomeAt)
      : generateBiomeMap(this.sampleHeights(heightAt), BIOME_CELLS, seed + 1000, theme.biome)
    const ground = new GroundMap(this.mapSize)
    ground.fill(heightAt, this.groundPainter(biomes, theme, hub))

    const context: WildsContext = {
      seed: seed + 2000,
      mapSize: this.mapSize,
      theme,
      hub,
      heightAt,
      biomeAt: (x, z) => this.lookup(biomes, x, z),
    }
    const group = new THREE.Group()
    group.name = 'Terrain'
    group.add(buildLand(this.mapSize, heightAt))
    const { floor } = theme.land
    const land: Land = {
      group,
      ground,
      wilds: null,
      heightAt,
      floorAt: floor === undefined ? heightAt : (x, z) => Math.max(floor, heightAt(x, z)),
      mapColors: hub
        ? null
        : {
            ground: Object.fromEntries(
              Object.entries(theme.ground).map(([biome, look]) => [biome, rgb(look.tint)])
            ),
            liquid: rgb(theme.water),
          },
      weather: null,
      biomes,
      gone: false,
    }
    const span = this.mapSize * WATER_SPAN
    if (theme.liquid === 'water') group.add(buildWater(span, theme.water))
    whenScenery((scenery) => {
      if (land.gone) return
      land.wilds = scenery.growWilds(context)
      group.add(land.wilds.build(), scenery.buildLandmarks(context))
      if (theme.liquid !== 'water') group.add(scenery.buildLiquid(theme.liquid, span, theme.water))
      if (theme.volcano) group.add(scenery.buildVolcano())
      if (theme.weather) {
        land.weather = new scenery.WeatherField(theme.weather)
        group.add(land.weather.points)
      }
    })
    return land
  }

  /** The colour, stoniness and grass of any spot: neighbouring biomes fade into each other. */
  private groundPainter(biomes: BiomeType[][], theme: WorldTheme, hub: boolean) {
    const looks = Object.fromEntries(
      Object.entries(theme.ground).map(([biome, look]) => [
        biome,
        { ...look, color: new THREE.Color(look.tint) },
      ])
    ) as unknown as Record<BiomeType, { color: THREE.Color; grass: number; rock: number }>
    const last = BIOME_CELLS - 1.001
    return (x: number, z: number, out: THREE.Color) => {
      const fx = Math.min(last, Math.max(0, (x / this.mapSize + 0.5) * BIOME_CELLS - 0.5))
      const fz = Math.min(last, Math.max(0, (z / this.mapSize + 0.5) * BIOME_CELLS - 0.5))
      const x0 = Math.floor(fx)
      const z0 = Math.floor(fz)
      const tx = fx - x0
      const tz = fz - z0
      out.setRGB(0, 0, 0)
      let grass = 0
      let rock = 0
      for (const [cx, cz, w] of [
        [x0, z0, (1 - tx) * (1 - tz)],
        [x0 + 1, z0, tx * (1 - tz)],
        [x0, z0 + 1, (1 - tx) * tz],
        [x0 + 1, z0 + 1, tx * tz],
      ]) {
        const look = looks[biomes[cx][cz]]
        out.r += look.color.r * w
        out.g += look.color.g * w
        out.b += look.color.b * w
        grass += look.grass * w
        rock += look.rock * w
      }
      if (hub) {
        const kept = 1 - wildness(x, z)
        out.lerp(LAWN, kept * 0.85)
        grass += (LAWN_GRASS - grass) * kept
        rock *= 1 - kept
      }
      // Tussocks and thin places
      grass *= 0.8 + 0.45 * noise2D(x * 0.13, z * 0.13)
      return { rock, grass }
    }
  }

  private discard(land: Land): void {
    land.gone = true
    land.wilds?.dispose()
    land.group.traverse((child) => {
      const { geometry, material } = child as THREE.Mesh
      // Trees and rocks lend their shape, and the park its materials, to every map
      if (geometry && !child.userData.shared) geometry.dispose()
      if (material && !(material as THREE.Material).userData.shared) {
        ;(material as THREE.Material).dispose()
      }
    })
    land.ground.dispose()
    land.group.removeFromParent()
  }

  public dispose() {
    for (const land of [this.hub, this.away]) if (land) this.discard(land)
    this.hub = null
    this.away = null
    this.current = null
  }

  /** The paths, paving, lamplight and grass of the map on screen. */
  public getGround(): GroundMap | null {
    return this.current?.ground ?? null
  }

  /** The height function of the map on screen, which stays that map's after the player leaves. */
  public getHeightSampler(): (x: number, z: number) => number {
    const land = this.current
    return (x, z) => land?.floorAt(x, z) ?? 0
  }

  /** Skip drawing plants too far off to see. Call once a frame. */
  public follow(eye: THREE.Vector3, share = 1): void {
    this.current?.wilds?.cull(eye, share)
    this.current?.weather?.setShare(share * share)
  }

  /** The biome at the centre of each cell, where a world lays its own out. */
  private sampleBiomes(biomeAt: (x: number, z: number) => BiomeType): BiomeType[][] {
    const at = (i: number) => ((i + 0.5) / BIOME_CELLS - 0.5) * this.mapSize
    return Array.from({ length: BIOME_CELLS }, (_, x) =>
      Array.from({ length: BIOME_CELLS }, (_, z) => biomeAt(at(x), at(z)))
    )
  }

  /** Heights at the centre of each biome cell, indexed [x][z]. */
  private sampleHeights(heightAt: (x: number, z: number) => number): number[][] {
    const at = (i: number) => ((i + 0.5) / BIOME_CELLS - 0.5) * this.mapSize
    return Array.from({ length: BIOME_CELLS }, (_, x) =>
      Array.from({ length: BIOME_CELLS }, (_, z) => heightAt(at(x), at(z)))
    )
  }

  /**
   * Height of the ground the player sees. It is also the surface every prop, structure
   * and creature stands on, so they all agree.
   */
  public getFloorHeightAt(x: number, z: number): number {
    return this.current?.floorAt(x, z) ?? 0
  }

  public getHeightAt(x: number, z: number): number {
    return this.current?.heightAt(x, z) ?? 0
  }

  private lookup(biomes: BiomeType[][], x: number, z: number): BiomeType {
    const cx = Math.floor((x / this.mapSize + 0.5) * BIOME_CELLS)
    const cz = Math.floor((z / this.mapSize + 0.5) * BIOME_CELLS)
    return biomes[cx]?.[cz] ?? 'forest'
  }

  /** The colour a spot has on a map (r, g, b), or null at the hub, whose map has its own. */
  public getMapColorAt(x: number, z: number): RGB | null {
    const land = this.current
    if (!land?.mapColors) return null
    if (land.heightAt(x, z) < WATER_LEVEL) return land.mapColors.liquid
    return land.mapColors.ground[this.lookup(land.biomes, x, z)]
  }

  public getBiomeAt(x: number, z: number): BiomeType {
    return this.current ? this.lookup(this.current.biomes, x, z) : 'forest'
  }

  public getCurrentBiomes(): BiomeType[] {
    return [...new Set(this.current?.biomes.flat() ?? [])]
  }
}
