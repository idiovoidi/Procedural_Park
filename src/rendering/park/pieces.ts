import { GAME_CONFIG } from '@core/constants'
import { Kit, PAINT } from '@rendering/world/kit'
import type { PropKind } from '@systems/park'
import * as THREE from 'three'

/** The shapes of everything a player can build. Each stands on y = 0, centred on its cell. */

const CELL = GAME_CONFIG.PARK.CELL_SIZE_M
const HALF = CELL / 2
const TAU = Math.PI * 2

export type FencePiece = 'fence' | 'tall' | 'gate'

/** One edge of a cell, running along x. */
export function buildFencePiece(kind: FencePiece): THREE.BufferGeometry {
  const kit = new Kit()
  if (kind === 'fence') {
    for (const x of [-HALF, HALF]) {
      kit.box([0.17, 1.5, 0.17], { at: [x, 0.55, 0] }, PAINT.oak, 'planks', { ease: 0.045 })
    }
    kit.box([0.12, 1.2, 0.1], { at: [0, 0.5, -0.05] }, PAINT.oak, 'planks')
    for (const [y, tip] of [
      [0.32, 0.012],
      [0.68, -0.014],
      [1.04, 0.008],
    ]) {
      kit.box(
        [CELL + 0.06, 0.14, 0.05],
        { at: [0, y, 0.05], turn: [0, 0, tip] },
        PAINT.paleOak,
        'planks'
      )
    }
    return kit.geometry()
  }
  if (kind === 'tall') {
    // Iron bars between timber posts: high enough for things that hover
    for (const x of [-HALF, HALF]) {
      kit.box([0.2, 3.3, 0.2], { at: [x, 1.45, 0] }, PAINT.darkOak, 'planks', { ease: 0.05 })
      kit.box([0.28, 0.1, 0.28], { at: [x, 3.12, 0] }, PAINT.iron, 'metal')
    }
    for (const y of [0.2, 1.5, 2.85]) {
      kit.box([CELL, 0.08, 0.06], { at: [0, y, 0] }, PAINT.iron, 'metal')
    }
    for (let i = 1; i < 9; i++) {
      kit.shape(
        new THREE.CylinderGeometry(0.018, 0.018, 2.85, 5),
        { at: [-HALF + (i * CELL) / 9, 1.52, 0] },
        PAINT.iron,
        'metal'
      )
    }
    return kit.geometry()
  }
  for (const x of [-HALF, HALF]) {
    kit.box([0.22, 1.75, 0.22], { at: [x, 0.62, 0] }, PAINT.darkOak, 'planks', { ease: 0.05 })
    kit.shape(new THREE.SphereGeometry(0.11, 10, 8), { at: [x, 1.56, 0] }, PAINT.brass, 'metal')
  }
  for (const x of [-0.84, 0.84])
    kit.box([0.09, 0.96, 0.07], { at: [x, 0.6, 0] }, PAINT.cream, 'planks')
  for (const y of [0.2, 0.42, 0.66, 1]) {
    kit.box([1.72, 0.09, 0.05], { at: [0, y, 0] }, PAINT.cream, 'planks')
  }
  kit.box([1.84, 0.09, 0.045], { at: [0, 0.6, -0.045], turn: [0, 0, 0.45] }, PAINT.cream, 'planks')
  kit.box([0.2, 0.07, 0.12], { at: [0.84, 0.78, 0.03] }, PAINT.brass, 'metal')
  return kit.geometry()
}

