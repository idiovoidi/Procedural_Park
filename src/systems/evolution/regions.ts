/**
 * The five regions of the Kinlands: what each asks of a body, what there is to eat, and where
 * camps can stand. Everything a creature evolves toward comes from this file, and each demand
 * carries the words that explain it to the player.
 */

import type { Trait } from './traits'

export type RegionId = 'crossing' | 'frost' | 'plain' | 'fen' | 'wood'

/** The value (0 to 1) a trait does best at, how much it matters, and why. */
export type Want = { trait: Trait; best: number; weight: number; why: string }

/** One way to make a living. Creatures that live the same way share the same food. */
export type Living = { id: string; name: string; food: number; wants: readonly Want[] }

export type Region = {
  id: RegionId
  name: string
  /** One line for the map. */
  blurb: string
  /** For the map and the camps' banners. */
  color: number
  /** What the weather and the ground ask of every body here. */
  climate: readonly Want[]
  livings: readonly Living[]
  /** Extra danger of being caught where there is nowhere to hide. */
  exposure: number
}

export type Site = {
  id: number
  name: string
  region: RegionId
  x: number
  z: number
  /** How much of its region's hardship is felt here: the edges are milder than the heart. */
  depth: number
}

const want = (trait: Trait, best: number, weight: number, why: string): Want => ({
  trait,
  best,
  weight,
  why,
})

