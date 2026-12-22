import type { BiomeType } from '@systems/terrain/types'
import * as THREE from 'three'

/** The light and air of one place at one time of day. Colours are sRGB hex. */
export interface SkyLook {
  zenith: number
  /** Also the colour distance fades to. */
  horizon: number
  sun: number
  sunIntensity: number
  /** Direction the sun or moon shines from. */
  sunFrom: [number, number, number]
  skyLight: number
  groundLight: number
  fillIntensity: number
  /** Strength of the light and reflections taken from the sky picture itself. */
  environment: number
  cloudColor: number
  clouds: number
  stars: number
  fog: [near: number, far: number]
}

export interface GroundLook {
  /** Colour of living ground cover, sRGB. */
  tint: number
  /** 0 bare to 1 tall. */
  grass: number
  /** 0 soil to 1 stone. */
  rock: number
}

/** How the land itself is shaped, on top of the shared rolling height function. */
export interface LandLook {
  /** Multiplies every rise and hollow. */
  relief: number
  /** Raises or sinks everything, in metres (water stands at a fixed level). */
  lift: number
}

export interface WorldTheme {
  id: string
  day: SkyLook
  night: SkyLook
  ground: Record<BiomeType, GroundLook>
  land: LandLook
  water: number
  /** Multiplies how many of each kind of plant grow. */
  plants: { trees: number; ferns: number; flowers: number; reeds: number; crystals: number }
  /** Replaces a cell's biome, so a map can lean toward its own. */
  biome?: (natural: BiomeType, height: number, noise: number) => BiomeType
  /** Mountains stand round the horizon, or rock closes overhead. */
  backdrop: 'mountains' | 'cavern'
}

const DAY: SkyLook = {
  zenith: 0x3f7fbe,
  horizon: 0xbcd6e2,
  sun: 0xfff0d2,
  sunIntensity: 3.1,
  sunFrom: [0.55, 0.62, 0.42],
  skyLight: 0xbfd9ee,
  groundLight: 0x5d6b3a,
  fillIntensity: 0.55,
  environment: 0.55,
  cloudColor: 0xffffff,
  clouds: 0.52,
  stars: 0,
  fog: [50, 430],
}

const NIGHT: SkyLook = {
  zenith: 0x0d1a38,
  horizon: 0x2f4a6b,
  sun: 0xa9c4f2,
  sunIntensity: 1.25,
  sunFrom: [-0.5, 0.66, 0.38],
  skyLight: 0x6f93c4,
  groundLight: 0x26333a,
  fillIntensity: 0.65,
  environment: 0.75,
  cloudColor: 0x53688c,
  clouds: 0.4,
  stars: 1,
  fog: [40, 380],
}

const GROUND: WorldTheme['ground'] = {
  meadow: { tint: 0x82963f, grass: 0.8, rock: 0 },
  forest: { tint: 0x5b7434, grass: 0.55, rock: 0.05 },
  rocky: { tint: 0x77785a, grass: 0.25, rock: 0.75 },
  wetland: { tint: 0x64763c, grass: 0.75, rock: 0 },
  crystal_cave: { tint: 0x5d5a78, grass: 0.12, rock: 0.8 },
  floating_islands: { tint: 0x7f9d5c, grass: 0.6, rock: 0.1 },
}

const HUB: WorldTheme = {
  id: 'hub',
  day: DAY,
  night: NIGHT,
  ground: GROUND,
  land: { relief: 1, lift: 0 },
  water: 0x2c6673,
  plants: { trees: 1, ferns: 1, flowers: 1, reeds: 1, crystals: 1 },
  backdrop: 'mountains',
}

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

const THEMES: Record<string, WorldTheme> = {
  hub: HUB,
  greenwood: GREENWOOD,
  saltmarsh: SALTMARSH,
  'glimmer-caves': GLIMMER_CAVES,
}

/** The look of a map; places without one of their own share the hub's. */
export function themeFor(mapId: string): WorldTheme {
  return THEMES[mapId] ?? HUB
}

export const linear = (hex: number): THREE.Color => new THREE.Color(hex)
