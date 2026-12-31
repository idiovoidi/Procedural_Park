import { TAU } from '@core/constants'
import type { Structure } from '@rendering/scene/structures/structure'
import { setDown } from '@rendering/scene/structures/structure'
import { createSeededRandom, hashSeed } from '@systems/creatures/genome/random'
import type { RegionId } from '@systems/evolution/layout'
import * as THREE from 'three'
import { Kit, PAINT } from './kit'
import type { V3 } from './mesh-builder'

/**
 * A camp in the Kinlands: a ring of dens round a painted story stone. What the dens are made of
 * comes from the region, how many there are from how well the camp is doing, and the paint on the
 * stone and pennants from the coats of the kind that lives there.
 */
export interface KinCampLook {
  region: RegionId
  /** 0 a few nests, 1 a camp, 2 a village. */
  level: number
  /** Which way the camp opens. */
  open: number
  /** The kind's colour, sRGB. */
  color: number
  hunters: boolean
  seed: number
  /** What its creatures are like, a byte for each trait in the order of `TRAITS`. */
  traits: Uint8Array
  /** Where dens stand, when that isn't all round the ring: builders put up homes of their own. */
  dens?: DenSpot[]
}

export type DenSpot = { x: number; z: number; turn: number }

const DENS = [3, 5, 8]
/** How wide the way in is, by level, as an angle round the ring. */
const MOUTH = [2.9, 2.1, 1.75]
const RING = 5.9
const DARK = 0x15100c
const BONE = 0xe4dac2

type Rand = () => number

/** A dome with a dark way in, its opening toward +z. */
function dome(
  kit: Kit,
  profile: ReadonlyArray<readonly [number, number]>,
  hex: number,
  surface: Parameters<Kit['turned']>[3],
  door: {
    hex: number
    surface: Parameters<Kit['bent']>[3]
    r: number
    reach: number
    thick: number
  }
): void {
  kit.turned(profile, [0, 0, 0], hex, surface, 18)
  const { r, reach, thick } = door
  const arch: V3[] = []
  for (let i = 0; i <= 6; i++) {
    const a = Math.PI * (i / 6)
    arch.push([Math.cos(a) * r, Math.sin(a) * r * 1.15 - 0.05, reach])
  }
  kit.bent(arch, thick, door.hex, door.surface, 7)
  const hole = new THREE.CircleGeometry(r, 14)
  hole.scale(1, 1.15, 1)
  kit.shape(hole, { at: [0, -0.05, reach + 0.015] }, DARK, 'paint')
  // The passage behind the arch, so the way in isn't a sticker on a curved wall
  const tunnel = new THREE.CylinderGeometry(r * 1.05, r * 1.05, 0.8, 12, 1, true)
  tunnel.rotateX(Math.PI / 2)
  tunnel.scale(1, 1.15, 1)
  kit.shape(tunnel, { at: [0, -0.05, reach - 0.38] }, hex, surface)
}

