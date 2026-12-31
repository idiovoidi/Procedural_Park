import { TAU } from '@core/constants'
import { createRng, noise2D } from '@systems/terrain/noise-utils'
import { gateway, HUB_LAKE, WATER_LEVEL } from '@systems/terrain/terrain-height'
import type { BiomeType } from '@systems/terrain/types'
import * as THREE from 'three'
import { type PropKind, propGeometry, propMaterial } from './plant-library'
import { buildFloatingIsland, buildStoneArch } from './rocks'
import { Scatter } from './scatter'
import { surfaceMaterial } from './surface-material'
import type { WorldTheme } from './themes'

export interface WildsContext {
  seed: number
  mapSize: number
  theme: WorldTheme
  /** The hub keeps its park clear for the garden, which knows where the railway runs. */
  hub: boolean
  heightAt(x: number, z: number): number
  biomeAt(x: number, z: number): BiomeType
}

/** Wild growth starts here on the hub: just inside the fence, beyond any rail or bought land. */
export const WILD_RADIUS = 61
const FENCE_RADIUS = 70
/** Landmarks keep further off, so they are seen over the trees and not walked into. */
const LANDMARK_RADIUS = 84
/** Nothing grows this near the middle of a camp. */
const CLEARING = 7.5
/** Bigger things keep further off, so crowns don't hang over the dens: metres per metre across. */
const CROWN = 4.5

/** A prop grown to landmark size: its name, kind, the biome it stands in, how many, how big. */
export type Giant = [name: string, kind: PropKind, biome: BiomeType, count: number, size: number]

type Mix = ReadonlyArray<readonly [PropKind, number]>

export interface BiomeGrowth {
  trees: number
  treeMix: Mix
  rocks: number
  rockMix: Mix
  bushes: number
  /** What the bushes are, where they aren't leafy shrubs. */
  bush?: PropKind
  ferns: number
  flowers: number
  flowerMix: Mix
}

const STONES: Mix = [
  ['boulder', 0.5],
  ['slab', 0.2],
  ['spire', 0.08],
  ['cluster', 0.22],
]
const DARK_STONES: Mix = [
  ['dark-boulder', 0.35],
  ['dark-slab', 0.15],
  ['dark-spire', 0.3],
  ['dark-cluster', 0.2],
]

const GROWTH: Record<BiomeType, BiomeGrowth> = {
  snowfield: {
    trees: 0.24,
    treeMix: [
      ['snow-pine', 0.92],
      ['dead', 0.08],
    ],
    rocks: 0.3,
    rockMix: [
      ['ice', 0.3],
      ['boulder', 0.4],
      ['spire', 0.3],
    ],
    bushes: 0.08,
    bush: 'snow-bush',
    ferns: 0,
    flowers: 0,
    flowerMix: [['daisy', 1]],
  },
  savanna: {
    trees: 0.09,
    treeMix: [
      ['acacia', 0.88],
      ['dead', 0.12],
    ],
    rocks: 0.12,
    rockMix: STONES,
    bushes: 0.16,
    bush: 'dry-bush',
    ferns: 0,
    flowers: 0.05,
    flowerMix: [['buttercup', 1]],
  },
  forest: {
    trees: 0.85,
    treeMix: [
      ['pine', 0.5],
      ['oak', 0.36],
      ['birch', 0.14],
    ],
    rocks: 0.12,
    rockMix: STONES,
    bushes: 0.3,
    ferns: 0.55,
    flowers: 0.06,
    flowerMix: [
      ['daisy', 0.6],
      ['lavender', 0.4],
    ],
  },
  meadow: {
    trees: 0.12,
    treeMix: [
      ['oak', 0.35],
      ['birch', 0.35],
      ['blossom', 0.3],
    ],
    rocks: 0.05,
    rockMix: STONES,
    bushes: 0.16,
    ferns: 0.05,
    flowers: 0.75,
    flowerMix: [
      ['daisy', 0.35],
      ['poppy', 0.25],
      ['buttercup', 0.2],
      ['lavender', 0.2],
    ],
  },
  rocky: {
    trees: 0.2,
    treeMix: [
      ['pine', 0.8],
      ['dead', 0.2],
    ],
    rocks: 0.5,
    rockMix: STONES,
    bushes: 0.08,
    ferns: 0.04,
    flowers: 0.03,
    flowerMix: [['lavender', 1]],
  },
  wetland: {
    trees: 0.16,
    treeMix: [
      ['willow', 0.7],
      ['dead', 0.3],
    ],
    rocks: 0.07,
    rockMix: STONES,
    bushes: 0.14,
    ferns: 0.22,
    flowers: 0.2,
    flowerMix: [
      ['buttercup', 0.7],
      ['daisy', 0.3],
    ],
  },
  crystal_cave: {
    trees: 0.02,
    treeMix: [['dead', 1]],
    rocks: 0.4,
    rockMix: DARK_STONES,
    bushes: 0,
    ferns: 0.05,
    flowers: 0,
    flowerMix: [['lavender', 1]],
  },
  floating_islands: {
    trees: 0.14,
    treeMix: [
      ['blossom', 0.6],
      ['birch', 0.4],
    ],
    rocks: 0.1,
    rockMix: STONES,
    bushes: 0.1,
    ferns: 0.05,
    flowers: 0.4,
    flowerMix: [['daisy', 1]],
  },
}

