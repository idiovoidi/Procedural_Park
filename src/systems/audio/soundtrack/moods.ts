/**
 * Moods: what the music is made of in each place, by day and by night.
 * Every mood uses the same seven notes (D E F# G A B C#) and only changes which one feels like
 * home, so moving between places never clashes and any sting fits on top of any music.
 */

/** Semitones above C of the notes all the music shares. */
export const SHARED_NOTES = [2, 4, 6, 7, 9, 11, 1] as const

export type LeadVoice = 'kalimba' | 'glass' | 'flute' | 'marimba' | 'bowl'
export type FigureVoice = 'pluck' | 'marimba' | 'glass' | 'kalimba'

export interface Mood {
  id: string
  bpm: number
  /** Beats in a bar. */
  beats: 3 | 4
  /** One set is picked per section; each chord is a list of semitones above C, root first. */
  progressions: ReadonlyArray<ReadonlyArray<readonly number[]>>
  /** Notes the melody moves on. */
  melody: readonly number[]
  lead: LeadVoice
  /** Second lead, taken by some sections. */
  answer: LeadVoice
  figure: FigureVoice
  /** 0..1: how busy the melody and the picked figure are. */
  melodyDensity: number
  figureDensity: number
  /** 0..1: how open the pad sounds. */
  brightness: number
  /** Warm strings or soft voices under everything. */
  pad: 'strings' | 'voices'
  /** Soft hand drum on the beat: 0 for none. */
  drum: number
  /** Recorded glass and guitar drifting in now and then: chance per section. */
  drift: number
  /** Midi note the melody sits around. */
  centre: number
}

const D = 2
const E = 4
const Fs = 6
const G = 7
const A = 9
const B = 11
const Cs = 1

const DAY: Mood = {
  id: 'park-day',
  bpm: 74,
  beats: 4,
  progressions: [
    [
      [D, Fs, A, E],
      [G, B, D, Fs],
      [B, D, Fs, A],
      [A, D, E, B],
    ],
    [
      [D, A, Fs, E],
      [Fs, A, Cs, E],
      [G, B, D, A],
      [A, Cs, E, B],
    ],
    [
      [G, B, D, A],
      [D, Fs, A, E],
      [E, G, B, D],
      [A, D, E, B],
    ],
  ],
  melody: [D, E, Fs, A, B],
  lead: 'kalimba',
  answer: 'flute',
  figure: 'pluck',
  melodyDensity: 0.55,
  figureDensity: 0.6,
  brightness: 0.6,
  pad: 'strings',
  drum: 0,
  drift: 0.35,
  centre: 74,
}

const NIGHT: Mood = {
  id: 'park-night',
  bpm: 56,
  beats: 4,
  progressions: [
    [
      [B, D, Fs, A],
      [G, B, D, Fs],
      [E, G, B, Fs],
      [Fs, A, Cs, E],
    ],
    [
      [E, G, B, Fs],
      [B, D, Fs, Cs],
      [G, B, D, A],
      [Fs, A, Cs, B],
    ],
  ],
  melody: [B, D, E, Fs, A],
  lead: 'glass',
  answer: 'bowl',
  figure: 'pluck',
  melodyDensity: 0.28,
  figureDensity: 0.22,
  brightness: 0.25,
  pad: 'voices',
  drum: 0,
  drift: 0.6,
  centre: 71,
}

const FOREST: Mood = {
  id: 'forest',
  bpm: 88,
  beats: 3,
  progressions: [
    [
      [A, Cs, E, B],
      [G, B, D, A],
      [D, Fs, A, E],
      [A, D, E, B],
    ],
    [
      [A, E, Cs, Fs],
      [Fs, A, Cs, E],
      [G, B, D, A],
      [E, G, B, D],
    ],
  ],
  melody: [A, B, Cs, E, Fs],
  lead: 'flute',
  answer: 'kalimba',
  figure: 'kalimba',
  melodyDensity: 0.45,
  figureDensity: 0.5,
  brightness: 0.45,
  pad: 'strings',
  drum: 0.5,
  drift: 0.3,
  centre: 73,
}

const WETLAND: Mood = {
  id: 'wetland',
  bpm: 60,
  beats: 4,
  progressions: [
    [
      [E, G, B, Fs],
      [A, Cs, E, B],
      [E, G, B, D],
      [D, Fs, A, E],
    ],
    [
      [E, B, G, Fs],
      [G, B, D, A],
      [A, Cs, E, G],
      [E, G, B, Fs],
    ],
  ],
  melody: [E, Fs, G, B, Cs],
  lead: 'flute',
  answer: 'marimba',
  figure: 'marimba',
  melodyDensity: 0.32,
  figureDensity: 0.42,
  brightness: 0.35,
  pad: 'voices',
  drum: 0.25,
  drift: 0.45,
  centre: 71,
}

const CAVE: Mood = {
  id: 'cave',
  bpm: 50,
  beats: 4,
  progressions: [
    [
      [G, B, D, Cs],
      [D, Fs, A, E],
      [E, G, B, Fs],
      [B, D, Fs, Cs],
    ],
    [
      [G, D, Fs, Cs],
      [A, Cs, E, B],
      [G, B, D, Fs],
      [Fs, A, Cs, E],
    ],
  ],
  melody: [G, A, B, Cs, Fs],
  lead: 'glass',
  answer: 'bowl',
  figure: 'glass',
  melodyDensity: 0.3,
  figureDensity: 0.28,
  brightness: 0.5,
  pad: 'voices',
  drum: 0,
  drift: 0.7,
  centre: 76,
}

