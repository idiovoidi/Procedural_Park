import { seabedHeight } from './sea/seabed'
import type { SkyLook, WorldTheme } from './themes'
import { DAY, GROUND, HUB, NIGHT } from './themes'
import type { BiomeGrowth } from './wilds'

/** How each world beyond the park looks. They come with the scenery, after the first screen. */

/** Old, tall woodland: green light, deep shade, ferns underfoot. */
const GREENWOOD: WorldTheme = {
  ...HUB,
  id: 'greenwood',
  day: {
    ...DAY,
    zenith: 0x4d86a8,
    horizon: 0xb9cfa9,
    sun: 0xffe9b8,
    sunIntensity: 2.9,
    skyLight: 0xb6d3a8,
    groundLight: 0x46542a,
    clouds: 0.35,
    fog: [18, 190],
  },
  night: { ...NIGHT, horizon: 0x2c4a48, fog: [16, 170] },
  ground: {
    ...GROUND,
    forest: { tint: 0x4c6a2c, grass: 0.5, rock: 0.05 },
    meadow: { tint: 0x6f8c38, grass: 0.85, rock: 0 },
  },
  plants: { trees: 1.9, ferns: 3, flowers: 0.7, reeds: 1, crystals: 0 },
  biome: (natural, height, noise) =>
    natural === 'wetland' ? natural : noise > 0.42 || height > 7 ? 'meadow' : 'forest',
}

/** Flat, wet and silver-lit: shallow pools, reeds and low mist. */
const SALTMARSH: WorldTheme = {
  ...HUB,
  id: 'saltmarsh',
  day: {
    ...DAY,
    zenith: 0x7ea3b5,
    horizon: 0xe3dccb,
    sun: 0xffe3b0,
    sunIntensity: 2.7,
    sunFrom: [0.72, 0.4, 0.36],
    skyLight: 0xd8dfe0,
    groundLight: 0x6b6a4c,
    clouds: 0.75,
    fog: [22, 230],
  },
  night: { ...NIGHT, horizon: 0x3b5268, fog: [18, 200] },
  ground: {
    ...GROUND,
    wetland: { tint: 0x7d8246, grass: 0.95, rock: 0 },
    meadow: { tint: 0x9a9150, grass: 1, rock: 0 },
    forest: { tint: 0x74793f, grass: 0.8, rock: 0 },
  },
  land: { relief: 0.42, lift: -0.42 },
  water: 0x4b6c6e,
  plants: { trees: 0.3, ferns: 0.4, flowers: 1.1, reeds: 3.2, crystals: 0 },
  biome: (_natural, height, noise) => (height < 0.2 || noise < 0.45 ? 'wetland' : 'meadow'),
}

/** A cavern so big it has its own weather: dark rock overhead, crystals for light. */
const CAVE_AIR: SkyLook = {
  ...NIGHT,
  zenith: 0x120f24,
  horizon: 0x3a3163,
  sun: 0xc6b4ff,
  sunIntensity: 2.1,
  sunFrom: [0.3, 0.85, 0.25],
  skyLight: 0xa594e6,
  groundLight: 0x3c7482,
  fillIntensity: 1.35,
  environment: 0.8,
  clouds: 0,
  stars: 0,
  fog: [18, 185],
}

const GLIMMER_CAVES: WorldTheme = {
  ...HUB,
  id: 'glimmer-caves',
  day: CAVE_AIR,
  night: { ...CAVE_AIR, sunIntensity: 1.3, fillIntensity: 1.15, horizon: 0x2a2450 },
  ground: {
    ...GROUND,
    crystal_cave: { tint: 0x46415c, grass: 0.1, rock: 0.9 },
    rocky: { tint: 0x4c4b5a, grass: 0.12, rock: 0.9 },
    wetland: { tint: 0x46656b, grass: 0.35, rock: 0.4 },
    forest: { tint: 0x4d6a70, grass: 0.4, rock: 0.5 },
  },
  land: { relief: 1.05, lift: 0.1 },
  water: 0x1f6d80,
  plants: { trees: 0, ferns: 0.5, flowers: 0, reeds: 0.4, crystals: 9 },
  biome: (_natural, height, noise) =>
    height < -0.5 ? 'wetland' : noise > 0.55 ? 'rocky' : 'crystal_cave',
  backdrop: 'cavern',
}