export function weighted(roll: number, list: Mix): PropKind {
  let left = roll * list.reduce((sum, [, w]) => sum + w, 0)
  for (const [item, w] of list) {
    left -= w
    if (left <= 0) return item
  }
  return list[list.length - 1][0]
}

/** Fixed-cell grid for cheap minimum-distance checks. */
export class Spacing {
  private readonly cells = new Map<number, Array<[number, number]>>()
  private readonly cell: number

  constructor(cell: number) {
    this.cell = cell
  }

  private key(cx: number, cz: number): number {
    return cx * 73856093 + cz * 19349663
  }

  public add(x: number, z: number): void {
    const k = this.key(Math.floor(x / this.cell), Math.floor(z / this.cell))
    const bucket = this.cells.get(k)
    if (bucket) bucket.push([x, z])
    else this.cells.set(k, [[x, z]])
  }

  public near(x: number, z: number, distance: number): boolean {
    const cx = Math.floor(x / this.cell)
    const cz = Math.floor(z / this.cell)
    const reach = Math.ceil(distance / this.cell)
    for (let i = -reach; i <= reach; i++) {
      for (let j = -reach; j <= reach; j++) {
        for (const [px, pz] of this.cells.get(this.key(cx + i, cz + j)) ?? []) {
          if ((px - x) ** 2 + (pz - z) ** 2 < distance * distance) return true
        }
      }
    }
    return false
  }
}

/** A slightly warmer, cooler, lighter or darker version of a prop, so no two look stamped. */
export function vary(rand: () => number, amount: number, out: THREE.Color): THREE.Color {
  const light = 1 + (rand() - 0.5) * amount * 2
  const warm = (rand() - 0.5) * amount
  return out.setRGB(light * (1 + warm), light, light * (1 - warm))
}