export const REGIONS: Readonly<Record<RegionId, Region>> = {
  crossing: {
    id: 'crossing',
    name: 'The Crossing',
    blurb: 'Mild meadows in the middle, where every road meets.',
    color: 0x9dbb4e,
    climate: [
      want('hue', 0.21, 5, 'green-gold coats vanish in the meadow'),
      want('lightness', 0.45, 0.6, 'soft colours suit the meadow'),
      want('saturation', 0.6, 0.3, 'rich colours suit the meadow'),
      want('fur', 0.45, 0.5, 'a light coat is enough'),
      want('flight', 0.2, 0.4, 'there is no need to fly'),
    ],
    livings: [
      {
        id: 'graze',
        name: 'grazing',
        food: 20,
        wants: [
          want('size', 0.52, 5, 'middling bodies graze best'),
          want('limb', 0.55, 3, 'steady legs for walking all day'),
          want('head', 0.5, 2, 'an even head for cropping grass'),
        ],
      },
      {
        id: 'dig',
        name: 'digging for roots',
        food: 11,
        wants: [
          want('size', 0.24, 6, 'small bodies fit the burrows'),
          want('head', 0.78, 4, 'big heads break the soil'),
          want('limb', 0.25, 3, 'short legs dig'),
        ],
      },
    ],
    exposure: 1,
  },
  frost: {
    id: 'frost',
    name: 'Frostback Heights',
    blurb: 'Cold, bare and high. Snow lies all year.',
    color: 0xcfe3f2,
    climate: [
      want('fur', 0.95, 2.2, 'thick coats keep out the cold'),
      want('girth', 0.88, 1.2, 'round bodies hold their heat'),
      want('build', 0.85, 1.4, 'heavy builds hold their heat'),
      want('ears', 0.15, 0.7, 'small ears do not freeze'),
      want('limb', 0.25, 0.8, 'short legs lose less heat'),
      want('lightness', 0.92, 1.4, 'pale coats vanish on snow'),
      want('saturation', 0.12, 1, 'pale coats vanish on snow'),
      want('hue', 0.58, 0.5, 'blue-grey coats vanish on snow'),
    ],
    livings: [
      {
        id: 'moss',
        name: 'digging for moss',
        food: 21,
        wants: [
          want('size', 0.76, 5, 'big bodies push through snow'),
          want('head', 0.78, 3, 'big heads clear the snow'),
        ],
      },
      {
        id: 'cliffs',
        name: 'climbing for lichen',
        food: 12,
        wants: [
          want('size', 0.3, 5, 'small bodies climb the cliffs'),
          want('tail', 0.9, 3, 'long tails balance on ledges'),
          want('horns', 0.8, 2, 'horns settle who gets the ledge'),
        ],
      },
    ],
    exposure: 1.1,
  },
  plain: {
    id: 'plain',
    name: 'Sunbrow Plain',
    blurb: 'Hot, open grass with nowhere to hide.',
    color: 0xe0b45a,
    climate: [
      want('fur', 0.08, 1.6, 'bare skin stays cool'),
      want('build', 0.12, 1.4, 'slight builds stay cool'),
      want('girth', 0.2, 1, 'slim bodies stay cool'),
      want('ears', 0.9, 0.9, 'ears shed the heat'),
      want('eye', 0.85, 0.8, 'big eyes see danger far off'),
      want('hue', 0.095, 7, 'sandy coats vanish in dry grass'),
      want('lightness', 0.6, 1, 'sandy coats vanish in dry grass'),
      want('saturation', 0.7, 0.6, 'sandy coats vanish in dry grass'),
    ],
    livings: [
      {
        id: 'roam',
        name: 'following the rains',
        food: 21,
        wants: [
          want('limb', 0.92, 5, 'long legs cross the plain'),
          want('size', 0.55, 4, 'middling bodies travel far'),
          want('tail', 0.6, 0.6, 'a tail keeps off the flies'),
        ],
      },
      {
        id: 'treetops',
        name: 'reaching for treetops',
        food: 13,
        wants: [
          want('size', 0.93, 6, 'tall bodies reach the leaves'),
          want('limb', 0.95, 3, 'long legs reach the leaves'),
          want('horns', 0.8, 1, 'horns win the best trees'),
        ],
      },
      {
        id: 'seeds',
        name: 'gathering seeds',
        food: 8,
        wants: [
          want('size', 0.12, 6, 'tiny bodies live on seeds'),
          want('ears', 0.9, 1, 'big ears listen for hunters'),
        ],
      },
    ],
    exposure: 1.4,
  },
  fen: {
    id: 'fen',
    name: 'Reedwater Fen',
    blurb: 'Pools, reeds and deep mud.',
    color: 0x3f8f7f,
    climate: [
      want('fur', 0.05, 1.5, 'wet fur never dries'),
      want('armour', 0.68, 1.4, 'scales shrug off water and leeches'),
      want('hue', 0.44, 6, 'dark green skins vanish in the reeds'),
      want('lightness', 0.25, 1.4, 'dark skins vanish in the reeds'),
      want('saturation', 0.6, 0.4, 'dark green skins vanish in the reeds'),
      want('tail', 0.85, 1, 'long tails steer in water'),
      want('ears', 0.15, 0.6, 'small ears keep dry'),
    ],
    livings: [
      {
        id: 'wallow',
        name: 'wallowing for waterweed',
        food: 25,
        wants: [
          want('limb', 0.04, 4, 'short legs slide through mud'),
          want('length', 0.95, 4, 'long bodies slip between the reeds'),
          want('size', 0.7, 3, 'big bodies part the weed'),
        ],
      },
      {
        id: 'wade',
        name: 'wading for snails',
        food: 17,
        wants: [
          want('limb', 0.95, 5, 'long legs wade the pools'),
          want('build', 0.1, 2, 'light builds do not sink'),
          want('size', 0.42, 4, 'light bodies do not sink'),
        ],
      },
    ],
    exposure: 0.8,
  },
  wood: {
    id: 'wood',
    name: 'Deepshade Wood',
    blurb: 'Old trees, thick shade and close walls of fern.',
    color: 0x3d6b3a,
    climate: [
      want('marking', 0.9, 1.6, 'marked coats break up in dappled light'),
      want('hue', 0.31, 5, 'leaf-green coats vanish in the shade'),
      want('lightness', 0.2, 1.4, 'dark coats vanish in the shade'),
      want('saturation', 0.55, 0.4, 'leaf-green coats vanish in the shade'),
      want('eye', 0.95, 1.6, 'big eyes see in the dark'),
      want('fur', 0.5, 0.3, 'a light coat is enough'),
    ],
    livings: [
      {
        id: 'undergrowth',
        name: 'browsing the undergrowth',
        food: 18,
        wants: [
          want('size', 0.26, 6, 'small bodies slip through the ferns'),
          want('length', 0.25, 2, 'short bodies turn quickly'),
          want('horns', 0.15, 1, 'horns catch in the branches'),
        ],
      },
      {
        id: 'canopy',
        name: 'living in the branches',
        food: 11,
        wants: [
          want('size', 0.1, 6, 'tiny bodies run along branches'),
          want('flight', 0.92, 4, 'wings carry them from tree to tree'),
          want('tail', 0.9, 2, 'long tails hold on'),
        ],
      },
      {
        id: 'bark',
        name: 'stripping bark',
        food: 11,
        wants: [
          want('size', 0.76, 6, 'big bodies push trees over'),
          want('horns', 0.9, 3, 'horns peel the bark'),
          want('head', 0.75, 2, 'big heads chew wood'),
        ],
      },
    ],
    exposure: 0.7,
  },
}

export const REGION_IDS = Object.keys(REGIONS) as RegionId[]

/** The way of life open wherever there is anyone to catch. */
export const HUNTING: Living = {
  id: 'hunt',
  name: 'hunting',
  food: 0,
  wants: [
    { trait: 'bite', best: 0.95, weight: 9, why: 'strong jaws bring down prey' },
    { trait: 'head', best: 0.85, weight: 2, why: 'big heads carry strong jaws' },
    { trait: 'limb', best: 0.75, weight: 2, why: 'long legs win the chase' },
    { trait: 'size', best: 0.66, weight: 1.5, why: 'big bodies bring down prey' },
    { trait: 'eye', best: 0.75, weight: 1, why: 'keen eyes find prey' },
  ],
}