const PIECES: Record<PropKind, (kit: Kit) => void> = {
  trough: (kit) => {
    for (const side of [-1, 1]) {
      kit.box(
        [1.35, 0.34, 0.06],
        { at: [0, 0.34, side * 0.27], turn: [side * 0.22, 0, 0] },
        PAINT.oak,
        'planks'
      )
      kit.box([0.07, 0.38, 0.6], { at: [side * 0.66, 0.33, 0] }, PAINT.oak, 'planks')
      for (const z of [-0.22, 0.22]) {
        kit.box([0.09, 0.4, 0.09], { at: [side * 0.52, 0.12, z] }, PAINT.darkOak, 'planks')
      }
    }
    kit.box([1.3, 0.05, 0.42], { at: [0, 0.2, 0] }, PAINT.darkOak, 'planks')
    // Feed: a low heap of grain and greens
    const heap = new THREE.SphereGeometry(0.5, 16, 8, 0, TAU, 0, Math.PI / 2)
    heap.scale(1.2, 0.26, 0.42)
    kit.shape(heap, { at: [0, 0.32, 0] }, 0xc9a253, 'gravel')
    for (let i = 0; i < 6; i++) {
      kit.shape(
        new THREE.IcosahedronGeometry(0.07, 1),
        { at: [-0.45 + i * 0.18, 0.44 - Math.abs(i - 2.5) * 0.018, (i % 2) * 0.12 - 0.06] },
        i % 2 ? 0x7d9b46 : 0xc4622d
      )
    }
  },
  hopper: (kit) => {
    for (const [x, z] of [
      [-0.38, -0.38],
      [0.38, -0.38],
      [0.38, 0.38],
      [-0.38, 0.38],
    ]) {
      kit.box([0.08, 0.75, 0.08], { at: [x, 0.35, z] }, PAINT.darkOak, 'planks')
    }
    kit.shape(
      new THREE.CylinderGeometry(0.6, 0.16, 0.62, 4, 1),
      { at: [0, 0.78, 0], turn: [0, Math.PI / 4, 0] },
      PAINT.steel,
      'metal'
    )
    kit.box([0.9, 0.42, 0.9], { at: [0, 1.28, 0] }, PAINT.steel, 'metal')
    kit.group({ at: [0, 0, 0] }, () =>
      kit.gable(0.9, 0.9, 1.48, 0.26, PAINT.redShingle, { eaves: 0.12, verge: 0.12 })
    )
    kit.box([0.9, 0.1, 0.6], { at: [0, 0.2, 0] }, PAINT.oak, 'planks')
    kit.shape(
      new THREE.SphereGeometry(0.2, 12, 6, 0, TAU, 0, Math.PI / 2),
      { at: [0, 0.25, 0] },
      0xc9a253,
      'gravel'
    )
  },
  bin: (kit) => {
    kit.turned(
      [
        [0.44, 0],
        [0.52, 0.42],
        [0.52, 0.72],
        [0.47, 0.72],
        [0.45, 0.6],
        [0, 0.6],
      ],
      [0, 0, 0],
      PAINT.oak,
      'planks',
      18
    )
    for (const [y, r] of [
      [0.14, 0.475],
      [0.62, 0.53],
    ]) {
      kit.shape(
        new THREE.TorusGeometry(r, 0.022, 5, 24),
        { at: [0, y, 0], turn: [Math.PI / 2, 0, 0] },
        PAINT.iron,
        'metal'
      )
    }
    for (let i = 0; i < 8; i++) {
      const angle = i * 2.4
      const r = 0.1 + (i / 8) * 0.26
      kit.shape(
        new THREE.IcosahedronGeometry(0.13, 1),
        { at: [Math.cos(angle) * r, 0.68 - r * 0.2, Math.sin(angle) * r] },
        [0xe5dcc6, 0xb9a88a, 0x8fb0b8][i % 3],
        'plaster'
      )
    }
  },
  collector: (kit) => {
    kit.turned(
      [
        [0.42, -0.05],
        [0.4, 0.1],
        [0.2, 0.18],
        [0.12, 0.3],
        [0.09, 1.05],
        [0.2, 1.14],
        [0.18, 1.24],
        [0, 1.3],
      ],
      [0, 0, 0],
      PAINT.slate,
      'metal',
      16
    )
    kit.shape(
      new THREE.TorusGeometry(0.4, 0.045, 8, 32),
      { at: [0, 0.72, 0], turn: [Math.PI / 2, 0, 0] },
      PAINT.labLight,
      'lamp'
    )
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU
      kit.box(
        [0.34, 0.03, 0.04],
        { at: [Math.cos(a) * 0.23, 0.72, Math.sin(a) * 0.23], turn: [0, -a, 0] },
        PAINT.steel,
        'metal'
      )
    }
    kit.shape(new THREE.SphereGeometry(0.1, 12, 10), { at: [0, 1.4, 0] }, PAINT.labLight, 'lamp')
  },
  silo: (kit) => {
    kit.post(0.78, 0.18, [0, 0, 0], PAINT.stone, 'masonry', 20)
    kit.post(0.66, 2.2, [0, 0.16, 0], PAINT.steel, 'metal', 24)
    for (let i = 0; i < 5; i++) {
      kit.shape(
        new THREE.TorusGeometry(0.665, 0.02, 5, 28),
        { at: [0, 0.4 + i * 0.44, 0], turn: [Math.PI / 2, 0, 0] },
        PAINT.steel,
        'metal'
      )
    }
    kit.shape(
      new THREE.ConeGeometry(0.76, 0.5, 24),
      { at: [0, 2.6, 0] },
      PAINT.red,
      'shingles',
      [4.8, 0.8]
    )
    kit.shape(new THREE.SphereGeometry(0.08, 10, 8), { at: [0, 2.87, 0] }, PAINT.brass, 'metal')
    for (const x of [-0.13, 0.13])
      kit.box([0.03, 2.1, 0.03], { at: [x, 1.2, 0.74] }, PAINT.iron, 'metal')
    for (let i = 0; i < 7; i++)
      kit.box([0.26, 0.025, 0.03], { at: [0, 0.35 + i * 0.3, 0.74] }, PAINT.iron, 'metal')
  },
  valve: (kit) => {
    kit.box([0.95, 0.16, 0.6], { at: [0, 0.06, 0] }, PAINT.stone, 'masonry')
    kit.bent(
      [
        [-0.38, 0.1, 0],
        [-0.38, 0.5, 0],
        [-0.2, 0.62, 0],
        [0.2, 0.62, 0],
        [0.38, 0.5, 0],
        [0.38, 0.1, 0],
      ],
      0.09,
      PAINT.steel
    )
    kit.post(0.05, 0.32, [0, 0.66, 0], PAINT.iron, 'metal')
    kit.shape(
      new THREE.TorusGeometry(0.24, 0.03, 8, 26),
      { at: [0, 1, 0], turn: [Math.PI / 2, 0, 0] },
      PAINT.red
    )
    for (let i = 0; i < 2; i++)
      kit.box([0.46, 0.03, 0.04], { at: [0, 1, 0], turn: [0, (i * Math.PI) / 2, 0] }, PAINT.red)
    kit.box([0.34, 0.3, 0.16], { at: [0, 0.36, 0.26] }, PAINT.brass, 'metal')
  },
  farm: (kit) => {
    for (const side of [-1, 1]) {
      kit.box([1.8, 0.3, 0.09], { at: [0, 0.12, side * 0.86] }, PAINT.paleOak, 'planks')
      kit.box([0.09, 0.3, 1.8], { at: [side * 0.86, 0.12, 0] }, PAINT.paleOak, 'planks')
    }
    kit.box([1.66, 0.2, 1.66], { at: [0, 0.12, 0] }, 0x55391f, 'gravel')
    for (let row = 0; row < 4; row++) {
      const z = -0.6 + row * 0.4
      kit.box([1.55, 0.08, 0.2], { at: [0, 0.22, z] }, 0x64452a, 'gravel')
      for (let i = 0; i < 6; i++) {
        const x = -0.62 + i * 0.25
        const crop = row % 2 === 0
        // Cabbages in one row, carrot tops in the next
        if (crop) {
          kit.shape(
            new THREE.IcosahedronGeometry(0.1, 1),
            { at: [x, 0.32, z] },
            i % 2 ? 0x7fa04a : 0x91ae5a
          )
          continue
        }
        kit.shape(
          new THREE.ConeGeometry(0.045, 0.1, 7),
          { at: [x, 0.28, z], turn: [Math.PI, 0, 0] },
          0xd5752c
        )
        for (let leaf = 0; leaf < 4; leaf++) {
          const a = leaf * 1.57 + i
          kit.shape(
            new THREE.ConeGeometry(0.022, 0.24, 4),
            {
              at: [x + Math.cos(a) * 0.045, 0.41, z + Math.sin(a) * 0.045],
              turn: [Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4],
            },
            0x5f8a37
          )
        }
      }
    }
  },
  den: (kit) => {
    // A turf-roofed burrow with a round stone doorway and straw spilling out
    const mound = new THREE.SphereGeometry(0.95, 26, 14, 0, TAU, 0, Math.PI / 2)
    mound.scale(1, 0.95, 1)
    kit.shape(mound, { at: [0, -0.05, -0.05] }, 0x8a8f5a, 'rock')
    kit.shape(
      new THREE.TorusGeometry(0.4, 0.12, 9, 26),
      { at: [0, 0.38, 0.72], turn: [-0.18, 0, 0] },
      PAINT.stone,
      'masonry',
      [2.6, 0.7]
    )
    kit.shape(
      new THREE.CircleGeometry(0.4, 26),
      { at: [0, 0.38, 0.79], turn: [-0.18, 0, 0] },
      0x14100c
    )
    const straw = new THREE.SphereGeometry(0.42, 14, 6, 0, TAU, 0, Math.PI / 2)
    straw.scale(1, 0.24, 0.6)
    kit.shape(straw, { at: [0, 0, 0.88] }, 0xd2b368, 'bark')
    kit.lantern([0.52, 0.86, 0.68], 0.55, 1, 0xff9ec4)
    kit.lamps.length = 0
  },
  toy: (kit) => {
    kit.shape(
      new THREE.SphereGeometry(0.36, 24, 16),
      { at: [0.3, 0.36, 0.25] },
      0xd9683a,
      'stripes',
      [3.6, 1]
    )
    // A rubbing post and a tyre on a rope
    kit.box([0.12, 1.5, 0.12], { at: [-0.72, 0.7, -0.45] }, PAINT.oak, 'planks')
    kit.box([0.12, 1.5, 0.12], { at: [0.55, 0.7, -0.45] }, PAINT.oak, 'planks')
    kit.box([1.55, 0.12, 0.12], { at: [-0.08, 1.45, -0.45] }, PAINT.oak, 'planks')
    kit.post(0.014, 0.42, [-0.1, 1, -0.45], 0xc2a878, 'bark', 6)
    kit.shape(new THREE.TorusGeometry(0.22, 0.08, 10, 24), { at: [-0.1, 0.74, -0.45] }, 0x2c2d2f)
  },
  shelter: (kit) => {
    for (const [x, z] of [
      [-0.72, -0.62],
      [0.72, -0.62],
      [0.72, 0.62],
      [-0.72, 0.62],
    ]) {
      kit.box([0.12, 1.1, 0.12], { at: [x, 0.52, z] }, PAINT.darkOak, 'planks')
    }
    kit.box([1.5, 0.85, 0.06], { at: [0, 0.5, -0.64] }, PAINT.oak, 'planks')
    kit.gable(1.5, 1.35, 1.05, 0.55, PAINT.shingle, { eaves: 0.2, verge: 0.18 })
    const bed = new THREE.SphereGeometry(0.62, 16, 6, 0, TAU, 0, Math.PI / 2)
    bed.scale(1.05, 0.2, 0.85)
    kit.shape(bed, { at: [0, 0, -0.05] }, 0xd2b368, 'bark')
  },
  // Drawn from the plant library instead (see ParkView)
  plant: () => {},
}

export function buildPropPiece(kind: PropKind): THREE.BufferGeometry {
  const kit = new Kit()
  PIECES[kind](kit)
  return kit.geometry()
}

/** The timber frame of one cell of roof; the glass over it is a pane of its own. */
export function buildRoofFrame(): THREE.BufferGeometry {
  const kit = new Kit()
  for (const side of [-1, 1]) {
    kit.box([CELL, 0.09, 0.07], { at: [0, 0, side * (HALF - 0.035)] }, PAINT.paleOak, 'planks')
    kit.box([0.07, 0.09, CELL], { at: [side * (HALF - 0.035), 0, 0] }, PAINT.paleOak, 'planks')
  }
  kit.box([0.05, 0.06, CELL], { at: [0, 0, 0] }, PAINT.paleOak, 'planks')
  return kit.geometry()
}
