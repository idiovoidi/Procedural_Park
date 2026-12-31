import { TAU } from '@core/constants'
import { createRng, noise2D } from '@systems/terrain/noise-utils'
import { WATER_LEVEL } from '@systems/terrain/terrain-height'
import * as THREE from 'three'
import type { PropKind } from '../plant-library'
import { buildStoneArch } from '../rocks'
import { Scatter } from '../scatter'
import { surfaceMaterial } from '../surface-material'
import { Spacing, vary, type WildsContext, weighted } from '../wilds'
import { bubbleSpots, buildBubbles } from './bubbles'
import { buildWhaleBones, KELP_HEIGHT } from './corals'
import { buildSchools } from './fish'
import { seaZoneAt } from './seabed'

type Mix = ReadonlyArray<readonly [PropKind, number]>

const CORALS: Mix = [
  ['brain-coral', 0.24],
  ['staghorn', 0.27],
  ['table-coral', 0.17],
  ['sea-fan', 0.14],
  ['tube-sponge', 0.1],
  ['anemone', 0.08],
]
const DEEP_LIGHTS: Mix = [
  ['sea-pen', 0.5],
  ['lantern-coral', 0.5],
]
const ROCKS: Mix = [
  ['boulder', 0.45],
  ['slab', 0.2],
  ['cluster', 0.35],
]
const DARK_ROCKS: Mix = [
  ['dark-boulder', 0.35],
  ['dark-spire', 0.4],
  ['dark-cluster', 0.25],
]

/** Where hot water rises, in the trench: chimneys, tube worms and bubbles stand round each. */
export const VENTS: ReadonlyArray<readonly [x: number, z: number]> = [
  [88, -28],
  [84, 18],
  [93, 62],
]
/** Side of the squares things are drawn by: small, since the water hides whatever is far. */
const SQUARE = 25
/** Where the bones lie. */
export const BONES = { x: -18, z: -98, yaw: 0.9 }
/** Clear water round the spot travellers land on. */
const LANDING = 13

