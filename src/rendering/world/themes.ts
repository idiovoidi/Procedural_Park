import type { LandShape } from '@systems/terrain/terrain-height'
import type { BiomeType } from '@systems/terrain/types'
import type { BiomeGrowth, Giant } from './wilds'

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
  /** Northern lights, 0 to 1. */
  aurora?: number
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
  /** Cuts the slopes into steps this many metres high, each lifted by `raise` after. */
  steps?: number
  raise?: number
  /** The lowest anyone can stand: on ice or crust instead of under it. */
  floor?: number
  /** Relief and lift that differ from place to place. */
  vary?: LandShape['vary']
  /** Level, dry spots with nothing growing on them. */
  clearings?: LandShape['clearings']
}

/** The stuff the land is made of. Colours are sRGB hex. */
export interface EarthLook {
  soil: [dark: number, light: number]
  stone: [dark: number, light: number]
  beach: number
  /** What lies on top of rocks, and how much: 0 bare, 1 patches of moss, 2 deep snow. */
  cap: number
  capAmount: number
  /** Turf that is really snow, sand or ash: 0 to 1. */
  mineral: number
  glitter: number
  ripples: number
  /** Glowing cracks in low ground. */
  lava: number
}

/** The mountains round the horizon, from the foot up. */
export interface PeakLook {
  woods: number
  meadow: number
  rock: number
  snow: number
  /** Metres up that snow starts to lie. */
  snowLine: number
  /** Metres the range is sunk by, so only its tops look over what lies below. */
  sink?: number
  /** Veins of fire in the rock. */
  fire: number
}

export type Weather = 'snow' | 'embers' | 'petals'

export interface WorldTheme {
  id: string
  day: SkyLook
  night: SkyLook
  ground: Record<BiomeType, GroundLook>
  land: LandLook
  earth: EarthLook
  peaks: PeakLook
  /** Colour of what fills the hollows, and what it is. */
  water: number
  liquid: 'water' | 'ice' | 'lava' | 'cloud'
  /** Washes over the rocks' own colour. */
  rockTint?: number
  /** What drifts through the air. */
  weather?: Weather
  /** Replaces what grows in some biomes. */
  growth?: Partial<Record<BiomeType, BiomeGrowth>>
  /** Islands hanging in the air, and trees standing on them. */
  islands?: { count: number; trees: boolean; turf?: number }
  /** Props grown to landmark size, besides the usual old trees and crystals. */
  giants?: Giant[]
  /** One great landmark on the horizon. */
  volcano?: boolean
  /** Multiplies how many of each kind of plant grow. */
  plants: { trees: number; ferns: number; flowers: number; reeds: number; crystals: number }
  /** Replaces a cell's biome, so a map can lean toward its own. */
  biome?: (natural: BiomeType, height: number, noise: number) => BiomeType
  /** Lays the biomes out by place instead. */
  biomeAt?: (x: number, z: number) => BiomeType
  /** Mountains stand round the horizon, or rock closes overhead. */
  backdrop: 'mountains' | 'cavern'
}

export const DAY: SkyLook = {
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

export const NIGHT: SkyLook = {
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

export const GROUND: WorldTheme['ground'] = {
  meadow: { tint: 0x82963f, grass: 0.8, rock: 0 },
  forest: { tint: 0x5b7434, grass: 0.55, rock: 0.05 },
  rocky: { tint: 0x77785a, grass: 0.25, rock: 0.75 },
  wetland: { tint: 0x64763c, grass: 0.75, rock: 0 },
  crystal_cave: { tint: 0x5d5a78, grass: 0.12, rock: 0.8 },
  floating_islands: { tint: 0x7f9d5c, grass: 0.6, rock: 0.1 },
  snowfield: { tint: 0xe4ebf1, grass: 0, rock: 0.05 },
  savanna: { tint: 0xb99a4e, grass: 0.95, rock: 0.05 },
}

export const HUB: WorldTheme = {
  id: 'hub',
  day: DAY,
  night: NIGHT,
  ground: GROUND,
  land: { relief: 1, lift: 0 },
  earth: {
    soil: [0x6e5842, 0x957f67],
    stone: [0x73716e, 0xa29d94],
    beach: 0xad9c7f,
    cap: 0x5e713a,
    capAmount: 1,
    mineral: 0,
    glitter: 0,
    ripples: 0,
    lava: 0,
  },
  peaks: {
    woods: 0x4b6139,
    meadow: 0x737f50,
    rock: 0x9c958e,
    snow: 0xeef3f9,
    snowLine: 72,
    fire: 0,
  },
  water: 0x2c6673,
  liquid: 'water',
  plants: { trees: 1, ferns: 1, flowers: 1, reeds: 1, crystals: 1 },
  backdrop: 'mountains',
}
