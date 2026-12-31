import { createRng } from '@systems/terrain/noise-utils'
import * as THREE from 'three'
import { plantMaterial } from './plant-material'
import { buildBasalt, buildCrystals, buildRock, buildVent, type RockShape } from './rocks'
import {
  buildAnemone,
  buildBrainCoral,
  buildKelp,
  buildLanternCoral,
  buildPalm,
  buildSeaFan,
  buildSeagrass,
  buildSeaPen,
  buildSeaStars,
  buildSmoker,
  buildStaghorn,
  buildTableCoral,
  buildTubeSponge,
  buildTubeWorms,
} from './sea/corals'
import { surfaceMaterial } from './surface-material'
import { buildBush, buildTree, type TreeKind } from './trees'
import {
  buildEmberleaf,
  buildFern,
  buildFlowers,
  buildLilyPads,
  buildMushrooms,
  buildReeds,
  type FlowerKind,
} from './undergrowth'

export type PropKind =
  | TreeKind
  | 'bush'
  | 'fern'
  | FlowerKind
  | 'reeds'
  | 'cattails'
  | 'lily'
  | 'toadstool'
  | 'glowcap'
  | RockShape
  | `dark-${RockShape}`
  | 'crystal'
  | 'snow-bush'
  | 'emberleaf'
  | 'ice'
  | 'basalt'
  | 'vent'
  | 'brain-coral'
  | 'staghorn'
  | 'table-coral'
  | 'tube-sponge'
  | 'sea-fan'
  | 'anemone'
  | 'seagrass'
  | 'kelp'
  | 'sea-pen'
  | 'lantern-coral'
  | 'tube-worms'
  | 'smoker'
  | 'sea-star'
  | 'palm'

export interface PropDef {
  variants: number
  build: (rand: () => number, variant: number, far?: boolean) => THREE.BufferGeometry
  /** Casts a sun shadow. */
  shadow: boolean
  /** How far off it is still worth drawing, in metres. */
  reach: number
  material: 'plant' | 'surface'
  /** Drawn with fewer corners from this far off, in metres: `build` is asked for that kind too. */
  far?: number
}

const FAR = 400
const tree = (kind: TreeKind, variants: number): PropDef => ({
  variants,
  build: (rand) => buildTree(rand, kind),
  shadow: true,
  reach: FAR,
  material: 'plant',
})
const small = (
  variants: number,
  reach: number,
  build: PropDef['build'],
  shadow = false
): PropDef => ({ variants, build, shadow, reach, material: 'plant' })
const rock = (shape: RockShape, dark: boolean): PropDef => ({
  variants: 2,
  build: (rand) => buildRock(rand, shape, dark),
  shadow: true,
  reach: 170,
  material: 'surface',
})

/** Things on the sea floor, where the water hides whatever is further off than this. */
const reef = (
  variants: number,
  build: PropDef['build'],
  reach = 64,
  material: PropDef['material'] = 'surface',
  far?: number
): PropDef => ({ variants, build, shadow: reach > 60 && reach !== 82, reach, material, far })

const SNOW = new THREE.Color(1.2, 1.28, 1.38)
const CRYSTAL_HUES = [0.5, 0.77, 0.88, 0.58]

const DEFS: Record<PropKind, PropDef> = {
  pine: tree('pine', 3),
  oak: tree('oak', 3),
  birch: tree('birch', 2),
  blossom: tree('blossom', 2),
  willow: tree('willow', 2),
  dead: tree('dead', 2),
  'snow-pine': tree('snow-pine', 3),
  charred: tree('charred', 3),
  'snow-bush': small(2, 130, (rand) => buildBush(rand, SNOW, 0x4a5c5c), true),
  emberleaf: small(2, 90, buildEmberleaf),
  bush: small(3, 130, (rand, v) => buildBush(rand, [0x7a9440, 0x5f8038, 0x93a04a][v]), true),
  fern: small(2, 60, buildFern),
  daisy: small(2, 55, (rand) => buildFlowers(rand, 'daisy')),
  poppy: small(2, 55, (rand) => buildFlowers(rand, 'poppy')),
  buttercup: small(2, 55, (rand) => buildFlowers(rand, 'buttercup')),
  lavender: small(2, 60, (rand) => buildFlowers(rand, 'lavender')),
  reeds: small(2, 110, (rand) => buildReeds(rand, false)),
  cattails: small(2, 110, (rand) => buildReeds(rand, true)),
  lily: small(2, 80, (rand, v) => buildLilyPads(rand, v === 1)),
  toadstool: small(2, 40, (rand, v) => buildMushrooms(rand, v ? 0xb5432c : 0xb98a4e)),
  glowcap: {
    ...small(2, 110, (rand, v) => buildMushrooms(rand, v ? 0x58d8d0 : 0xa77cf0, true)),
    material: 'surface',
  },
  boulder: rock('boulder', false),
  slab: rock('slab', false),
  spire: rock('spire', false),
  cluster: rock('cluster', false),
  'dark-boulder': rock('boulder', true),
  'dark-slab': rock('slab', true),
  'dark-spire': rock('spire', true),
  'dark-cluster': rock('cluster', true),
  crystal: {
    variants: 4,
    build: (rand, v) => buildCrystals(rand, CRYSTAL_HUES[v]),
    shadow: true,
    reach: 220,
    material: 'surface',
  },
  ice: {
    variants: 3,
    build: (rand) => buildCrystals(rand, 0.545, 0.34, 0.66),
    shadow: true,
    reach: 220,
    material: 'surface',
  },
  basalt: {
    variants: 3,
    build: buildBasalt,
    shadow: true,
    reach: 220,
    material: 'surface',
  },
  vent: { variants: 2, build: buildVent, shadow: true, reach: 220, material: 'surface' },
  'brain-coral': reef(3, buildBrainCoral, 64, 'surface', 8),
  staghorn: reef(3, buildStaghorn, 64, 'surface', 8),
  'table-coral': reef(3, buildTableCoral, 64, 'surface', 8),
  'tube-sponge': reef(3, buildTubeSponge, 64, 'surface', 8),
  'sea-fan': reef(3, buildSeaFan, 60, 'plant', 8),
  anemone: reef(2, buildAnemone, 38, 'plant'),
  seagrass: reef(2, buildSeagrass, 58, 'plant'),
  kelp: reef(3, buildKelp, 82, 'plant', 20),
  'sea-pen': reef(3, buildSeaPen, 60, 'surface', 8),
  'lantern-coral': reef(2, buildLanternCoral, 60, 'surface', 8),
  'tube-worms': reef(2, buildTubeWorms),
  smoker: reef(2, buildSmoker, 90),
  palm: reef(2, buildPalm, 200, 'plant'),
  'sea-star': reef(2, buildSeaStars, 30),
}

const built = new Map<string, THREE.BufferGeometry>()

export function propDef(kind: PropKind): PropDef {
  return DEFS[kind]
}

/** A prop's mesh. Each is grown once, the first time a map needs it, and kept. */
export function propGeometry(kind: PropKind, variant: number, far = false): THREE.BufferGeometry {
  const key = `${kind}:${variant}:${far}`
  let geometry = built.get(key)
  if (!geometry) {
    let seed = 17 + variant * 131
    for (const letter of kind) seed = seed * 31 + letter.charCodeAt(0)
    geometry = DEFS[kind].build(createRng(seed), variant, far)
    built.set(key, geometry)
  }
  return geometry
}

export function propMaterial(kind: PropKind): THREE.Material {
  return DEFS[kind].material === 'plant' ? plantMaterial() : surfaceMaterial()
}
