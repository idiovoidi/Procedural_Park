import { type Rand, seeded } from './dsp'
import type { Mood } from './moods'

/**
 * Writes the park's music one bar at a time.
 * The same mood, seed and bar number always give the same notes, so nothing has to be remembered
 * and tests can read what will be played. Eight bars make a section: a short tune is stated,
 * answered, repeated and closed, and sections add and drop players so the music breathes. Every
 * so often a section is silent and only the park is heard.
 */

export type Part = 'pad' | 'bass' | 'figure' | 'lead' | 'answer' | 'drum' | 'drift'

export interface Note {
  part: Part
  /** Position in the bar and length, in beats. */
  beat: number
  length: number
  midi: number
  /** 0..1 */
  velocity: number
}

export const BARS_PER_SECTION = 8

type Layers = ReadonlySet<Part>
const layers = (...parts: Part[]): Layers => new Set(parts)

/** Who plays in each section, in order; the list then starts over with new tunes. */
const FORM: readonly Layers[] = [
  layers('pad', 'figure'),
  layers('pad', 'figure', 'lead', 'bass'),
  layers('pad', 'lead', 'bass', 'drum', 'figure'),
  layers('pad', 'drift'),
  layers('pad', 'figure', 'answer', 'bass'),
  layers('pad', 'figure', 'lead', 'bass', 'drum'),
  layers('pad', 'answer', 'drift'),
  layers(),
]

const mix = (...parts: number[]): number =>
  parts.reduce((h, p) => Math.imul(h ^ (p + 0x9e3779b9), 0x85ebca6b) ^ (h >>> 13), 0x2545f491)

export function layersAt(bar: number): Layers {
  return FORM[Math.floor(bar / BARS_PER_SECTION) % FORM.length]
}

/** The chord a bar sits on, as semitones above C with the root first. */
export function chordAt(mood: Mood, bar: number, seed: number): readonly number[] {
  const section = Math.floor(bar / BARS_PER_SECTION)
  const pick = seeded(mix(seed, section, 11))()
  const set = mood.progressions[Math.floor(pick * mood.progressions.length)]
  // Two bars to a chord: slow enough to feel like weather, not like a song
  return set[Math.floor((bar % BARS_PER_SECTION) / 2) % set.length]
}

/** The midi note of pitch class `pc` nearest to `near`. */
export function nearest(pc: number, near: number): number {
  const base = Math.round((near - pc) / 12) * 12 + pc
  return base
}

interface Step {
  beat: number
  length: number
  /** Steps up or down the mood's melody notes from the previous one. */
  move: number
}

/** A two-bar tune: when it moves and by how much. */
function writeTune(mood: Mood, rand: Rand): Step[] {
  const steps: Step[] = []
  const total = mood.beats * 2
  let beat = rand() < 0.35 ? 0.5 : 0
  while (beat < total - 0.5) {
    const slow = rand() > mood.melodyDensity
    const length = slow ? (rand() < 0.5 ? 2 : 1.5) : rand() < 0.55 ? 1 : 0.5
    const leap = rand() < 0.18
    const move =
      steps.length === 0 ? 0 : (rand() < 0.5 ? -1 : 1) * (leap ? 2 : rand() < 0.2 ? 0 : 1)
    steps.push({ beat, length, move })
    beat += length
    // Room to breathe after a phrase
    if (steps.length >= 3 && rand() < 0.35) beat += rand() < 0.5 ? 1 : 1.5
  }
  return steps
}

function melodyNotes(mood: Mood, bar: number, seed: number, part: 'lead' | 'answer'): Note[] {
  const inSection = bar % BARS_PER_SECTION
  const phrase = Math.floor(inSection / 2)
  // Two sections share a tune, so it comes back before it changes
  const theme = Math.floor(bar / BARS_PER_SECTION / 2)
  const tune = writeTune(mood, seeded(mix(seed, theme, part === 'lead' ? 21 : 22)))
  // Stated, answered with a new ending, stated again, closed (the last phrase rests early)
  const ending = seeded(mix(seed, theme, phrase, 23))
  const register = mood.centre + (part === 'answer' ? 5 : 0)
  const scale = [...mood.melody].sort((a, b) => a - b)
  const ladder: number[] = []
  for (let oct = 3; oct < 9; oct++) for (const pc of scale) ladder.push(oct * 12 + pc)
  let at = ladder.findIndex((m) => m >= register - 3)
  if (phrase === 1) at += 1
  const lowest = ladder.findIndex((m) => m >= register - 9)
  const highest = ladder.findIndex((m) => m >= register + 12)

  const notes: Note[] = []
  tune.forEach((step, i) => {
    const late = i >= tune.length - 2
    at += (phrase === 1 || phrase === 3) && late ? (ending() < 0.5 ? -1 : 1) : step.move
    if (at < lowest) at = lowest + 1
    if (at > highest) at = highest - 1
    const inBar = Math.floor(step.beat / mood.beats)
    if (inBar !== inSection % 2) return
    if (phrase === 3 && step.beat > mood.beats * 1.25) return
    const beat = step.beat - inBar * mood.beats
    let midi = ladder[at]
    let length = step.length
    // On the strong beats, and to finish, the tune rests on a note of the chord
    if (beat === 0 || late) {
      const chord = chordAt(mood, bar, seed)
      midi = [...chord.map((pc) => nearest(pc, midi))].sort(
        (a, b) => Math.abs(a - midi) - Math.abs(b - midi)
      )[0]
    }
    if (late && i === tune.length - 1) length = Math.max(length, 2)
    const arch = Math.sin((Math.PI * (step.beat + 0.7)) / (mood.beats * 2 + 1))
    notes.push({ part, beat, length, midi, velocity: 0.42 + 0.38 * arch + (beat === 0 ? 0.08 : 0) })
  })
  return notes
}