/** Grow everything beyond the park: woods, rocks, undergrowth, shoreline plants, landmarks. */
export function growWilds(ctx: WildsContext): Scatter {
  const { theme } = ctx
  const growthAt = (x: number, z: number): BiomeGrowth => {
    const biome = ctx.biomeAt(x, z)
    return theme.growth?.[biome] ?? GROWTH[biome]
  }
  const rand = createRng(ctx.seed)
  const out = new Scatter('Wilds')
  const range = (ctx.mapSize / 2) * 0.93
  const sample = () => [(rand() * 2 - 1) * range, (rand() * 2 - 1) * range] as const
  const tint = new THREE.Color()
  const wash = new THREE.Color(theme.rockTint ?? 0xffffff)
  const slopeAt = (x: number, z: number) =>
    Math.max(
      Math.abs(ctx.heightAt(x + 1, z) - ctx.heightAt(x - 1, z)),
      Math.abs(ctx.heightAt(x, z + 1) - ctx.heightAt(x, z - 1))
    ) / 2
  const isLand = (h: number, over = 0.3) => h > WATER_LEVEL + over
  /** Whether something of this radius may stand here at all. */
  const open = (x: number, z: number, radius: number): boolean => {
    const r = Math.hypot(x, z)
    const clear = CLEARING + radius * CROWN
    if (theme.land.clearings?.some((c) => Math.hypot(x - c.x, z - c.z) < clear)) {
      return false
    }
    if (!ctx.hub) return r > 4 + radius
    if (r < WILD_RADIUS + radius) return false
    if (Math.abs(r - FENCE_RADIUS) < 0.4 + radius) return false
    // The road out through the gate stays open
    return gateway(x, z) < 0.4 || Math.abs(x) > 5 + radius
  }

  const trees = new Spacing(6)
  const woods: Array<[x: number, z: number, scale: number]> = []
  for (let i = 0; i < 2600 * Math.max(1, theme.plants.trees); i++) {
    const [x, z] = sample()
    if (!open(x, z, 1.2)) continue
    const h = ctx.heightAt(x, z)
    const slope = slopeAt(x, z)
    if (!isLand(h) || slope > 0.75) continue
    const growth = growthAt(x, z)
    // Trees gather in groves with clearings between them
    const grove = Math.max(
      0.04,
      Math.min(1.3, 0.55 + noise2D(x * 0.045 + ctx.seed, z * 0.045) * 1.1)
    )
    const chance = growth.trees * grove * Math.min(1, theme.plants.trees)
    if (rand() > chance || trees.near(x, z, theme.plants.trees > 1 ? 2.9 : 3.5)) continue
    const nearLake = ctx.hub && Math.hypot(x - HUB_LAKE.x, z - HUB_LAKE.z) < HUB_LAKE.r + 9
    const kind = nearLake && rand() < 0.45 ? 'willow' : weighted(rand(), growth.treeMix)
    const scale = 0.8 + rand() * 0.5
    out.place(kind, rand(), {
      x,
      y: h - slope * 0.5 * scale,
      z,
      yaw: rand() * TAU,
      scale,
      tilt: [(rand() - 0.5) * 0.07, (rand() - 0.5) * 0.07],
      stretch: 0.9 + rand() * 0.22,
      tint: vary(rand, 0.14, tint),
    })
    trees.add(x, z)
    woods.push([x, z, scale])
  }

  for (let i = 0; i < 1500; i++) {
    const [x, z] = sample()
    if (!open(x, z, 1.4) || trees.near(x, z, 1.6)) continue
    const h = ctx.heightAt(x, z)
    if (!isLand(h, -0.5)) continue
    const slope = slopeAt(x, z)
    const growth = growthAt(x, z)
    const crystals = growth.rockMix === DARK_STONES ? 0.03 * theme.plants.crystals : 0
    if (rand() < crystals) {
      const scale = 0.6 + rand() ** 3 * 2.6
      out.place('crystal', rand(), { x, y: h - 0.1, z, yaw: rand() * TAU, scale })
      trees.add(x, z)
      continue
    }
    if (rand() > growth.rocks * (0.6 + slope * 2)) continue
    const scale = 0.45 + rand() ** 2.6 * 2.3
    out.place(weighted(rand(), growth.rockMix), rand(), {
      x,
      y: h - 0.24 * scale - slope * 0.4 * scale,
      z,
      yaw: rand() * TAU,
      scale,
      tilt: [(rand() - 0.5) * 0.35, (rand() - 0.5) * 0.35],
      tint: vary(rand, 0.1, tint).multiply(wash),
    })
  }

  // Undergrowth gathers round the trees
  for (const [tx, tz, size] of woods) {
    const around = Math.floor(rand() * 2.2 * theme.plants.ferns + 0.4)
    for (let i = 0; i < around; i++) {
      const angle = rand() * TAU
      const from = (0.9 + rand() * 2.6) * size
      const x = tx + Math.cos(angle) * from
      const z = tz + Math.sin(angle) * from
      const h = ctx.heightAt(x, z)
      if (!open(x, z, 0.3) || !isLand(h)) continue
      const roll = rand()
      const kind: PropKind = roll < 0.72 ? 'fern' : roll < 0.9 ? 'bush' : 'toadstool'
      out.place(kind, rand(), {
        x,
        y: h - 0.03,
        z,
        yaw: rand() * TAU,
        scale: 0.75 + rand() * 0.6,
        tint: vary(rand, 0.12, tint),
      })
    }
  }
  for (let i = 0; i < 4200; i++) {
    const [x, z] = sample()
    if (!open(x, z, 0.4)) continue
    const h = ctx.heightAt(x, z)
    if (!isLand(h) || slopeAt(x, z) > 0.9) continue
    const growth = growthAt(x, z)
    const drift = noise2D(x * 0.07 + 40, z * 0.07)
    const thicket = noise2D(x * 0.09 + 80, z * 0.09 + 20)
    let kind: PropKind | null = null
    if (rand() < growth.flowers * theme.plants.flowers * (drift > -0.1 ? 1 : 0.15)) {
      // Drifts of one colour, not confetti
      kind = weighted(
        Math.min(0.999, Math.max(0, drift * 0.9 + 0.35 + rand() * 0.15)),
        growth.flowerMix
      )
    } else if (rand() < growth.bushes * (thicket > 0.22 ? 0.75 : 0.02)) kind = growth.bush ?? 'bush'
    else if (rand() < growth.ferns * 0.2 * theme.plants.ferns) kind = 'fern'
    else if (theme.backdrop === 'cavern' && rand() < 0.3) kind = 'glowcap'
    if (!kind) continue
    out.place(kind, rand(), {
      x,
      y: h - 0.03,
      z,
      yaw: rand() * TAU,
      scale: kind === 'glowcap' ? 1.4 + rand() ** 3 * 7 : 0.8 + rand() * 0.6,
      tint: vary(rand, 0.1, tint),
    })
  }

  // Reeds crowd the shallows and lily pads float just off them
  const pads = new Spacing(2)
  for (let i = 0; i < (theme.liquid === 'water' ? 9000 : 0); i++) {
    const [x, z] = sample()
    const h = ctx.heightAt(x, z)
    if (h > WATER_LEVEL + 0.4 || h < WATER_LEVEL - 1.7 || !open(x, z, 0.2)) continue
    const bed = noise2D(x * 0.11 + 9, z * 0.11 + 3)
    if (h > WATER_LEVEL - 0.55) {
      if (rand() > 0.36 * theme.plants.reeds * (bed > 0 ? 1 : 0.12)) continue
      out.place(rand() < 0.3 ? 'cattails' : 'reeds', rand(), {
        x,
        y: h - 0.05,
        z,
        yaw: rand() * TAU,
        scale: 0.75 + rand() * 0.5,
        stretch: 0.85 + rand() * 0.45,
        tint: vary(rand, 0.12, tint),
      })
    } else if (rand() < 0.2 && bed > -0.1 && !pads.near(x, z, 1.5)) {
      out.place('lily', rand(), {
        x,
        y: WATER_LEVEL + 0.012,
        z,
        yaw: rand() * TAU,
        scale: 0.85 + rand() * 0.6,
      })
      pads.add(x, z)
    }
  }
  return out
}

