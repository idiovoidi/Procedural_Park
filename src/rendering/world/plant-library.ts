import { createRng } from '@systems/terrain/noise-utils'
import * as THREE from 'three'
import { plantMaterial } from './plant-material'
import { buildBasalt, buildCrystals, buildRock, buildVent, type RockShape } from './rocks'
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
  | 'dry-bush'
  | 'ice'
  | 'basalt'
  | 'vent'

export interface PropDef {
  variants: number
  build: (rand: () => number, variant: number) => THREE.BufferGeometry
  /** Casts a sun shadow. */
  shadow: boolean
  /** How far off it is still worth drawing, in metres. */
  reach: number
  material: 'plant' | 'surface'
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

const SNOW = new THREE.Color(1.2, 1.28, 1.38)
const CRYSTAL_HUES = [0.5, 0.77, 0.88, 0.58]

const DEFS: Record<PropKind, PropDef> = {
  pine: tree('pine', 3),
  oak: tree('oak', 3),
  birch: tree('birch', 2),
  blossom: tree('blossom', 2),
  willow: tree('willow', 2),
  dead: tree('dead', 2),
  acacia: tree('acacia', 2),
  'snow-pine': tree('snow-pine', 3),
  charred: tree('charred', 3),
  'snow-bush': small(2, 130, (rand) => buildBush(rand, SNOW, 0x4a5c5c), true),
  emberleaf: small(2, 90, buildEmberleaf),
  'dry-bush': small(2, 120, (rand) => buildBush(rand, 0xb39a55), true),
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
}

const built = new Map<string, THREE.BufferGeometry>()

export function propDef(kind: PropKind): PropDef {
  return DEFS[kind]
}

/** A prop's mesh. Each is grown once, the first time a map needs it, and kept. */
export function propGeometry(kind: PropKind, variant: number): THREE.BufferGeometry {
  const key = `${kind}:${variant}`
  let geometry = built.get(key)
  if (!geometry) {
    let seed = 17 + variant * 131
    for (const letter of kind) seed = seed * 31 + letter.charCodeAt(0)
    geometry = DEFS[kind].build(createRng(seed), variant)
    built.set(key, geometry)
  }
  return geometry
}

export function propMaterial(kind: PropKind): THREE.Material {
  return DEFS[kind].material === 'plant' ? plantMaterial() : surfaceMaterial()
}