/** Everything that grows on the sea floor, zone by zone. */
export function growSeabed(ctx: WildsContext): Scatter {
  const rand = createRng(ctx.seed)
  const out = new Scatter('Wilds', SQUARE)
  const range = (ctx.mapSize / 2) * 0.9
  const tint = new THREE.Color()
  const taken = new Spacing(5)
  const spot = () => [(rand() * 2 - 1) * range, (rand() * 2 - 1) * range] as const
  const slopeAt = (x: number, z: number) =>
    Math.hypot(
      ctx.heightAt(x + 1, z) - ctx.heightAt(x - 1, z),
      ctx.heightAt(x, z + 1) - ctx.heightAt(x, z - 1)
    ) / 2
  const nearBones = (x: number, z: number) => Math.hypot(x - BONES.x, z - BONES.z) < 17
  const place = (
    kind: PropKind,
    x: number,
    z: number,
    scale: number,
    { sink = 0.05, tilt = 0.12, stretch = 1, shade = 0.12 } = {}
  ) =>
    out.place(kind, rand(), {
      x,
      y: ctx.heightAt(x, z) - sink * scale,
      z,
      yaw: rand() * TAU,
      scale,
      stretch,
      tilt: [(rand() - 0.5) * tilt, (rand() - 0.5) * tilt],
      tint: vary(rand, shade, tint),
    })

  // Bare rock first: corals like to stand on and beside it
  for (let i = 0; i < 1500; i++) {
    const [x, z] = spot()
    if (Math.hypot(x, z) < LANDING || nearBones(x, z)) continue
    const zone = seaZoneAt(x, z)
    const slope = slopeAt(x, z)
    const chance = { reef: 0.3, kelp: 0.22, meadow: 0.04, blue: 0.06, trench: 0.3 }[zone]
    if (rand() > chance * (0.6 + slope) || taken.near(x, z, 1.5)) continue
    const dark = zone === 'trench'
    const scale = (0.5 + rand() ** 2.4 * 2.4) * (dark ? 1.25 : 1)
    place(weighted(rand(), dark ? DARK_ROCKS : ROCKS), x, z, scale, {
      sink: 0.3 + slope * 0.4,
      tilt: 0.4,
    })
    taken.add(x, z)
  }

  // Shade on the sandbar
  for (const [x, z, scale] of [
    [-3.4, -1.6, 1.05],
    [-4.6, 1.4, 0.82],
    [3.6, 3.4, 0.95],
  ]) {
    place('palm', x, z, scale, { sink: 0.15, tilt: 0.1 })
  }

  // Coral gardens: thick in patches of one or two kinds, sand between them
  for (let i = 0; i < 15000; i++) {
    const angle = rand() * TAU
    const from = LANDING - 2 + Math.sqrt(rand()) * 48
    const x = Math.cos(angle) * from
    const z = Math.sin(angle) * from
    if (seaZoneAt(x, z) !== 'reef') continue
    const garden = noise2D(x * 0.085 + 31, z * 0.085 + 12)
    // The way out from the beach stays open sand
    const lane = Math.abs(x + Math.sin(z * 0.12) * 3) < 3.4 && z < 0 ? 0.12 : 1
    if (rand() > (garden > -0.12 ? 0.62 : 0.07) * lane * Math.min(1, (from - 11) / 9)) continue
    if (taken.near(x, z, 0.72) || slopeAt(x, z) > 0.95) continue
    const lean = noise2D(x * 0.06 + 80, z * 0.06 + 40) * 0.5 + 0.5
    const kind = weighted((lean * 0.65 + rand() * 0.35) % 1, CORALS)
    const size = 0.5 + rand() ** 2.4 * 1.45
    place(kind, x, z, kind === 'anemone' ? size * 0.9 : size, { tilt: 0.24 })
    taken.add(x, z)
  }
  // Sponges and fans hold on past the edge too, and on the kelp forest's floor
  for (let i = 0; i < 1600; i++) {
    const [x, z] = spot()
    const zone = seaZoneAt(x, z)
    if (zone === 'reef' || zone === 'trench' || nearBones(x, z)) continue
    if (rand() > (zone === 'kelp' ? 0.3 : 0.07) || taken.near(x, z, 1.4) || slopeAt(x, z) > 1)
      continue
    const kind = weighted(rand(), [
      ['tube-sponge', 0.4],
      ['sea-fan', 0.4],
      ['brain-coral', 0.2],
    ])
    place(kind, x, z, 0.7 + rand() * 0.8)
    taken.add(x, z)
  }

  // The kelp forest, each plant reaching nearly to the light, with rooms and paths between
  const forest = new Spacing(5)
  for (let i = 0; i < 5200; i++) {
    const [x, z] = spot()
    if (seaZoneAt(x, z) !== 'kelp' || slopeAt(x, z) > 1.2) continue
    const grove = noise2D(x * 0.07 + 3, z * 0.07 + 60)
    if (rand() > (grove > -0.16 ? 0.85 : 0.08) || forest.near(x, z, 2.5)) continue
    const room = WATER_LEVEL - ctx.heightAt(x, z)
    place('kelp', x, z, 1 + rand() * 0.25, {
      tilt: 0.06,
      stretch: ((room * (0.72 + rand() * 0.24)) / KELP_HEIGHT) * 0.86,
    })
    forest.add(x, z)
  }

  // Seagrass flats
  for (let i = 0; i < 7000; i++) {
    const [x, z] = spot()
    const zone = seaZoneAt(x, z)
    const thick = noise2D(x * 0.06 + 14, z * 0.06 + 90)
    const chance = zone === 'meadow' ? (thick > -0.25 ? 0.8 : 0.08) : zone === 'kelp' ? 0.1 : 0
    if (rand() > chance || taken.near(x, z, 0.8)) continue
    place('seagrass', x, z, 0.8 + rand() * 0.7, { stretch: 0.8 + rand() * 0.5 })
  }

  // Stars and urchins on the sand
  for (let i = 0; i < 700; i++) {
    const [x, z] = spot()
    const zone = seaZoneAt(x, z)
    if (zone === 'trench' || Math.hypot(x, z) < LANDING - 3 || slopeAt(x, z) > 0.7) continue
    if (rand() < 0.4) place('sea-star', x, z, 0.8 + rand() * 0.9, { sink: 0, tilt: 0.05 })
  }

  // The deep makes its own light
  for (let i = 0; i < 5200; i++) {
    const [x, z] = spot()
    if (seaZoneAt(x, z) !== 'trench' || ctx.heightAt(x, z) > -38) continue
    const garden = noise2D(x * 0.08 + 5, z * 0.08 + 50)
    if (rand() > (garden > 0 ? 0.55 : 0.12) || taken.near(x, z, 1.1)) continue
    const hue = noise2D(x * 0.05, z * 0.05 + 70) * 0.5 + 0.5
    const size = 0.9 + rand() ** 2 * 1.9
    place(weighted((hue * 0.7 + rand() * 0.3) % 1, DEEP_LIGHTS), x, z, size)
    ctx.ground?.light(x, z, 1.4 + size * 1.5, 0.5)
    taken.add(x, z)
  }
  for (const [vx, vz] of VENTS) {
    ctx.ground?.light(vx, vz, 9, 0.7)
    place('smoker', vx, vz, 1.3, { tilt: 0.05 })
    for (let k = 0; k < 11; k++) {
      const a = k * 2.4
      const from = 2.4 + rand() * 4.5
      place('tube-worms', vx + Math.cos(a) * from, vz + Math.sin(a) * from, 0.8 + rand() * 0.8)
    }
  }
  ctx.ground?.commit()
  return out
}