/** Bare, windy places: snow and high rock. */
const OPEN: Mood = {
  ...CAVE,
  id: 'open',
  bpm: 54,
  progressions: [
    [
      [D, A, E, Fs],
      [G, D, A, B],
      [B, Fs, D, E],
      [A, E, D, B],
    ],
    [
      [B, Fs, D, A],
      [G, D, A, Fs],
      [D, A, E, Fs],
      [E, B, G, D],
    ],
  ],
  melody: [D, E, Fs, A, B],
  figure: 'pluck',
  answer: 'flute',
  brightness: 0.55,
  pad: 'strings',
  drift: 0.5,
  centre: 74,
}

/** Islands in the air: light, unhurried and high, with a lilt in three. */
const SKY: Mood = {
  ...DAY,
  id: 'sky',
  bpm: 68,
  beats: 3,
  progressions: [
    [
      [G, B, D, A],
      [D, A, Fs, E],
      [E, B, G, D],
      [A, E, Cs, B],
    ],
    [
      [D, Fs, A, E],
      [B, Fs, D, A],
      [G, D, B, Fs],
      [A, D, E, B],
    ],
  ],
  melody: [G, A, B, D, E],
  lead: 'flute',
  answer: 'glass',
  figure: 'kalimba',
  melodyDensity: 0.42,
  figureDensity: 0.45,
  brightness: 0.72,
  drift: 0.45,
  centre: 77,
}

/** Hot, dry ground: a low drum and a darker home note. */
const DRY: Mood = {
  ...FOREST,
  id: 'dry',
  bpm: 66,
  beats: 4,
  progressions: [
    [
      [Fs, Cs, A, E],
      [G, B, D, Fs],
      [Fs, Cs, A, B],
      [E, G, B, D],
    ],
    [
      [Fs, A, Cs, E],
      [E, G, B, Fs],
      [G, B, D, A],
      [Fs, Cs, B, E],
    ],
  ],
  melody: [Fs, G, A, B, Cs],
  lead: 'kalimba',
  answer: 'flute',
  figure: 'pluck',
  melodyDensity: 0.38,
  figureDensity: 0.35,
  brightness: 0.35,
  drum: 0.7,
  centre: 69,
}

/** Lava and cinders: a slow, heavy pulse under low, sparse notes. */
const FIRE: Mood = {
  ...DRY,
  id: 'fire',
  bpm: 52,
  progressions: [
    [
      [Fs, Cs, A, B],
      [E, B, G, Fs],
      [Fs, A, Cs, E],
      [B, Fs, D, A],
    ],
    [
      [B, Fs, D, Cs],
      [G, D, B, Fs],
      [Fs, Cs, E, A],
      [E, G, B, Fs],
    ],
  ],
  melody: [Fs, A, B, Cs, E],
  lead: 'bowl',
  answer: 'marimba',
  figure: 'marimba',
  melodyDensity: 0.26,
  figureDensity: 0.3,
  brightness: 0.22,
  pad: 'voices',
  drum: 0.95,
  centre: 64,
}

/** The Kinlands: camps, kin and long journeys, on wood and hand drum with a steady step. */
const KIN: Mood = {
  ...FOREST,
  id: 'kin',
  bpm: 82,
  beats: 4,
  progressions: [
    [
      [D, A, E, Fs],
      [A, E, B, Cs],
      [G, D, A, B],
      [D, Fs, A, E],
    ],
    [
      [B, Fs, D, E],
      [G, B, D, A],
      [D, A, Fs, E],
      [A, D, E, B],
    ],
  ],
  melody: [D, E, Fs, A, B],
  lead: 'marimba',
  answer: 'flute',
  figure: 'kalimba',
  melodyDensity: 0.5,
  figureDensity: 0.55,
  brightness: 0.5,
  drum: 0.65,
  drift: 0.3,
  centre: 71,
}

/** At night every other place keeps its notes but slows, darkens and thins out. */
function byNight(mood: Mood): Mood {
  return {
    ...mood,
    id: `${mood.id}-night`,
    bpm: Math.round(mood.bpm * 0.84),
    lead: mood.lead === 'kalimba' ? 'bowl' : mood.lead,
    melodyDensity: mood.melodyDensity * 0.65,
    figureDensity: mood.figureDensity * 0.55,
    brightness: mood.brightness * 0.55,
    pad: 'voices',
    drum: mood.drum * 0.4,
    drift: Math.min(1, mood.drift + 0.2),
  }
}

const pair = (day: Mood, night = byNight(day)) => ({ day, night })

const PARK = pair(DAY, NIGHT)
const BY_BIOME: ReadonlyArray<readonly [RegExp, { day: Mood; night: Mood }]> = [
  [/kin/, pair(KIN)],
  [/forest|wood|jungle/, pair(FOREST)],
  [/wet|marsh|swamp|coast|reef|sea/, pair(WETLAND)],
  [/cave|crystal/, pair(CAVE)],
  [/snow|ice|tundra|frost|frozen|rocky|mountain/, pair(OPEN)],
  [/float|cloud|sky/, pair(SKY)],
  [/ash|lava|volcan|ember|cinder/, pair(FIRE)],
  [/desert|dry|dune/, pair(DRY)],
]

/** The music for a place. The park has its own; worlds go by their biome, new ones included. */
export function moodFor(atHome: boolean, biome: string, night: boolean): Mood {
  const match = atHome ? undefined : BY_BIOME.find(([words]) => words.test(biome))
  return (match?.[1] ?? PARK)[night ? 'night' : 'day']
}

export const ALL_MOODS: readonly Mood[] = [PARK, ...BY_BIOME.map(([, moods]) => moods)].flatMap(
  (m) => [m.day, m.night]
)
