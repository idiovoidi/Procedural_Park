/**
 * What a person looks like: every choice that makes one person different from another. The same
 * figure is grown for all of them (see model.ts), so any look works with any movement.
 */

import type { Random } from '@core/types'

export type HairStyle = 'bald' | 'short' | 'side' | 'curly' | 'bob' | 'bun' | 'ponytail'
export type BeardStyle = 'none' | 'moustache' | 'full' | 'stubble'
export type HeadwearStyle = 'none' | 'flat-cap' | 'sun-hat'

export type PersonLook = {
  /** Standing height in metres. */
  height: number
  /** 0 slight, 1 heavy. */
  build: number
  /** 0 narrow shoulders and wide hips, 1 broad shoulders and narrow hips. */
  frame: number
  /** 0 palest, 1 darkest. */
  skin: number
  /** 0 young, 1 old: hollows, lines and grey hair. */
  age: number
  face: {
    /** Each 0..1, with 0.5 the middle of the range. */
    width: number
    jaw: number
    nose: number
    eyes: number
    lips: number
    /** Iris colour. */
    iris: number
  }
  hair: { style: HairStyle; color: number }
  beard: BeardStyle
  glasses: boolean
  headwear: { style: HeadwearStyle; color: number }
  outfit: {
    shirt: number
    /** A second colour for a checked shirt. */
    check?: number
    /** How far down the arm sleeves reach: 0.5 the elbow, 1 the wrist. */
    sleeve: number
    trousers: number
    boots: number
    apron?: number
    /** A neckerchief. */
    scarf?: number
  }
}

const HAIR = [0x17120f, 0x2b1b12, 0x4a2d1a, 0x6b4526, 0x6e3a20, 0x9a6b38, 0xb98d52]
const IRIS = [0x3d2817, 0x4a331c, 0x55492b, 0x4a523f, 0x485563]
const SHIRTS = [0xd8cfba, 0x7f93a3, 0x8a4a3a, 0x5d6b4c, 0xb58b4a, 0x4f5d75]
const TROUSERS = [0x4a4237, 0x3a4250, 0x5a5140, 0x2f3331]
const BOOTS = [0x3b2618, 0x241c17, 0x5a3c22]
const STYLES: HairStyle[] = ['short', 'side', 'curly', 'bob', 'bun', 'ponytail', 'bald']
const HATS: HeadwearStyle[] = ['none', 'none', 'flat-cap', 'sun-hat']
const TWEED = [0x6a5a45, 0x4c5346, 0x5b5f66]
const STRAW = [0xc9a96a, 0xb8945a, 0xd8c08a]
const BEARDS: BeardStyle[] = ['none', 'none', 'stubble', 'moustache', 'full']

const pick = <T>(list: readonly T[], at: number): T =>
  list[Math.min(list.length - 1, Math.floor(at * list.length))]

/** A different person for every roll. Pass `outfit` for a uniform. */
export function rollLook(random: Random, outfit: Partial<PersonLook['outfit']> = {}): PersonLook {
  const frame = random()
  const skin = random()
  const hat = pick(HATS, random())
  return {
    height: 1.58 + 0.14 * random() + 0.14 * frame,
    build: random() ** 1.4,
    frame,
    skin,
    age: 0.9 * random() ** 1.8,
    face: {
      width: random(),
      jaw: 0.6 * frame + 0.4 * random(),
      nose: random(),
      eyes: random(),
      lips: random(),
      iris: pick(IRIS, random()),
    },
    hair: { style: pick(STYLES, random()), color: pick(HAIR, random() * (1 - 0.75 * skin)) },
    beard: frame > 0.55 ? pick(BEARDS, random()) : 'none',
    glasses: random() < 0.25,
    headwear: {
      style: hat,
      color: pick(hat === 'sun-hat' ? STRAW : TWEED, random()),
    },
    outfit: {
      shirt: pick(SHIRTS, random()),
      sleeve: random() < 0.5 ? 0.62 : 0.97,
      trousers: pick(TROUSERS, random()),
      boots: pick(BOOTS, random()),
      ...outfit,
    },
  }
}