/** Rolling picked notes over the chord. The pattern holds for a section and thins at its end. */
function figureNotes(mood: Mood, bar: number, seed: number): Note[] {
  const section = Math.floor(bar / BARS_PER_SECTION)
  const rand = seeded(mix(seed, section, 31))
  const slots = mood.beats * 2
  const pattern = Array.from({ length: slots }, (_, i) => ({
    on: i === 0 || rand() < mood.figureDensity * (i % 2 ? 0.8 : 1.15),
    tone: Math.floor(rand() * 4),
    up: rand() < 0.4 ? 12 : 0,
  }))
  const chord = chordAt(mood, bar, seed)
  const thin = bar % BARS_PER_SECTION === BARS_PER_SECTION - 1
  const low = mood.centre - 19
  return pattern.flatMap((slot, i) => {
    if (!slot.on || (thin && i > 1)) return []
    const pc = i === 0 ? chord[0] : chord[slot.tone % chord.length]
    let midi = nearest(pc, i === 0 ? low - 3 : low + 6 + slot.up)
    if (midi < 45) midi += 12
    return [
      {
        part: 'figure' as const,
        beat: i / 2,
        length: 1.5,
        midi,
        velocity: (i === 0 ? 0.6 : i % 2 ? 0.34 : 0.45) + rand() * 0.08,
      },
    ]
  })
}

/** Everything played in one bar. */
export function composeBar(mood: Mood, bar: number, seed: number): Note[] {
  const playing = layersAt(bar)
  const chord = chordAt(mood, bar, seed)
  const newChord = bar % 2 === 0
  const notes: Note[] = []

  if (playing.has('pad') && newChord) {
    // Close voicing around the middle, root at the bottom
    const root = nearest(chord[0], 52)
    notes.push({ part: 'pad', beat: 0, length: mood.beats * 2, midi: root, velocity: 0.55 })
    for (const pc of chord.slice(1)) {
      let midi = nearest(pc, 63)
      if (midi <= root + 2) midi += 12
      notes.push({ part: 'pad', beat: 0, length: mood.beats * 2, midi, velocity: 0.42 })
    }
  }
  if (playing.has('bass')) {
    let midi = nearest(chord[0], 40)
    if (midi < 35) midi += 12
    if (newChord) notes.push({ part: 'bass', beat: 0, length: 3, midi, velocity: 0.6 })
    else if (seeded(mix(seed, bar, 41))() < 0.6) {
      notes.push({ part: 'bass', beat: mood.beats - 1.5, length: 1.5, midi, velocity: 0.4 })
    }
  }
  if (playing.has('figure')) notes.push(...figureNotes(mood, bar, seed))
  if (playing.has('lead')) notes.push(...melodyNotes(mood, bar, seed, 'lead'))
  if (playing.has('answer')) notes.push(...melodyNotes(mood, bar, seed, 'answer'))
  if (playing.has('drum') && mood.drum > 0) {
    const rand = seeded(mix(seed, Math.floor(bar / BARS_PER_SECTION), 51))
    const second = mood.beats === 3 ? 2 : 2.5
    notes.push({ part: 'drum', beat: 0, length: 1, midi: 43, velocity: 0.6 * mood.drum })
    if (rand() < 0.7) {
      notes.push({ part: 'drum', beat: second, length: 1, midi: 48, velocity: 0.38 * mood.drum })
    }
  }
  if (playing.has('drift') && bar % 4 === 1) {
    if (seeded(mix(seed, bar, 61))() < mood.drift) {
      notes.push({
        part: 'drift',
        beat: 0,
        length: mood.beats * 3,
        midi: nearest(chord[2], 74),
        velocity: 0.5,
      })
    }
  }
  return notes
}