const DENS_BY_REGION: Record<RegionId, (kit: Kit, rand: Rand) => void> = {
  // Turf mounds with a wooden mouth
  crossing: (kit, rand) => {
    dome(
      kit,
      [
        [1.75, -0.3],
        [1.55, 0.12],
        [1.3, 0.55],
        [0.9, 0.95],
        [0.4, 1.17],
        [0.001, 1.24],
      ],
      0x73803a,
      'gravel',
      { hex: PAINT.oak, surface: 'bark', r: 0.52, reach: 1.42, thick: 0.1 }
    )
    for (let i = 0; i < 5; i++) {
      const a = rand() * TAU
      kit.shape(
        new THREE.IcosahedronGeometry(0.1 + rand() * 0.1, 0),
        { at: [Math.sin(a) * 1.5, 0.08, Math.cos(a) * 1.5] },
        PAINT.stone,
        'rock'
      )
    }
  },
  // Snow over arched bones
  frost: (kit) => {
    dome(
      kit,
      [
        [1.7, -0.3],
        [1.62, 0.3],
        [1.38, 0.8],
        [0.95, 1.2],
        [0.45, 1.42],
        [0.001, 1.48],
      ],
      0xeaf1f7,
      'plaster',
      { hex: BONE, surface: 'paint', r: 0.55, reach: 1.6, thick: 0.1 }
    )
    for (const turn of [0.5, 1.5, 2.6]) {
      kit.group({ at: [0, 0, 0], turn: [0, turn, 0] }, () => {
        kit.bent(
          [
            [-1.74, -0.1, 0],
            [-1.5, 0.75, 0],
            [-0.7, 1.42, 0],
            [0, 1.62, 0],
            [0.7, 1.42, 0],
            [1.5, 0.75, 0],
            [1.74, -0.1, 0],
          ],
          0.06,
          BONE,
          'paint',
          6
        )
      })
    }
  },
  // Tall beehives of straw
  plain: (kit) => {
    dome(
      kit,
      [
        [1.35, -0.3],
        [1.42, 0.35],
        [1.3, 0.95],
        [1.02, 1.5],
        [0.62, 1.95],
        [0.24, 2.25],
        [0.001, 2.42],
      ],
      0xcfa658,
      'shingles',
      { hex: 0xa9793f, surface: 'bark', r: 0.52, reach: 1.36, thick: 0.11 }
    )
    kit.post([0.05, 0.02], 0.5, [0, 2.3, 0], 0x8b6437, 'bark', 6)
  },
  // Reed pods on stilts, out of the wet
  fen: (kit, rand) => {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.3
      kit.post(0.07, 1.5, [Math.sin(a) * 1.1, -0.75, Math.cos(a) * 1.1], 0x6a5a40, 'bark', 6)
    }
    kit.post(1.5, 0.12, [0, 0.68, 0], 0x8b7a52, 'planks', 16)
    kit.group({ at: [0, 0.8, 0] }, () =>
      dome(
        kit,
        [
          [1.2, 0],
          [1.28, 0.4],
          [1.12, 0.9],
          [0.72, 1.35],
          [0.3, 1.62],
          [0.001, 1.76],
        ],
        0x8d9550,
        'shingles',
        { hex: 0x5f6b3a, surface: 'bark', r: 0.46, reach: 1.2, thick: 0.09 }
      )
    )
    kit.box([0.6, 0.07, 1.9], { at: [0, 0.32, 2.2], turn: [0.42, 0, 0] }, 0x8b7a52, 'planks')
    kit.post([0.03, 0.01], 0.6 + rand() * 0.4, [0.2, 2.4, 0], 0x5f6b3a, 'bark', 5)
  },
  // Dens under mossy roots
  wood: (kit, rand) => {
    dome(
      kit,
      [
        [1.6, -0.3],
        [1.5, 0.25],
        [1.22, 0.72],
        [0.8, 1.06],
        [0.35, 1.25],
        [0.001, 1.3],
      ],
      0x6d5a43,
      'rock',
      { hex: PAINT.darkOak, surface: 'bark', r: 0.5, reach: 1.46, thick: 0.12 }
    )
    for (let i = 0; i < 6; i++) {
      const a = 0.75 + (i / 6) * (TAU - 1.1)
      const lean = (rand() - 0.5) * 0.5
      const at = (r: number, y: number, turn: number): V3 => [
        Math.sin(a + turn) * r,
        y,
        Math.cos(a + turn) * r,
      ]
      kit.bent(
        [
          at(0.15, 1.36, 0),
          at(0.85, 1.14, lean * 0.4),
          at(1.45, 0.5, lean),
          at(2, -0.12, lean * 1.6),
        ],
        0.085 + rand() * 0.05,
        PAINT.darkOak,
        'bark',
        6
      )
    }
  },
}

/** The stone in the middle, painted by those who live there. */
function storyStone(kit: Kit, look: KinCampLook, rand: Rand): void {
  kit.group({ at: [0, 0, 0], turn: [-0.05, 0, 0.03] }, () => {
    kit.turned(
      [
        [0.62, -0.3],
        [0.58, 0.3],
        [0.5, 1.2],
        [0.36, 1.85],
        [0.16, 2.12],
        [0.001, 2.18],
      ],
      [0, 0, 0],
      0x9a958c,
      'plaster',
      7
    )
    // Bands of their own colour, and a mark that glows after dark
    for (const [y, r] of [
      [0.52, 0.595],
      [1.42, 0.49],
    ]) {
      kit.post([r, r - 0.012], 0.12, [0, y, 0], look.color, 'paint', 7)
    }
    for (let i = 0; i < 3; i++) {
      kit.shape(
        new THREE.CylinderGeometry(0.075, 0.075, 0.05, 10),
        { at: [(i - 1) * 0.2, 0.96 + (i === 1 ? 0.12 : 0), 0.49], turn: [Math.PI / 2 - 0.1, 0, 0] },
        look.color,
        'lamp'
      )
    }
  })
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + rand() * 0.3
    kit.shape(
      new THREE.IcosahedronGeometry(0.15 + rand() * 0.12, 0),
      { at: [Math.sin(a) * 1.15, 0.03, Math.cos(a) * 1.15], turn: [rand(), rand(), 0] },
      i % 3 === 0 ? look.color : PAINT.stone,
      i % 3 === 0 ? 'paint' : 'rock'
    )
  }
}

