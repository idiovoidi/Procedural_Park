import type { Random } from '@core/types'
import { type PersonLook, rollLook } from '@rendering/models/person'
import { createSeededRandom } from '@systems/creatures/genome/random'
import type { Job } from '@systems/staff'

/** Each job's clothes, told apart from across the park by their colour. */
const UNIFORM: Record<Job, Partial<PersonLook['outfit']>> = {
  keeper: { shirt: 0x566b45, sleeve: 0.62, trousers: 0x6b5b42, boots: 0x3b2618 },
  groomer: { shirt: 0xb9683a, sleeve: 0.6, trousers: 0x3a4250, boots: 0x5a3c22, apron: 0x4a3123 },
  vet: { shirt: 0x7fb0ad, sleeve: 0.62, trousers: 0x4b5a63, boots: 0x241c17, apron: 0xe8ebe4 },
}

/** A neckerchief for every few levels: none, red, blue, then gold. */
const SCARVES: ReadonlyArray<readonly [level: number, color: number]> = [
  [13, 0xd9a520],
  [7, 0x2f5f9e],
  [4, 0xb23a2e],
]

/** How far up they are, as the colour of their neckerchief shows it. */
export function rankOf(level: number): number {
  const at = SCARVES.findIndex(([from]) => level >= from)
  return at < 0 ? 0 : SCARVES.length - at
}

/**
 * Dice for one person. Their build and skin come first, and are spread evenly over people hired
 * one after another, so a small team is never four of the same.
 */
function spread(seed: number): Random {
  const rest = createSeededRandom(seed * 7919 + 17)
  const first = [(seed * 0.7549 + 0.1) % 1, (seed * 0.5698 + 0.55) % 1]
  return () => first.shift() ?? rest()
}

/** The same person every time for the same `seed`, dressed for their job and level. */
export function employeeLook(seed: number, job: Job, level: number): PersonLook {
  const rank = rankOf(level)
  const look = rollLook(spread(seed), {
    ...UNIFORM[job],
    ...(rank > 0 ? { scarf: SCARVES[SCARVES.length - rank][1] } : {}),
  })
  // Keepers are out in all weathers; the others keep their heads bare, so hair tells them apart
  look.headwear =
    job === 'keeper' ? { style: 'sun-hat', color: 0xc9a96a } : { style: 'none', color: 0 }
  return look
}