/** The set pieces seen from afar: worn arches, islands in the air, one huge old tree. */
export function buildLandmarks(ctx: WildsContext): THREE.Group {
  const { theme } = ctx
  const rand = createRng(ctx.seed + 5)
  const group = new THREE.Group()
  group.name = 'Landmarks'
  const range = ctx.mapSize * 0.36
  const from = ctx.hub ? LANDMARK_RADIUS : 24
  const spot = (wants: (biome: BiomeType, h: number) => boolean) => {
    for (let tries = 0; tries < 400; tries++) {
      const x = (rand() * 2 - 1) * range
      const z = (rand() * 2 - 1) * range
      const h = ctx.heightAt(x, z)
      if (theme.land.clearings?.some((c) => Math.hypot(x - c.x, z - c.z) < CLEARING + 4)) continue
      if (Math.hypot(x, z) < from || h < WATER_LEVEL + 0.4 || gatewayBlocks(ctx, x, z)) continue
      if (wants(ctx.biomeAt(x, z), h) || tries > 250) return { x, z, h }
    }
    return null
  }
  const solid = (geometry: THREE.BufferGeometry, name: string) => {
    const mesh = new THREE.Mesh(geometry, surfaceMaterial())
    mesh.name = name
    mesh.castShadow = true
    mesh.receiveShadow = true
    group.add(mesh)
    return mesh
  }

  for (let i = 0; i < 2; i++) {
    const at = spot((biome) => biome === 'rocky' || biome === 'crystal_cave')
    if (!at) continue
    const arch = solid(buildStoneArch(rand), 'StoneArch')
    const yaw = rand() * TAU
    const reach = 3.2
    const foot = (side: number) =>
      ctx.heightAt(at.x + Math.cos(yaw) * reach * side, at.z - Math.sin(yaw) * reach * side)
    arch.position.set(at.x, Math.min(at.h, foot(1), foot(-1)) - 0.2, at.z)
    arch.rotation.y = yaw
    arch.scale.setScalar(1.15 + rand() * 0.5)
  }
  // A few giants: ancient oaks in the woods, tall crystals where the rock is dark
  const giants: Giant[] = [
    ['AncientTree', 'oak', 'forest', theme.plants.trees > 0 && !theme.growth ? 3 : 0, 1.9],
    ['CrystalSpire', 'crystal', 'crystal_cave', theme.plants.crystals > 0 ? 3 : 0, 2.6],
    ...(theme.giants ?? []),
  ]
  for (const [name, kind, wanted, count, size] of giants) {
    for (let i = 0; i < count; i++) {
      const at = spot((biome) => biome === wanted)
      if (!at) continue
      const giant = new THREE.Mesh(propGeometry(kind, i), propMaterial(kind))
      giant.name = name
      giant.userData.shared = true
      giant.castShadow = true
      giant.receiveShadow = true
      giant.position.set(at.x, at.h - 0.25, at.z)
      giant.rotation.y = rand() * TAU
      giant.scale.setScalar(size + rand() * 0.7)
      group.add(giant)
    }
  }
  const islands = theme.islands ?? { count: theme.backdrop === 'cavern' ? 0 : 3, trees: false }
  for (let i = 0; i < islands.count; i++) {
    const at = spot(() => true)
    if (!at) continue
    const island = solid(buildFloatingIsland(rand, theme.islands?.turf), 'FloatingIsland')
    // The more there are, the more of the sky they fill
    const spread = islands.trees ? 34 : 7
    island.position.set(at.x, at.h + 13 + rand() * spread, at.z)
    island.rotation.y = rand() * TAU
    island.scale.setScalar(0.85 + rand() * (islands.trees ? 1.5 : 0.6))
    if (!islands.trees) continue
    for (let t = 0; t < 3; t++) {
      const kind = rand() < 0.9 ? 'blossom' : 'birch'
      const tree = new THREE.Mesh(propGeometry(kind, t), propMaterial(kind))
      tree.userData.shared = true
      tree.castShadow = true
      const angle = (t / 3) * TAU + rand()
      const from = 0.7 + rand() * 1.3
      tree.position.set(Math.cos(angle) * from, 0.45, Math.sin(angle) * from)
      tree.scale.setScalar(0.45 + rand() * 0.3)
      island.add(tree)
    }
  }
  return group
}

function gatewayBlocks(ctx: WildsContext, x: number, z: number): boolean {
  return ctx.hub && gateway(x, z) > 0.1
}
