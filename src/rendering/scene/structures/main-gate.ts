import { Kit, PAINT } from '@rendering/world/kit'
import { buildSign } from '@rendering/world/sign'
import { GATE_SITE } from '@systems/layout/park-sites'
import { type Structure, setDown } from './structure'

const PIER = 5.6

/** The way in: two stone gate towers carrying a timber arch and the park's name. */
export function buildMainGate(): Structure {
  const kit = new Kit()
  for (const side of [-1, 1]) {
    const x = side * PIER
    kit.box([2.3, 0.7, 2.3], { at: [x, 0.2, 0] }, PAINT.darkStone, 'masonry')
    kit.box([1.8, 5.2, 1.8], { at: [x, 2.9, 0] }, PAINT.stone, 'masonry')
    kit.box([2.1, 0.26, 2.1], { at: [x, 5.55, 0] }, PAINT.darkStone, 'masonry')
    // A little pitched cap on each tower
    kit.group({ at: [x, 0, 0], turn: [0, Math.PI / 2, 0] }, () => {
      kit.gable(1.9, 1.9, 5.7, 1.15, PAINT.shingle, { eaves: 0.35, verge: 0.35 })
    })
    for (const z of [-1, 1]) kit.lantern([x, 3.9, z * 1.18], 1.25, 13)
    // Low walls run back to the fence
    kit.box([1.6, 1.5, 0.7], { at: [side * 7.2, 0.65, 0] }, PAINT.stone, 'masonry')
    kit.box([1.8, 0.16, 0.9], { at: [side * 7.2, 1.45, 0] }, PAINT.darkStone, 'masonry')
    // Open leaves of the gate, folded back
    kit.group({ at: [side * 4.65, 0, 0], turn: [0, side * -1.25, 0] }, () => {
      const leaf = side * -1.5
      for (const y of [0.45, 1.35, 2.2]) {
        kit.box([3, 0.16, 0.1], { at: [leaf, y, 0] }, PAINT.darkOak, 'planks')
      }
      for (let i = 0; i < 9; i++) {
        kit.box(
          [0.17, 2.15, 0.06],
          { at: [leaf - 1.36 + i * 0.34, 1.32, 0.07] },
          PAINT.oak,
          'planks'
        )
      }
      kit.box(
        [3.2, 0.12, 0.08],
        { at: [leaf, 1.32, -0.05], turn: [0, 0, side * 0.6] },
        PAINT.darkOak,
        'planks'
      )
    })
  }

  // Twin bowed beams with struts between, and the name hung below
  for (const z of [-0.45, 0.45]) {
    const bow = (rise: number, y: number): Array<[number, number, number]> =>
      [-1, -0.5, 0, 0.5, 1].map((t) => [t * (PIER - 0.7), y + rise * (1 - t * t), z])
    kit.bent(bow(1.7, 4.7), 0.17, PAINT.darkOak, 'planks')
    kit.bent(bow(1.05, 4.15), 0.13, PAINT.darkOak, 'planks')
  }
  for (let i = -4; i <= 4; i++) {
    const t = i / 4.6
    const low = 4.15 + 1.05 * (1 - t * t)
    const high = 4.7 + 1.7 * (1 - t * t)
    for (const z of [-0.45, 0.45]) {
      kit.box(
        [0.11, high - low, 0.11],
        { at: [t * (PIER - 0.7), (low + high) / 2, z] },
        PAINT.oak,
        'planks'
      )
    }
    kit.box([0.1, 0.1, 1.05], { at: [t * (PIER - 0.7), high, 0] }, PAINT.oak, 'planks')
  }
  kit.box([6.4, 1.15, 0.16], { at: [0, 4.5, 0] }, PAINT.darkOak, 'planks')
  for (const x of [-2.6, 2.6]) kit.box([0.06, 0.7, 0.06], { at: [x, 5.25, 0] }, PAINT.iron, 'metal')
  const signs = [0, Math.PI].map((turn) => {
    const sign = buildSign('WILDLIFE PARK', 6.1, 0.92, {
      back: '#2c4a33',
      ink: '#f4e8c6',
      edge: '#c79b4b',
    })
    sign.position.set(0, 4.5, turn ? -0.09 : 0.09)
    sign.rotation.y = turn
    return sign
  })
  return setDown('MainGate', kit, GATE_SITE, signs)
}