/** A leaning pole with a pennant in the kind's colour. */
function pennant(kit: Kit, x: number, z: number, turn: number, color: number): void {
  kit.group({ at: [x, 0, z], turn: [0, turn, 0] }, () => {
    kit.bent(
      [
        [0, -0.2, 0],
        [0.04, 1.3, 0],
        [0.16, 2.5, 0],
        [0.5, 3.05, 0],
      ],
      0.045,
      PAINT.paleOak,
      'bark',
      6
    )
    const cloth = new THREE.BufferGeometry()
    const flag = [0.12, 2.35, 0, 0.42, 2.98, 0, 1.25, 2.4, 0.1]
    cloth.setAttribute('position', new THREE.Float32BufferAttribute([...flag, ...flag], 3))
    cloth.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(12).fill(0), 2))
    cloth.setIndex([0, 1, 2, 5, 4, 3])
    cloth.computeVertexNormals()
    kit.shape(cloth, { at: [0, 0, 0] }, color, 'paint')
  })
}

/** What they live on, heaped for everyone: fruit and roots, or bones. */
function larder(kit: Kit, look: KinCampLook, rand: Rand): void {
  kit.turned(
    [
      [0.5, -0.1],
      [0.85, 0.1],
      [0.95, 0.34],
      [0.82, 0.36],
      [0.5, 0.16],
    ],
    [0, 0, 0],
    0x86683f,
    'shingles',
    14
  )
  const tones = look.hunters ? [BONE, 0xd8ccb0, 0xc9b894] : [0xc8473a, 0xe0a13a, 0x7e9a3e, 0x9a5f86]
  for (let i = 0; i < 15; i++) {
    const a = rand() * TAU
    const r = Math.sqrt(rand()) * 0.62
    const tone = tones[Math.floor(rand() * tones.length)]
    const at: V3 = [Math.sin(a) * r, 0.32 + (0.62 - r) * 0.45, Math.cos(a) * r]
    if (look.hunters) {
      kit.shape(
        new THREE.CapsuleGeometry(0.045, 0.4, 2, 6),
        { at, turn: [rand() * 3, rand() * 3, rand() * 3] },
        tone,
        'paint'
      )
    } else kit.shape(new THREE.IcosahedronGeometry(0.12 + rand() * 0.05, 1), { at }, tone, 'paint')
  }
}

/**
 * Where the dens stand, from the camp's middle, and which way each opens (toward it). The ring is
 * left open toward `open`, the way visitors come, so they look in on the camp and not at its backs.
 */
export function denSpots(level: number, seed: number, open: number): DenSpot[] {
  const rand = createSeededRandom(hashSeed(seed, 11))
  const count = DENS[level]
  const gap = MOUTH[level]
  return Array.from({ length: count }, (_, i) => {
    const a = open + gap / 2 + (i / (count - 1)) * (TAU - gap) + (rand() - 0.5) * 0.2
    const r = RING + (rand() - 0.5) * 1.1 + (level === 2 && i % 2 ? 1.5 : 0)
    return { x: Math.sin(a) * r, z: Math.cos(a) * r, turn: a + Math.PI }
  })
}

/** Build a camp, its middle standing at `site`. */
export function buildKinCamp(
  look: KinCampLook,
  site: { x: number; y: number; z: number }
): Structure {
  const rand = createSeededRandom(hashSeed(look.seed, 29))
  const kit = new Kit()
  storyStone(kit, look, rand)
  const dens = denSpots(look.level, look.seed, look.open)
  for (const { x, z, turn } of look.dens ?? dens) {
    kit.group({ at: [x, 0, z], turn: [0, turn, 0] }, () => DENS_BY_REGION[look.region](kit, rand))
  }
  if (look.level >= 1) {
    const [a, b] = [dens[0], dens[dens.length - 1]]
    pennant(kit, a.x * 0.72, a.z * 0.72, rand() * TAU, look.color)
    pennant(kit, b.x * 0.72, b.z * 0.72, rand() * TAU, look.color)
    kit.group({ at: [2.5, 0, -1.4] }, () => larder(kit, look, rand))
  }
  if (look.level === 2) {
    for (const den of [dens[1], dens[4], dens[6]]) {
      const [x, z] = [den.x * 0.68, den.z * 0.68]
      kit.bent(
        [
          [x, -0.2, z],
          [x, 1.2, z],
          [x + 0.12, 1.75, z],
          [x + 0.36, 1.85, z],
        ],
        0.05,
        PAINT.darkOak,
        'bark',
        6
      )
      kit.shape(
        new THREE.IcosahedronGeometry(0.17, 1),
        { at: [x + 0.4, 1.62, z] },
        PAINT.lamp,
        'lamp'
      )
      kit.light([x + 0.4, 1.62, z], 10)
    }
  }
  kit.light([0, 1.1, 0.7], 6, look.color)
  return setDown('KinCamp', kit, { ...site, rot: 0 })
}
