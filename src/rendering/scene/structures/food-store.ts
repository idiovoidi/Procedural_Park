import { Kit, PAINT } from '@rendering/world/kit'
import { buildSign } from '@rendering/world/sign'
import { STORE_SITE } from '@systems/layout/park-sites'
import * as THREE from 'three'
import { COUNTER } from '../shopkeeper/site'
import { type Structure, setDown } from './structure'

const WIDTH = 11.4
const DEPTH = 8.8
const FLOOR = 0.4
const WALL = 3.5
const FRONT = DEPTH / 2

const APPLE = 0xb8382c
const PEAR = 0xb5b04a
const ORANGE = 0xd98a2f
const CABBAGE = 0x6f9a4a

/** The food store: a plastered market hall with a timber frame, striped awning and full crates. */
export function buildFoodStore(): Structure {
  const kit = new Kit()
  const top = FLOOR + WALL

  kit.box(
    [WIDTH + 0.4, FLOOR + 0.5, DEPTH + 0.4],
    { at: [0, (FLOOR - 0.5) / 2, 0] },
    PAINT.stone,
    'masonry'
  )
  kit.box([WIDTH, WALL, DEPTH], { at: [0, FLOOR + WALL / 2, 0] }, PAINT.plaster, 'plaster')
  kit.box([WIDTH + 0.08, 0.9, DEPTH + 0.08], { at: [0, FLOOR + 0.45, 0] }, PAINT.stone, 'masonry')

  // The oak frame stands proud of the plaster
  const beam = (size: [number, number, number], at: [number, number, number], lean = 0) =>
    kit.box(size, { at, turn: [0, 0, lean] }, PAINT.darkOak, 'planks')
  for (const z of [-FRONT, FRONT]) {
    for (const x of [-WIDTH / 2, -WIDTH / 6 - 0.2, WIDTH / 6 + 0.2, WIDTH / 2]) {
      beam([0.3, WALL, 0.22], [x, FLOOR + WALL / 2, z])
    }
    beam([WIDTH + 0.2, 0.24, 0.24], [0, FLOOR + 0.98, z])
  }
  for (const x of [-WIDTH / 2, WIDTH / 2]) {
    for (const z of [-FRONT / 3, FRONT / 3]) beam([0.22, WALL, 0.26], [x, FLOOR + WALL / 2, z])
    beam([0.24, 0.24, DEPTH + 0.2], [x, FLOOR + 0.98, 0])
    kit.window(
      1.7,
      1.4,
      { at: [x * 1.004, FLOOR + 2.05, 0], turn: [0, Math.sign(x) * (Math.PI / 2), 0] },
      PAINT.darkOak
    )
    for (const side of [-1, 1]) {
      kit.box(
        [0.2, 0.18, 2.1],
        { at: [x, FLOOR + 2.2, side * (FRONT * 0.68)], turn: [side * 0.85, 0, 0] },
        PAINT.darkOak,
        'planks'
      )
    }
  }
  for (const x of [-3.9, 0, 3.9]) {
    kit.window(
      1.7,
      1.3,
      { at: [x, FLOOR + 2.05, -FRONT - 0.02], turn: [0, Math.PI, 0] },
      PAINT.darkOak
    )
  }
  beam([WIDTH + 0.5, 0.28, DEPTH + 0.5], [0, top, 0])
  kit.gable(WIDTH, DEPTH, top + 0.12, 3, PAINT.redShingle, {
    eaves: 0.8,
    verge: 0.7,
    ends: PAINT.paleOak,
  })
  for (const end of [-1, 1]) {
    kit.window(1.2, 1, {
      at: [end * (WIDTH / 2 + 0.03), top + 1.25, 0],
      turn: [0, (end * Math.PI) / 2, 0],
    })
  }

  // Shop front: wide panes either side of double doors
  for (const x of [-3.75, 3.75]) {
    kit.window(2.7, 1.75, { at: [x, FLOOR + 1.98, FRONT + 0.04] }, PAINT.green)
  }
  for (const side of [-1, 1]) {
    kit.door(1, 2.4, { at: [side * 0.56, FLOOR, FRONT + 0.05] }, PAINT.green)
    kit.box(
      [0.62, 1.05, 0.05],
      { at: [side * 0.56, FLOOR + 1.6, FRONT + 0.13] },
      PAINT.glass,
      'window'
    )
  }
  kit.box([3, FLOOR, 1.1], { at: [0, FLOOR / 2, FRONT + 0.7] }, PAINT.stone, 'masonry')
  kit.box([3.4, FLOOR / 2, 1.8], { at: [0, FLOOR / 4, FRONT + 0.9] }, PAINT.stone, 'masonry')

  // Striped awning with a scalloped edge, on iron arms
  kit.group({ at: [0, FLOOR + 3.05, FRONT + 1.02], turn: [0.36, 0, 0] }, () => {
    kit.box([WIDTH - 0.6, 0.05, 2.15], { at: [0, 0, 0] }, PAINT.red, 'stripes', { grain: 'x' })
  })
  for (let i = 0; i < 24; i++) {
    kit.shape(
      new THREE.CylinderGeometry(0.225, 0.225, 0.03, 12, 1, false, -Math.PI / 2, Math.PI),
      { at: [-5.17 + i * 0.45, FLOOR + 2.68, FRONT + 2.03], turn: [Math.PI / 2, 0, 0] },
      Math.floor(i / 2) % 2 ? PAINT.cream : PAINT.red
    )
  }
  for (const x of [-5, -1.9, 1.9, 5]) {
    kit.bent(
      [
        [x, FLOOR + 2.1, FRONT + 0.05],
        [x, FLOOR + 2.35, FRONT + 0.9],
        [x, FLOOR + 2.66, FRONT + 1.95],
      ],
      0.028,
      PAINT.iron
    )
  }

  // Stock on show under it, stepped so every crate can be seen
  const stalls: Array<[x: number, fruit: number[]]> = [
    [-4.6, Array(12).fill(APPLE)],
    [-3.65, Array(12).fill(PEAR)],
    [-2.7, Array(12).fill(ORANGE)],
    [2.7, Array(8).fill(CABBAGE)],
    [3.65, [APPLE, PEAR, APPLE, PEAR, APPLE, PEAR, APPLE, PEAR]],
    [4.6, Array(12).fill(ORANGE)],
  ]
  for (const side of [-1, 1]) {
    kit.box([3, 0.5, 1.2], { at: [side * 3.65, 0.25, FRONT + 1.05] }, PAINT.oak, 'planks')
  }
  for (const [x, fruit] of stalls)
    kit.crate({ at: [x, 0.5, FRONT + 1.05], turn: [0.16, 0, 0] }, fruit)
  kit.barrel([-6.1, 0, FRONT + 0.3], PAINT.darkOak)
  kit.barrel([-6.35, 0, FRONT - 0.5])
  kit.crate({ at: [6.2, 0, FRONT + 0.2], turn: [0, 0.4, 0] })
  kit.crate({ at: [6.15, 0.52, FRONT + 0.15], turn: [0, 0.1, 0] }, Array(6).fill(CABBAGE))

  // Sacks of feed
  for (const [x, y, z, turn] of [
    [6.3, 0.22, 1.6, 0.2],
    [6.35, 0.22, 0.6, -0.1],
    [6.3, 0.6, 1.1, 0.1],
  ]) {
    const sack = new THREE.SphereGeometry(0.5, 14, 10)
    sack.scale(0.62, 0.42, 1)
    kit.shape(sack, { at: [x, y, z], turn: [0, turn, 0] }, 0xc8b58a, 'plaster')
  }

  // A hand cart waiting for a load
  kit.group({ at: [4.9, 0, FRONT + 2.9], turn: [0, 0.5, 0] }, () => {
    kit.box([1.9, 0.08, 1], { at: [0, 0.62, 0] }, PAINT.oak, 'planks')
    for (const z of [-0.5, 0.5]) {
      kit.box([1.9, 0.22, 0.06], { at: [0, 0.78, z] }, PAINT.oak, 'planks')
      kit.box(
        [1.4, 0.07, 0.07],
        { at: [1.55, 0.66, z * 0.7], turn: [0, 0, 0.12] },
        PAINT.darkOak,
        'planks'
      )
      kit.shape(
        new THREE.TorusGeometry(0.42, 0.045, 7, 24),
        { at: [-0.25, 0.44, z * 1.22] },
        PAINT.darkOak,
        'planks',
        [2.6, 0.3]
      )
      for (let s = 0; s < 4; s++) {
        kit.box(
          [0.82, 0.05, 0.04],
          { at: [-0.25, 0.44, z * 1.22], turn: [0, 0, (s * Math.PI) / 4] },
          PAINT.darkOak,
          'planks'
        )
      }
    }
    kit.crate({ at: [-0.35, 0.66, 0] }, Array(8).fill(APPLE))
  })

  buildCounter(kit)

  for (const x of [-2, 2]) kit.lantern([x, FLOOR + 2.32, FRONT + 1.5], 0.95, 12)

  kit.box(
    [5.3, 1.02, 0.12],
    { at: [0, top + 0.72, FRONT + 0.62], turn: [-0.08, 0, 0] },
    PAINT.darkOak,
    'planks'
  )
  const sign = buildSign('FOOD STORE', 5, 0.82, {
    back: '#f1e4c3',
    ink: '#8c3527',
    edge: '#8c3527',
  })
  sign.position.set(0, top + 0.72, FRONT + 0.7)
  sign.rotation.x = -0.08

  const structure = setDown('FoodStore', kit, STORE_SITE, [sign])
  structure.group.userData.isFoodStore = true
  return structure
}