/** The set pieces of the sea: arches to swim through, and old bones on the open floor. */
export function buildSeaLandmarks(ctx: WildsContext): THREE.Group {
  const rand = createRng(ctx.seed + 5)
  const group = new THREE.Group()
  group.name = 'Landmarks'
  const stand = (geometry: THREE.BufferGeometry, name: string) => {
    const mesh = new THREE.Mesh(geometry, surfaceMaterial())
    mesh.name = name
    mesh.castShadow = true
    mesh.receiveShadow = true
    group.add(mesh)
    return mesh
  }
  for (const [x, z, yaw, size] of [
    [4, -36, 0.15, 1.35],
    [-34, 26, 1.2, 1.2],
    [30, -70, 0.7, 2.2],
    [84, -8, 1.45, 2.4],
  ]) {
    const arch = stand(buildStoneArch(rand), 'StoneArch')
    const foot = (side: number) =>
      ctx.heightAt(x + Math.cos(yaw) * 3.2 * size * side, z - Math.sin(yaw) * 3.2 * size * side)
    arch.position.set(x, Math.min(foot(1), foot(-1)) - 0.25, z)
    arch.rotation.y = yaw
    arch.scale.setScalar(size)
  }
  const bones = stand(buildWhaleBones(rand), 'WhaleBones')
  bones.position.set(BONES.x, ctx.heightAt(BONES.x, BONES.z) - 0.35, BONES.z)
  bones.rotation.y = BONES.yaw
  bones.scale.setScalar(2.2)
  const cracks = Array.from({ length: 9 }, () => {
    const a = rand() * TAU
    const from = 18 + rand() * 24
    return [Math.cos(a) * from, Math.sin(a) * from] as const
  })
  group.add(
    buildBubbles(bubbleSpots([...cracks, ...VENTS, [BONES.x + 7, BONES.z + 6]], ctx.heightAt)),
    buildSchools(ctx.seed, ctx.mapSize, ctx.heightAt)
  )
  return group
}