/** Deep winter: snow over everything, still ice, and northern lights after dark. */
const SNOWY: BiomeGrowth = {
  trees: 0.5,
  treeMix: [
    ['snow-pine', 0.93],
    ['dead', 0.07],
  ],
  rocks: 0.14,
  rockMix: [
    ['boulder', 0.5],
    ['slab', 0.2],
    ['cluster', 0.3],
  ],
  bushes: 0.05,
  bush: 'snow-bush',
  ferns: 0,
  flowers: 0,
  flowerMix: [['daisy', 1]],
}
const ICY: BiomeGrowth = {
  ...SNOWY,
  trees: 0.05,
  rocks: 0.3,
  rockMix: [
    ['ice', 0.62],
    ['spire', 0.18],
    ['boulder', 0.2],
  ],
}

const FROSTVEIL: WorldTheme = {
  ...HUB,
  id: 'frostveil',
  day: {
    ...DAY,
    zenith: 0x5e93c4,
    horizon: 0xdde8ef,
    sun: 0xffe2c0,
    sunIntensity: 2.5,
    sunFrom: [0.66, 0.36, 0.5],
    skyLight: 0xbcd4ec,
    groundLight: 0x9fb4c8,
    fillIntensity: 0.5,
    environment: 0.5,
    clouds: 0.45,
    fog: [24, 260],
  },
  night: {
    ...NIGHT,
    zenith: 0x0a1836,
    horizon: 0x27527a,
    sun: 0x9fd8e6,
    sunIntensity: 0.95,
    skyLight: 0x6fc6c0,
    groundLight: 0x3a5478,
    environment: 0.7,
    clouds: 0.12,
    aurora: 0.95,
    fog: [30, 300],
  },
  ground: {
    ...GROUND,
    forest: { tint: 0xdfe7ee, grass: 0, rock: 0.02 },
    meadow: { tint: 0xe8eef3, grass: 0, rock: 0 },
    rocky: { tint: 0xd3dee8, grass: 0, rock: 0.42 },
    wetland: { tint: 0xd5e4ee, grass: 0, rock: 0 },
  },
  land: { relief: 1.12, lift: -0.15, floor: -0.72 },
  earth: {
    ...HUB.earth,
    soil: [0xa9b8c6, 0xdce5ed],
    stone: [0x58626e, 0x8c98a5],
    beach: 0xd9e5ee,
    cap: 0xeaf1f7,
    capAmount: 2,
    mineral: 1,
    glitter: 1,
    ripples: 0.7,
  },
  peaks: {
    woods: 0x5a7480,
    meadow: 0xcfdce6,
    rock: 0x8794a3,
    snow: 0xf4f8fc,
    snowLine: 26,
    fire: 0,
  },
  water: 0x9fc9dc,
  liquid: 'ice',
  weather: 'snow',
  plants: { trees: 1.25, ferns: 0, flowers: 0, reeds: 0, crystals: 0 },
  growth: { forest: SNOWY, meadow: { ...SNOWY, trees: 0.1 }, rocky: ICY, wetland: ICY },
  islands: { count: 0, trees: false },
  giants: [['IceSpire', 'ice', 'rocky', 6, 2.7]],
  biome: (natural, height, noise) =>
    height < -0.4
      ? 'wetland'
      : noise > 0.66 || height > 5
        ? 'rocky'
        : natural === 'meadow'
          ? natural
          : 'forest',
}

/** Islands over a sea of cloud, all blossom and birds. */
const BLOSSOMING: BiomeGrowth = {
  trees: 0.42,
  treeMix: [
    ['blossom', 0.84],
    ['birch', 0.16],
  ],
  rocks: 0.05,
  rockMix: [
    ['boulder', 0.5],
    ['cluster', 0.5],
  ],
  bushes: 0.22,
  ferns: 0.05,
  flowers: 0.85,
  flowerMix: [
    ['lavender', 0.4],
    ['daisy', 0.4],
    ['buttercup', 0.2],
  ],
}

