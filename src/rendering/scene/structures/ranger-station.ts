import { Kit, PAINT } from '@rendering/world/kit'
import { buildSign } from '@rendering/world/sign'
import { RANGER_SITE } from '@systems/layout/park-sites'
import * as THREE from 'three'
import { type Structure, setDown } from './structure'

const WIDTH = 10
const DEPTH = 7.6
const FLOOR = 0.55
const WALL = 3
const FRONT = DEPTH / 2

/** The rangers' lodge: a timber cabin on a stone footing with a deep porch looking at the plaza. */
export function buildRangerStation(): Structure {
  const kit = new Kit()
  const top = FLOOR + WALL

  // Stone footing, boarded walls, posts at the corners
  kit.box(
    [WIDTH + 0.4, FLOOR + 0.5, DEPTH + 0.4],
    { at: [0, (FLOOR - 0.5) / 2, 0] },
    PAINT.stone,
    'masonry'
  )
  kit.box([WIDTH, WALL, DEPTH], { at: [0, FLOOR + WALL / 2, 0] }, PAINT.oak, 'planks', {
    grain: 'x',
  })
  for (const x of [-WIDTH / 2, WIDTH / 2]) {
    kit.box([0.12, WALL, DEPTH - 0.1], { at: [x, FLOOR + WALL / 2, 0] }, PAINT.oak, 'planks', {
      grain: 'z',
    })
    for (const z of [-FRONT, FRONT]) {
      kit.box([0.32, WALL, 0.32], { at: [x, FLOOR + WALL / 2, z] }, PAINT.darkOak, 'planks')
    }
  }
  kit.box([WIDTH + 0.5, 0.26, DEPTH + 0.5], { at: [0, top, 0] }, PAINT.darkOak, 'planks')
  kit.gable(WIDTH, DEPTH, top + 0.1, 2.7, PAINT.shingle, { eaves: 0.75, verge: 0.75 })
  for (const end of [-1, 1]) {
    const x = end * (WIDTH / 2 + 0.03)
    kit.window(1.1, 0.95, { at: [x, top + 1.15, 0], turn: [0, (end * Math.PI) / 2, 0] })
    kit.window(1.5, 1.25, { at: [x, FLOOR + 1.6, 0], turn: [0, (end * Math.PI) / 2, 0] })
  }
  for (const x of [-3, 0, 3]) {
    kit.window(1.3, 1.25, { at: [x, FLOOR + 1.6, -FRONT - 0.03], turn: [0, Math.PI, 0] })
  }

  // Front: a door between two shuttered windows with flower boxes
  kit.door(1.25, 2.15, { at: [0, FLOOR, FRONT + 0.04] }, PAINT.green)
  for (const x of [-3, 3]) {
    kit.window(1.5, 1.25, { at: [x, FLOOR + 1.6, FRONT + 0.03] })
    for (const side of [-1, 1]) {
      kit.box(
        [0.5, 1.4, 0.07],
        { at: [x + side * 1.12, FLOOR + 1.6, FRONT + 0.05] },
        PAINT.green,
        'planks',
        { grain: 'x' }
      )
    }
    kit.box([1.6, 0.28, 0.34], { at: [x, FLOOR + 0.62, FRONT + 0.22] }, PAINT.darkOak, 'planks')
    for (let i = 0; i < 9; i++) {
      const hex = [0xd9574a, 0xf0c95a, 0xe9e3d2][i % 3]
      kit.shape(
        new THREE.IcosahedronGeometry(0.1, 1),
        {
          at: [
            x - 0.66 + i * 0.165,
            FLOOR + 0.83 + (i % 2) * 0.05,
            FRONT + 0.22 + ((i % 3) - 1) * 0.06,
          ],
        },
        i % 2 ? hex : 0x55773a
      )
    }
  }

  // Porch: deck, posts with braces, rail and a lean-to roof
  const deckZ = FRONT + 1.3
  kit.box([WIDTH, 0.16, 2.5], { at: [0, FLOOR - 0.08, deckZ] }, PAINT.paleOak, 'planks', {
    grain: 'x',
  })
  kit.box(
    [WIDTH - 0.3, FLOOR + 0.3, 2.2],
    { at: [0, (FLOOR - 0.5) / 2, deckZ] },
    PAINT.darkOak,
    'planks',
    { grain: 'x' }
  )
  const rail = FRONT + 2.35
  for (const x of [-4.8, -1.5, 1.5, 4.8]) {
    kit.box([0.2, 2.45, 0.2], { at: [x, FLOOR + 1.22, rail] }, PAINT.darkOak, 'planks')
    for (const side of [-1, 1]) {
      if (Math.abs(x + side) > 5) continue
      kit.box(
        [0.1, 0.75, 0.1],
        { at: [x + side * 0.27, FLOOR + 2.12, rail], turn: [0, 0, side * -0.8] },
        PAINT.darkOak,
        'planks'
      )
    }
  }
  kit.box([WIDTH + 0.1, 0.2, 0.22], { at: [0, FLOOR + 2.5, rail] }, PAINT.darkOak, 'planks')
  for (const side of [-1, 1]) {
    for (const y of [0.45, 0.95]) {
      kit.box([3.2, 0.09, 0.09], { at: [side * 3.15, FLOOR + y, rail] }, PAINT.paleOak, 'planks')
    }
    for (let i = 0; i < 8; i++) {
      kit.box(
        [0.06, 0.5, 0.06],
        { at: [side * (1.85 + i * 0.38), FLOOR + 0.7, rail] },
        PAINT.paleOak,
        'planks'
      )
    }
  }
  // The lean-to runs from under the eaves out past the posts
  kit.group({ at: [0, FLOOR + 2.98, FRONT + 1.32], turn: [0.25, 0, 0] }, () => {
    kit.box([WIDTH + 0.9, 0.1, 3], { at: [0, 0, 0] }, PAINT.darkOak, 'planks')
    kit.box([WIDTH + 0.95, 0.07, 3.05], { at: [0, 0.08, 0] }, PAINT.shingle, 'shingles', {
      grain: 'x',
    })
  })
  for (let i = 0; i < 3; i++) {
    kit.box(
      [2.2, 0.18, 0.4],
      { at: [0, FLOOR - 0.12 - i * 0.18, FRONT + 2.72 + i * 0.34] },
      PAINT.stone,
      'masonry'
    )
  }
  kit.lantern([-1, FLOOR + 2.05, FRONT + 0.32], 0.9, 11)
  kit.lantern([1, FLOOR + 2.05, FRONT + 0.32], 0.9, 11)

  // Chimney of field stone, up the side wall
  kit.box([1.15, 5.9, 1.3], { at: [WIDTH / 2 + 0.45, 2.9, -1.9] }, PAINT.darkStone, 'masonry')
  kit.box([0.85, 1.9, 1], { at: [WIDTH / 2 + 0.45, 6.4, -1.9] }, PAINT.darkStone, 'masonry')
  kit.box([1.1, 0.18, 1.25], { at: [WIDTH / 2 + 0.45, 7.4, -1.9] }, PAINT.stone, 'masonry')

  // Life about the place
  kit.bench({ at: [-3.1, FLOOR, FRONT + 0.75] }, PAINT.paleOak)
  kit.barrel([4.2, FLOOR, FRONT + 0.7])
  kit.crate({ at: [3.2, FLOOR, FRONT + 0.75], turn: [0, 0.3, 0] })
  // A stack of cut logs against the back wall
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 9 - row; i++) {
      kit.shape(
        new THREE.CylinderGeometry(0.15, 0.15, 0.8, 7),
        {
          at: [-1.6 + i * 0.31 + row * 0.155, 0.15 + row * 0.27, -FRONT - 0.7],
          turn: [Math.PI / 2, 0, 0],
        },
        i % 3 ? 0xa67c52 : 0x8c6844,
        'bark',
        [0.9, 0.8]
      )
    }
  }

  const sign = buildSign('RANGER STATION', 3.8, 0.7, {
    back: '#2c4a33',
    ink: '#f1e6c4',
    edge: '#c79b4b',
  })
  sign.position.set(0, FLOOR + 2.86, FRONT + 2.86)
  kit.box([4, 0.86, 0.1], { at: [0, FLOOR + 2.86, FRONT + 2.78] }, PAINT.darkOak, 'planks')

  // Flagpole by the corner; the flag is its own piece, so it can fly
  kit.post([0.08, 0.05], 7.6, [-WIDTH / 2 - 0.9, 0, FRONT + 1.2], PAINT.cream, 'paint', 10)
  kit.shape(
    new THREE.SphereGeometry(0.12, 12, 8),
    { at: [-WIDTH / 2 - 0.9, 7.65, FRONT + 1.2] },
    PAINT.brass,
    'metal'
  )
  const cloth = new THREE.PlaneGeometry(2, 1.15, 14, 4)
  cloth.translate(1, 0, 0)
  const flag = new THREE.Mesh(
    cloth,
    new THREE.MeshStandardMaterial({ color: PAINT.green, side: THREE.DoubleSide, roughness: 0.9 })
  )
  flag.name = 'Flag'
  flag.position.set(-WIDTH / 2 - 0.84, 6.9, FRONT + 1.2)
  flag.castShadow = true
  const rest = (cloth.attributes.position.array as Float32Array).slice()

  const structure = setDown('RangerStation', kit, RANGER_SITE, [sign, flag])
  structure.animate = (time) => {
    const at = cloth.attributes.position
    for (let i = 0; i < at.count; i++) {
      const x = rest[i * 3]
      at.setZ(i, Math.sin(x * 3.2 - time * 4.2) * 0.16 * (x / 2))
      at.setY(i, rest[i * 3 + 1] - x * x * 0.05 + Math.sin(x * 2 - time * 3) * 0.03 * x)
    }
    at.needsUpdate = true
    cloth.computeVertexNormals()
  }
  return structure
}