/** Places a camp can stand, in metres from the middle of the map (north is -z). */
export const SITES: readonly Site[] = (
  [
    ['Waymeet', 'crossing', 6, -14],
    ['Fiddler Rise', 'crossing', -28, 8],
    ['Goldgrass', 'crossing', 30, 12],
    ['Old Well', 'crossing', -4, 34],
    ['Lark Hollow', 'crossing', 24, -32],
    ['Snowgate', 'frost', -8, -62],
    ['Windshelf', 'frost', 34, -72],
    ['Blue Ledge', 'frost', -44, -82],
    ['High Cairn', 'frost', 10, -98],
    ['Icetooth', 'frost', 58, -102],
    ['Last Pine', 'frost', -28, -110],
    ['Dry Ford', 'plain', 64, -10],
    ['Lone Tree', 'plain', 88, 18],
    ['Red Mound', 'plain', 102, -22],
    ['Dustbowl', 'plain', 70, 42],
    ['Far Kopje', 'plain', 112, 44],
    ['Sunrest', 'plain', 98, -58],
    ['Reedgate', 'fen', 12, 64],
    ['Stilt Isle', 'fen', 42, 82],
    ['Black Pool', 'fen', -18, 88],
    ['Heron Bank', 'fen', 20, 106],
    ['Sunken Log', 'fen', -52, 102],
    ['Mirrormere', 'fen', 68, 104],
    ['Fernmouth', 'wood', -62, 20],
    ['Owl Stump', 'wood', -84, -10],
    ['Mossroot', 'wood', -78, 50],
    ['Green Door', 'wood', -60, -38],
    ['Elder Hall', 'wood', -108, 22],
    ['Nutfall', 'wood', -104, -44],
    ['Low Boughs', 'wood', -100, 70],
  ] as const
).map(([name, region, x, z], id) => ({
  id,
  name,
  region,
  x,
  z,
  depth: region === 'crossing' ? 1 : Math.min(1, Math.max(0.35, (Math.hypot(x, z) - 40) / 60)),
}))

/** How far explorers walk to look for a new home. */
const REACH = 56

/** The sites near enough to settle from each site, closest first. */
export const NEIGHBOURS: ReadonlyArray<readonly number[]> = SITES.map((from) =>
  SITES.filter((to) => to !== from && Math.hypot(to.x - from.x, to.z - from.z) < REACH)
    .sort((a, b) => Math.hypot(a.x - from.x, a.z - from.z) - Math.hypot(b.x - from.x, b.z - from.z))
    .map((to) => to.id)
)

export type AgeId = 'mild' | 'winter' | 'rains' | 'drought' | 'plenty'

/** A long spell of weather. It leans some regions toward another, and changes how much grows. */
export type Age = {
  id: AgeId
  name: string
  blurb: string
  /** `region: [leans toward, how far]` */
  lean: Partial<Record<RegionId, readonly [RegionId, number]>>
  food: Partial<Record<RegionId, number>>
}

export const AGES: Readonly<Record<AgeId, Age>> = {
  mild: {
    id: 'mild',
    name: 'Mild Years',
    blurb: 'Every region keeps to its own ways.',
    lean: {},
    food: {},
  },
  winter: {
    id: 'winter',
    name: 'Long Winter',
    blurb: 'Snow creeps down from the heights into the middle.',
    lean: { crossing: ['frost', 0.75], wood: ['frost', 0.35] },
    food: { crossing: 0.75, frost: 0.9, wood: 0.8, plain: 0.9 },
  },
  rains: {
    id: 'rains',
    name: 'Great Rains',
    blurb: 'The fen floods outward and the plain turns green.',
    lean: { crossing: ['fen', 0.7], plain: ['crossing', 0.5] },
    food: { fen: 1.3, plain: 1.2 },
  },
  drought: {
    id: 'drought',
    name: 'Dry Years',
    blurb: 'The plain spreads and the pools shrink.',
    lean: { crossing: ['plain', 0.75], fen: ['plain', 0.35] },
    food: { fen: 0.6, crossing: 0.8, wood: 0.85 },
  },
  plenty: {
    id: 'plenty',
    name: 'Years of Plenty',
    blurb: 'Everything grows, and camps grow with it.',
    lean: {},
    food: { crossing: 1.35, frost: 1.25, plain: 1.25, fen: 1.25, wood: 1.25 },
  },
}

export const AGE_IDS = Object.keys(AGES) as AgeId[]
