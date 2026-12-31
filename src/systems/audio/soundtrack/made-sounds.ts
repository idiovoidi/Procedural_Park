import {
  airNoise,
  bass,
  birdsong,
  brake,
  cricket,
  echo,
  ensemble,
  flute,
  glassBell,
  kalimba,
  marimba,
  owl,
  pluck,
  seeded,
} from './dsp'

/** How many semitones apart the instruments are made; notes between are bent from the nearest. */
export const PITCH_STEP = 3

type Maker = (n: number, sampleRate: number) => Float32Array[]

const hash = (text: string): number => {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}

/** Everything the game can make itself, by name. `name:number` picks a pitch or a variant. */
const MAKERS: Readonly<Record<string, Maker>> = {
  pluck: (n, sr) => [pluck(n, sr, seeded(n))],
  kalimba: (n, sr) => [kalimba(n, sr, seeded(n))],
  marimba: (n, sr) => [marimba(n, sr, seeded(n))],
  glass: (n, sr) => [glassBell(n, sr, seeded(n))],
  flute: (n, sr) => [flute(n, sr, seeded(n))],
  bass: (n, sr) => [bass(n, sr, seeded(n))],
  strings: (n, sr) => ensemble(n, sr, seeded(n), 'strings'),
  voices: (n, sr) => ensemble(n, sr, seeded(n + 500), 'voices'),
  air: (n, sr) => [airNoise(sr, seeded(77 + n), 9), airNoise(sr, seeded(177 + n), 9)],
  brake: (n, sr) => [brake(sr, seeded(3100 + n))],
  cricket: (n, sr) => [cricket(sr, seeded(4100 + n))],
  birdsong: (n, sr) => [birdsong(n, sr, seeded(5200 + n))],
  owl: (n, sr) => [owl(sr, seeded(6300 + n))],
  // Open air: short and dull. Caves: long and clear.
  'echo-open': (_n, sr) => echo(sr, seeded(1), 1.9, 0.32),
  'echo-cave': (_n, sr) => echo(sr, seeded(2), 4.2, 0.5),
}

/** Make one sound. Throws on a name nobody knows, so a typo shows up in tests. */
export function makeSound(name: string, sampleRate: number): Float32Array[] {
  const [kind, value] = name.split(':')
  const maker = MAKERS[kind]
  if (!maker) throw new Error(`Unknown sound: ${name}`)
  return maker(value === undefined ? hash(name) : Number(value), sampleRate)
}

export const MADE_KINDS: readonly string[] = Object.keys(MAKERS)