const CLOUDREACH: WorldTheme = {
  ...HUB,
  id: 'cloudreach',
  day: {
    ...DAY,
    zenith: 0x4a90d6,
    horizon: 0xf6dfe4,
    sun: 0xffedcf,
    sunIntensity: 3.2,
    sunFrom: [0.6, 0.5, 0.45],
    skyLight: 0xd3def4,
    groundLight: 0xc9b6c0,
    fillIntensity: 0.6,
    environment: 0.6,
    clouds: 0.36,
    fog: [45, 300],
  },
  night: {
    ...NIGHT,
    zenith: 0x141a48,
    horizon: 0x5a5a94,
    sun: 0xc6cdf8,
    sunIntensity: 1.4,
    skyLight: 0x8f98dc,
    groundLight: 0x5c5a86,
    clouds: 0.2,
    fog: [40, 300],
  },
  ground: {
    ...GROUND,
    meadow: { tint: 0x93b368, grass: 0.72, rock: 0 },
    forest: { tint: 0x86a95e, grass: 0.62, rock: 0 },
    rocky: { tint: 0x9aa884, grass: 0.3, rock: 0.6 },
    wetland: { tint: 0xc3c4b0, grass: 0.2, rock: 0.2 },
    floating_islands: { tint: 0xa3bd78, grass: 0.8, rock: 0 },
  },
  land: { relief: 1.7, lift: -1.1, steps: 3.4, raise: 1.5, floor: -1.35 },
  earth: {
    ...HUB.earth,
    soil: [0x8a7468, 0xb7a08f],
    stone: [0x8f8790, 0xc9bfc0],
    beach: 0xddd3cd,
    cap: 0x86a85a,
    capAmount: 1.25,
  },
  peaks: {
    woods: 0xb9a9bd,
    meadow: 0xc4b3c0,
    rock: 0xb3a5b4,
    snow: 0xfff4f4,
    snowLine: 60,
    sink: 58,
    fire: 0,
  },
  water: 0xfff6f6,
  liquid: 'cloud',
  weather: 'petals',
  plants: { trees: 1, ferns: 0.4, flowers: 1.3, reeds: 0, crystals: 0 },
  growth: {
    meadow: { ...BLOSSOMING, trees: 0.2 },
    forest: BLOSSOMING,
    floating_islands: { ...BLOSSOMING, trees: 0.3 },
    rocky: { ...BLOSSOMING, trees: 0.16, rocks: 0.3, flowers: 0.2 },
    wetland: { ...BLOSSOMING, trees: 0, bushes: 0, flowers: 0, rocks: 0.12 },
  },
  islands: { count: 16, trees: true, turf: 0x8fae5c },
  biome: (_natural, height, noise) =>
    height < 0.2 ? 'wetland' : height > 4 ? 'floating_islands' : noise > 0.5 ? 'forest' : 'meadow',
}

/** A black desert round a living volcano. */
const BURNT: BiomeGrowth = {
  trees: 0.1,
  treeMix: [['charred', 1]],
  rocks: 0.32,
  rockMix: [
    ['basalt', 0.36],
    ['vent', 0.05],
    ['dark-boulder', 0.25],
    ['dark-spire', 0.15],
    ['dark-cluster', 0.2],
  ],
  bushes: 0.3,
  bush: 'emberleaf',
  ferns: 0,
  flowers: 0,
  flowerMix: [['daisy', 1]],
}

const CINDERLANDS: WorldTheme = {
  ...HUB,
  id: 'cinderlands',
  day: {
    ...DAY,
    zenith: 0x4a3a44,
    horizon: 0xb0683f,
    sun: 0xffcfa6,
    sunIntensity: 3.8,
    sunFrom: [0.62, 0.46, -0.4],
    skyLight: 0xb8a4a8,
    groundLight: 0x6a3a2a,
    fillIntensity: 0.95,
    environment: 0.65,
    cloudColor: 0x6d5a58,
    clouds: 0.62,
    fog: [40, 380],
  },
  night: {
    ...NIGHT,
    zenith: 0x150f1a,
    horizon: 0x5b2a24,
    sun: 0xc48a9a,
    sunIntensity: 0.75,
    skyLight: 0x7a5a78,
    groundLight: 0x7a3018,
    environment: 0.6,
    cloudColor: 0x3a2224,
    clouds: 0.6,
    stars: 0.5,
    fog: [26, 260],
  },
  ground: {
    ...GROUND,
    meadow: { tint: 0x47454a, grass: 0, rock: 0.05 },
    forest: { tint: 0x3e3c42, grass: 0, rock: 0.12 },
    rocky: { tint: 0x37353a, grass: 0, rock: 0.7 },
    wetland: { tint: 0x2f2a2d, grass: 0, rock: 0.55 },
  },
  land: { relief: 1.2, lift: -0.1, steps: 1.9, floor: -0.7 },
  earth: {
    soil: [0x28262a, 0x565054],
    stone: [0x332e33, 0x6b6066],
    beach: 0x2c2628,
    cap: 0x5c5050,
    capAmount: 1,
    mineral: 1,
    glitter: 0.25,
    ripples: 1,
    lava: 1,
  },
  peaks: {
    woods: 0x3d3032,
    meadow: 0x4c3a38,
    rock: 0x5e484a,
    snow: 0x7a5f5a,
    snowLine: 150,
    fire: 0.8,
  },
  rockTint: 0x86807c,
  water: 0xff5a14,
  liquid: 'lava',
  weather: 'embers',
  plants: { trees: 1, ferns: 0, flowers: 1, reeds: 0, crystals: 0 },
  growth: {
    meadow: BURNT,
    forest: { ...BURNT, trees: 0.2, bushes: 0.42 },
    rocky: { ...BURNT, trees: 0.03, rocks: 0.6 },
    wetland: { ...BURNT, trees: 0, bushes: 0.05 },
  },
  islands: { count: 0, trees: false },
  giants: [['BasaltTower', 'basalt', 'rocky', 5, 3.4]],
  volcano: true,
  biome: (_natural, height, noise) =>
    height < -0.2
      ? 'wetland'
      : noise > 0.62 || height > 4
        ? 'rocky'
        : noise > 0.42
          ? 'forest'
          : 'meadow',
}

