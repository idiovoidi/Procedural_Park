import type { Genome } from '@systems/creatures/genome'
import { type Rand, seeded } from './dsp'

/**
 * Creature voices. A voice is worked out from the creature itself: its kind picks the throat, its
 * size the pitch, and its own seed the little habits, so the same creature always sounds like
 * itself, relatives sound alike, and a new body gets a voice without anyone recording one.
 */

/** What the creature means by it. */
export type Utterance = 'call' | 'happy' | 'angry' | 'startled'

/** The parts of a genome a voice depends on. */
export type Speaker = Pick<Genome, 'archetype' | 'bodyPlan' | 'size' | 'seed' | 'temperament'>

export interface Syllable {
  /** A recording, or a made sound by name. */
  sound: string
  /** Seconds after the start of the utterance. */
  at: number
  rate: number
  rateTo: number
  gain: number
  lowpass?: number
  echo: number
  /** Swell in and out over this long instead of playing the whole sound. */
  swell?: number
}

const SIZE_PITCH: Readonly<Record<Speaker['size'], number>> = {
  tiny: 1.75,
  small: 1.3,
  medium: 1,
  large: 0.76,
  huge: 0.56,
}

/** Notes shared with the music, so ringing creatures ring in tune with it. */
const CHIME_NOTES = [74, 76, 78, 81, 83, 86] as const

type Throat = {
  sounds: readonly string[]
  /** Pitch the recording already has, so the size scale starts from the right place. */
  pitch: number
  gain: number
  lowpass?: number
}

function throatOf(c: Speaker): Throat {
  const big = c.size === 'large' || c.size === 'huge'
  switch (c.archetype) {
    case 'aerial':
      return c.seed % 3 === 0
        ? { sounds: [`birdsong:${c.seed % 9}`], pitch: 0.72, gain: 0.5 }
        : { sounds: [`birds-exotic-${1 + (c.seed % 5)}`], pitch: 0.85, gain: 0.9 }
    case 'aquatic':
      return c.seed % 2
        ? { sounds: ['voice-croak-1', 'voice-croak-2'], pitch: 1, gain: 0.9 }
        : { sounds: ['frog', 'voice-croak-2'], pitch: 0.8, gain: 0.7 }
    case 'terrestrial':
      if (c.bodyPlan === 'hexapod') {
        return { sounds: ['voice-chitter-1', 'voice-chitter-2'], pitch: 1.05, gain: 0.55 }
      }
      if (c.size === 'tiny') return { sounds: ['voice-squeak'], pitch: 0.5, gain: 0.4 }
      return big
        ? { sounds: ['voice-roar', 'voice-grunt'], pitch: 1.25, gain: 0.85, lowpass: 2600 }
        : { sounds: ['voice-grunt'], pitch: 1.1, gain: 0.8, lowpass: 4200 }
    default:
      return { sounds: [], pitch: 1, gain: 0.5 }
  }
}

/** How an utterance is shaped: how many syllables, how fast, and where the pitch goes. */
const SHAPES: Readonly<
  Record<
    Utterance,
    { count: [number, number]; gap: number; lift: number; bend: number; loud: number }
  >
> = {
  call: { count: [1, 3], gap: 0.42, lift: 1, bend: 0.96, loud: 0.75 },
  happy: { count: [2, 4], gap: 0.2, lift: 1.14, bend: 1.16, loud: 0.8 },
  angry: { count: [1, 2], gap: 0.5, lift: 0.84, bend: 0.8, loud: 1 },
  startled: { count: [1, 1], gap: 0.2, lift: 1.28, bend: 0.9, loud: 0.95 },
}

export function utter(speaker: Speaker, meaning: Utterance, rand: Rand): Syllable[] {
  const self = seeded(speaker.seed)
  const habit = { pitch: 0.92 + self() * 0.16, gap: 0.8 + self() * 0.5, extra: self() }
  const shape = SHAPES[meaning]
  const count =
    shape.count[0] +
    Math.floor((habit.extra * 0.6 + rand() * 0.4) * (shape.count[1] - shape.count[0] + 0.999))

  if (speaker.archetype === 'crystalline') {
    // A handful of glass notes: up when pleased, down when cross
    const start = Math.floor(self() * CHIME_NOTES.length)
    const step = meaning === 'angry' ? -1 : 1
    return Array.from({ length: count + 1 }, (_, i) => {
      const n = CHIME_NOTES[(start + step * i + CHIME_NOTES.length * 2) % CHIME_NOTES.length]
      const octave = SIZE_PITCH[speaker.size] > 1.2 ? 12 : SIZE_PITCH[speaker.size] < 0.7 ? -12 : 0
      const base = Math.round((n + octave) / 3) * 3
      const rate = 2 ** ((n + octave - base) / 12)
      return {
        sound: `glass:${base}`,
        at: i * 0.13 * habit.gap,
        rate,
        rateTo: rate,
        gain: 0.22 * shape.loud * (1 - i * 0.12),
        echo: 0.8,
      }
    })
  }
  if (speaker.archetype === 'ethereal') {
    // A breath of voices that slides, with a touch of rubbed glass
    const rate = SIZE_PITCH[speaker.size] * habit.pitch * shape.lift
    const length = meaning === 'call' ? 2.2 : 1.3
    return [
      {
        sound: 'voices:63',
        at: 0,
        rate,
        rateTo: rate * shape.bend,
        gain: 0.3 * shape.loud,
        echo: 1,
        swell: length,
      },
      {
        sound: 'glass-rub',
        at: 0.25,
        rate: Math.max(0.5, rate * 0.75),
        rateTo: Math.max(0.5, rate * 0.75 * shape.bend),
        gain: 0.06 * shape.loud,
        echo: 1,
        swell: length,
      },
    ]
  }

  const throat = throatOf(speaker)
  const pitch = SIZE_PITCH[speaker.size] * throat.pitch * habit.pitch * shape.lift
  let at = 0
  return Array.from({ length: count }, (_, i) => {
    const wobble = 0.96 + rand() * 0.08
    const rate = Math.min(3, Math.max(0.35, pitch * wobble * (1 - i * 0.03)))
    const syllable: Syllable = {
      sound: throat.sounds[(i + Math.floor(habit.extra * 2)) % throat.sounds.length],
      at,
      rate,
      rateTo: rate * shape.bend,
      gain: throat.gain * shape.loud * (i === 0 ? 1 : 0.75),
      lowpass: throat.lowpass,
      echo: 0.25,
    }
    at += shape.gap * habit.gap * (0.85 + rand() * 0.3) * (1 / Math.sqrt(rate))
    return syllable
  })
}

/** Creatures that chatter often, and ones that mostly keep to themselves: calls per minute. */
export function talkativeness(speaker: Pick<Speaker, 'temperament' | 'archetype'>): number {
  const nature = { shy: 0.5, curious: 1, playful: 1.4, territorial: 0.9, aggressive: 0.8 }
  return nature[speaker.temperament] * (speaker.archetype === 'aerial' ? 1.4 : 1)
}
