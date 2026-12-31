/**
 * Body plans of the sea creatures. Their wild weight is 0: they are allowed for aquatic
 * creatures, but `generateGenome(seed)` never picks one by chance, so every wild creature, shared
 * seed and species name from before they existed stays exactly as it was. They come from
 * `generateSeaGenome(seed, plan)` instead, which the underwater world uses.
 */

import type { ArchetypeTheme } from './archetype-themes'
import type { BodyPlan } from './body-plans'
import type { SeaPlanId } from './types'

type Hues = ArchetypeTheme['hueBands']

const REEF: Hues = [
  [0.0, 0.14],
  [0.45, 0.62],
  [0.78, 0.95],
]
const OPEN: Hues = [[0.5, 0.66]]
const DEEP: Hues = [
  [0.6, 0.8],
  [0.93, 1.02],
]
const SHELL: Hues = [
  [0.0, 0.12],
  [0.28, 0.42],
  [0.54, 0.62],
]

const sea = (
  id: SeaPlanId,
  bodyTypes: BodyPlan['bodyTypes'],
  hueBands: Hues,
  sizes: ArchetypeTheme['sizes'],
  extras: BodyPlan['extras'],
  more: Partial<BodyPlan> = {},
  theme: Partial<ArchetypeTheme> = {}
): BodyPlan => ({
  id,
  locomotion: 'swim',
  archetypes: { aquatic: 0 },
  torso: [
    ['ellipsoid', 1],
    ['capsule', 1],
  ],
  bodyTypes,
  proportion: { width: 1, height: 1, length: 1 },
  headLift: 0.1,
  headChance: 1,
  eyes: [[2, 1]],
  limbs: [],
  wingChance: 0,
  wingPairs: [[1, 1]],
  tailChance: 0,
  extras,
  theme: {
    hueBands,
    sizes,
    schemes: [
      ['analogous', 4],
      ['split', 2],
      ['complementary', 1],
    ],
    saturation: [0.45, 0.75],
    lightness: [0.36, 0.58],
    ...theme,
  },
  ...more,
})

const limbs = (
  type: BodyPlan['limbs'][number]['type'][number][0],
  count: number
): BodyPlan['limbs'] => [{ type: [[type, 1]], count: [[count, 1]], layout: 'sides', chance: 1 }]

const CALM: Partial<ArchetypeTheme> = {
  temperaments: [
    ['curious', 3],
    ['playful', 2],
    ['shy', 1],
  ],
}
const HUNTER: Partial<ArchetypeTheme> = {
  temperaments: [
    ['territorial', 2],
    ['aggressive', 1],
    ['curious', 2],
  ],
}