/** A sandbar in a warm sea, and everything under it: reef, kelp, open blue and a deep trench. */
const CORALDEEP: WorldTheme = {
  ...HUB,
  id: 'coraldeep',
  day: {
    ...DAY,
    zenith: 0x2f7fcb,
    horizon: 0xbfe3ee,
    sun: 0xfff1d0,
    sunIntensity: 3.4,
    sunFrom: [0.42, 0.8, 0.36],
    skyLight: 0xc4e4f2,
    groundLight: 0x8a8f70,
    fillIntensity: 0.75,
    clouds: 0.4,
    fog: [60, 420],
  },
  night: {
    ...NIGHT,
    zenith: 0x0c1c40,
    horizon: 0x27486e,
    sun: 0xb4d2ff,
    sunIntensity: 1.7,
    sunFrom: [-0.3, 0.86, 0.3],
    fillIntensity: 0.85,
    clouds: 0.3,
  },
  ground: {
    meadow: { tint: 0x6f8a3c, grass: 0.95, rock: 0 },
    wetland: { tint: 0xd9cc9c, grass: 0, rock: 0 },
    rocky: { tint: 0xc98f7a, grass: 0, rock: 0.55 },
    forest: { tint: 0x5c7434, grass: 0.3, rock: 0.35 },
    floating_islands: { tint: 0x3f7fa8, grass: 0, rock: 0.12 },
    crystal_cave: { tint: 0x1d2c55, grass: 0, rock: 0.95 },
  },
  land: { relief: 1, lift: 0, shape: seabedHeight },
  earth: {
    soil: [0xa99470, 0xd9c79c],
    stone: [0x5c5a52, 0x9a9282],
    beach: 0xe6d6ab,
    cap: 0x9a6f6a,
    capAmount: 0.9,
    mineral: 0.8,
    glitter: 0.1,
    ripples: 1,
    lava: 0,
  },
  peaks: {
    woods: 0x4b7a49,
    meadow: 0x7f9a5a,
    rock: 0xa79c8e,
    snow: 0xb9b0a0,
    snowLine: 400,
    sink: 104,
    fire: 0,
  },
  water: 0x1f8f9f,
  liquid: 'sea',
  sea: { water: 0x2f9fc0, waterNight: 0x123a5e },
  weather: 'motes',
  plants: { trees: 0, ferns: 0, flowers: 0, reeds: 0, crystals: 0 },
  islands: { count: 0, trees: false },
  // By depth: each part of the sea has its own (see `seabed.ts`)
  biome: (_natural, height, noise) =>
    height > -2.6
      ? 'wetland'
      : height > -10
        ? noise > 0.4
          ? 'rocky'
          : 'wetland'
        : height > -13.6
          ? 'meadow'
          : height > -20
            ? 'forest'
            : height > -37
              ? 'floating_islands'
              : 'crystal_cave',
}

export const EXPEDITION_THEMES: Record<string, WorldTheme> = {
  greenwood: GREENWOOD,
  frostveil: FROSTVEIL,
  saltmarsh: SALTMARSH,
  cloudreach: CLOUDREACH,
  'glimmer-caves': GLIMMER_CAVES,
  cinderlands: CINDERLANDS,
  coraldeep: CORALDEEP,
}