/** Where the shopkeeper serves: a panelled counter with the scales, a till and what sells. */
function buildCounter(kit: Kit): void {
  const { width, depth, top } = COUNTER
  kit.group({ at: [COUNTER.x, 0, COUNTER.z] }, () => {
    const front = depth / 2
    kit.box([width, top - 0.05, depth], { at: [0, (top - 0.05) / 2, 0] }, PAINT.oak, 'planks', {
      grain: 'y',
    })
    kit.box([width + 0.06, 0.12, depth + 0.06], { at: [0, 0.06, 0] }, PAINT.darkOak, 'planks')
    kit.box([width + 0.06, 0.08, depth + 0.05], { at: [0, top - 0.13, 0] }, PAINT.darkOak, 'planks')
    for (const x of [-1, -1 / 3, 1 / 3, 1]) {
      kit.box(
        [0.09, top - 0.2, 0.04],
        { at: [x * (width / 2 - 0.03), top / 2, front + 0.01] },
        PAINT.green
      )
    }
    kit.box(
      [width + 0.2, 0.06, depth + 0.16],
      { at: [0, top - 0.03, 0] },
      PAINT.darkOak,
      'planks',
      {
        ease: 0.02,
      }
    )

    // Scales: a brass beam with a pan at each end
    kit.group({ at: [-0.72, top, 0.05] }, () => {
      kit.box([0.26, 0.035, 0.15], { at: [0, 0.018, 0] }, PAINT.iron, 'metal')
      kit.post([0.014, 0.01], 0.3, [0, 0.03, 0], PAINT.brass, 'metal')
      kit.box([0.44, 0.016, 0.02], { at: [0, 0.33, 0], turn: [0, 0, 0.07] }, PAINT.brass, 'metal')
      for (const side of [-1, 1]) {
        const y = 0.13 + side * 0.015
        kit.turned(
          [
            [0.001, y - 0.012],
            [0.07, y],
            [0.1, y + 0.022],
            [0.094, y + 0.022],
            [0.001, y + 0.004],
          ],
          [side * 0.215, 0, 0],
          PAINT.brass,
          'metal',
          18
        )
        for (const z of [-0.07, 0.07]) {
          kit.bent(
            [
              [side * 0.215, y + 0.02, z],
              [side * 0.215, 0.33 + side * 0.015, 0],
            ],
            0.002,
            PAINT.iron
          )
        }
      }
      for (const [x, z] of [
        [0.19, 0.02],
        [0.24, -0.03],
      ]) {
        kit.shape(new THREE.SphereGeometry(0.036, 12, 9), { at: [x, 0.185, z] }, APPLE)
      }
    })

    // The till: a wooden cash box with a brass plate
    kit.box([0.34, 0.15, 0.28], { at: [0.82, top + 0.075, -0.04] }, PAINT.darkOak, 'planks')
    kit.box(
      [0.3, 0.05, 0.2],
      { at: [0.82, top + 0.17, -0.08], turn: [0.3, 0, 0] },
      PAINT.oak,
      'planks'
    )
    kit.box([0.12, 0.05, 0.012], { at: [0.82, top + 0.08, 0.105] }, PAINT.brass, 'metal')

    // Jars of sweets for the creatures, and a stack of paper bags
    for (const [x, z, sweet] of [
      [0.5, 0.12, PEAR],
      [0.36, 0.05, ORANGE],
    ]) {
      kit.post(0.052, 0.13, [x, top, z], sweet, 'paint', 16)
      kit.post(0.056, 0.02, [x, top + 0.13, z], PAINT.brass, 'metal', 16)
    }
    for (let i = 0; i < 4; i++) {
      kit.box(
        [0.2, 0.008, 0.15],
        { at: [-0.3 + 0.004 * i, top + 0.006 + 0.009 * i, 0.13], turn: [0, 0.2 - 0.12 * i, 0] },
        0xbfa57a
      )
    }
  })
}