const ALL: Record<SeaPlanId, BodyPlan> = {
  ray: sea(
    'ray',
    [
      ['sleek', 3],
      ['compact', 2],
      ['chubby', 1],
    ],
    OPEN,
    [
      ['medium', 2],
      ['large', 2],
      ['huge', 1],
    ],
    [['spines', 1]],
    { limbs: limbs('fin', 2) },
    { ...CALM, lightness: [0.2, 0.42] }
  ),
  jelly: sea(
    'jelly',
    [
      ['compact', 2],
      ['lanky', 2],
      ['chubby', 1],
    ],
    [
      [0.5, 0.6],
      [0.75, 0.98],
      [0.06, 0.12],
    ],
    [
      ['small', 2],
      ['medium', 2],
      ['large', 1],
    ],
    [],
    { headChance: 0, limbs: limbs('tendril', 8) },
    { ...CALM, lightness: [0.55, 0.72] }
  ),
  octopus: sea(
    'octopus',
    [
      ['chubby', 2],
      ['muscular', 1],
      ['lanky', 1],
    ],
    REEF,
    [
      ['small', 2],
      ['medium', 2],
      ['large', 1],
    ],
    [['ears', 1]],
    { limbs: limbs('tendril', 8) },
    CALM
  ),
  squid: sea(
    'squid',
    [
      ['sleek', 2],
      ['muscular', 1],
    ],
    [...REEF, ...DEEP],
    [
      ['medium', 2],
      ['large', 1],
      ['huge', 1],
    ],
    [],
    { limbs: limbs('tendril', 10) },
    CALM
  ),
  nautilus: sea(
    'nautilus',
    [
      ['compact', 2],
      ['bulky', 1],
    ],
    [
      [0.0, 0.1],
      [0.52, 0.6],
    ],
    [
      ['small', 2],
      ['medium', 2],
    ],
    [],
    { limbs: limbs('tendril', 10) },
    {
      ...CALM,
      patterns: [
        ['stripes', 2],
        ['tiger', 2],
        ['spots', 1],
      ],
      lightness: [0.45, 0.62],
    }
  ),
  crab: sea(
    'crab',
    [
      ['compact', 2],
      ['bulky', 2],
      ['lanky', 1],
    ],
    SHELL,
    [
      ['small', 2],
      ['medium', 2],
      ['large', 1],
    ],
    [
      ['spines', 2],
      ['antennae', 1],
    ],
    { locomotion: 'walk', limbs: limbs('leg', 8) },
    HUNTER
  ),
  turtle: sea(
    'turtle',
    [
      ['bulky', 2],
      ['chubby', 1],
    ],
    SHELL,
    [
      ['medium', 2],
      ['large', 2],
    ],
    [['scales', 1]],
    { limbs: limbs('fin', 4) },
    CALM
  ),
  plesiosaur: sea(
    'plesiosaur',
    [
      ['lanky', 2],
      ['sleek', 2],
      ['muscular', 1],
    ],
    [
      [0.45, 0.62],
      [0.22, 0.4],
    ],
    [
      ['large', 2],
      ['huge', 1],
    ],
    [
      ['spines', 2],
      ['horns', 1],
      ['scales', 1],
    ],
    { limbs: limbs('fin', 4) },
    CALM
  ),
  seahorse: sea(
    'seahorse',
    [
      ['lanky', 2],
      ['compact', 1],
    ],
    [
      [0.02, 0.16],
      [0.8, 0.97],
      [0.2, 0.4],
    ],
    [
      ['tiny', 1],
      ['small', 3],
      ['medium', 1],
    ],
    [
      ['spines', 2],
      ['ears', 1],
    ],
    { limbs: limbs('fin', 2) },
    {
      ...CALM,
      temperaments: [
        ['shy', 2],
        ['curious', 1],
      ],
    }
  ),
  eel: sea(
    'eel',
    [
      ['sleek', 2],
      ['muscular', 2],
      ['lanky', 1],
    ],
    [...REEF, ...DEEP],
    [
      ['medium', 2],
      ['large', 2],
      ['huge', 1],
    ],
    [['ears', 1]],
    {},
    HUNTER
  ),
  angler: sea(
    'angler',
    [
      ['chubby', 3],
      ['sleek', 2],
    ],
    DEEP,
    [
      ['small', 1],
      ['medium', 2],
      ['large', 1],
    ],
    [['spines', 2]],
    { limbs: limbs('fin', 2) },
    { ...HUNTER, saturation: [0.3, 0.6], lightness: [0.16, 0.3] }
  ),
  radiodont: sea(
    'radiodont',
    [
      ['sleek', 1],
      ['muscular', 1],
      ['compact', 1],
    ],
    [...REEF, [0.2, 0.42]],
    [
      ['medium', 2],
      ['large', 2],
    ],
    [],
    { limbs: limbs('fin', 14) },
    HUNTER
  ),
}

/** Does it spend its whole life swimming in the sea? (The crab is happy on any wet floor.) */
export const isSeaSwimmer = (genome: { bodyPlan: string; locomotion: string }): boolean =>
  genome.locomotion === 'swim' && Object.hasOwn(ALL, genome.bodyPlan)

export const SEA_PLANS = ALL
export const SEA_PLAN_IDS = Object.keys(ALL) as SeaPlanId[]
