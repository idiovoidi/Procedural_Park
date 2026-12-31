import { GAME_CONFIG } from '@core/constants'
import { composeBar, type Note } from './composer'
import type { Rand } from './dsp'
import type { Mixer, PlayOptions } from './Mixer'
import { PITCH_STEP } from './made-sounds'
import type { Mood } from './moods'
import type { SampleBank } from './SampleBank'

const M = GAME_CONFIG.SOUND.MUSIC

/** The recorded wine glass rings at F#5; the guitar harmonic and chord are used as recorded. */
const GLASS_RUB_MIDI = 77.99
const PADS = [45, 51, 57, 63, 69, 75] as const

/** Every made instrument sound a mood can ask for, so they can be built before they are needed. */
export function soundsFor(mood: Mood): string[] {
  const names = new Set<string>(PADS.map((n) => `${mood.pad}:${n}`))
  const add = (kind: string, from: number, to: number) => {
    const first = Math.round(from / PITCH_STEP) * PITCH_STEP
    for (let n = first; n <= to + 1; n += PITCH_STEP) names.add(`${kind}:${n}`)
  }
  add('bass', 34, 46)
  add(mood.figure, mood.centre - 28, mood.centre + 6)
  for (const [voice, shift] of [
    [mood.lead, 0],
    [mood.answer, 5],
  ] as const) {
    if (voice === 'bowl') names.add('glass-rub')
    else add(voice, mood.centre + shift - 12, mood.centre + shift + 16)
  }
  if (mood.drum > 0) names.add('tom')
  return [...names]
}

/**
 * MusicPlayer
 * Asks the composer for each bar shortly before it is due and plays it: made instruments for the
 * notes, and the recorded glass and guitar drifting over them.
 */
export class MusicPlayer {
  private readonly mixer: Mixer
  private readonly bank: SampleBank
  private readonly rand: Rand
  private mood: Mood
  private next: Mood | null = null
  private bar = 0
  private seed: number
  private barAt = -1

  constructor(mixer: Mixer, bank: SampleBank, mood: Mood, rand: Rand) {
    this.mixer = mixer
    this.bank = bank
    this.mood = mood
    this.rand = rand
    this.seed = Math.floor(rand() * 1e9)
  }

  public getMood(): Mood {
    return this.next ?? this.mood
  }

  /** Change to another mood at the next bar. It starts from its quiet opening with a new tune. */
  public setMood(mood: Mood): void {
    this.next = mood.id === this.mood.id ? null : mood
  }

  /** Call often. Bars are written `LOOKAHEAD` seconds before they sound. */
  public update(): void {
    const now = this.mixer.ctx.currentTime
    // First bar, or back from a sleep: pick up from here instead of playing what was missed
    if (this.barAt < now - 0.05) this.barAt = now + M.LEAD_IN
    while (this.barAt < now + M.LOOKAHEAD) {
      if (this.next) {
        this.mood = this.next
        this.next = null
        this.bar = 0
        this.seed = Math.floor(this.rand() * 1e9)
      }
      const beat = 60 / this.mood.bpm
      for (const note of composeBar(this.mood, this.bar, this.seed)) this.play(note, beat)
      this.bar++
      this.barAt += beat * this.mood.beats
    }
  }

  private play(note: Note, beat: number): void {
    const { mood, mixer } = this
    const late = note.part === 'pad' ? 0 : (this.rand() - 0.5) * M.LOOSENESS
    const at = Math.max(mixer.ctx.currentTime, this.barAt + note.beat * beat + late)
    const v = note.velocity
    const base: PlayOptions = { bus: 'music', at }
    switch (note.part) {
      case 'pad':
        this.pad(note, at, note.length * beat)
        break
      case 'bass':
        mixer.note('bass', note.midi, {
          ...base,
          gain: v * 0.4,
          lowpass: 900,
          duration: note.length * beat + 0.4,
          fadeOut: 0.35,
          echo: 0.05,
        })
        break
      case 'figure':
        mixer.note(mood.figure, note.midi, {
          ...base,
          gain: v * (mood.figure === 'glass' ? 0.34 : 0.44),
          // Soft notes are duller as well as quieter, like a real string
          lowpass: 900 + v * 4200 * (0.5 + mood.brightness),
          pan: -0.28 + (note.midi % 5) * 0.06,
          echo: 0.35,
        })
        break
      case 'lead':
      case 'answer':
        this.melody(note, at, beat)
        break
      case 'drum':
        mixer.play('tom', {
          ...base,
          gain: v * 0.55,
          rate: note.midi === 43 ? 0.92 : 1.35,
          lowpass: 1400,
          pan: 0.15,
          echo: 0.3,
        })
        break
      case 'drift':
        this.drift(note, at)
        break
    }
  }

  private pad(note: Note, at: number, seconds: number): void {
    const { mood, bank, mixer } = this
    const base = PADS.reduce((a, b) => (Math.abs(b - note.midi) < Math.abs(a - note.midi) ? b : a))
    const buffer = bank.get(`${mood.pad}:${base}`)
    if (!buffer) return
    const { ctx } = mixer
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.loop = true
    source.playbackRate.value = 2 ** ((note.midi - base) / 12)
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.Q.value = 0.3
    const open = 420 + mood.brightness * 2300
    filter.frequency.setValueAtTime(open * 0.55, at)
    filter.frequency.linearRampToValueAtTime(open, at + seconds * 0.55)
    filter.frequency.linearRampToValueAtTime(open * 0.6, at + seconds + M.PAD_RELEASE)
    const gain = ctx.createGain()
    const level = note.velocity * 0.1
    gain.gain.setValueAtTime(0, at)
    gain.gain.linearRampToValueAtTime(level, at + M.PAD_ATTACK)
    gain.gain.setValueAtTime(level, at + Math.max(M.PAD_ATTACK, seconds - 0.2))
    gain.gain.linearRampToValueAtTime(0, at + seconds + M.PAD_RELEASE)
    source.connect(filter).connect(gain)
    mixer.connect(gain, 'music', 0.3)
    // Each note joins the ensemble somewhere else, so no two chords have the same grain
    source.start(at, this.rand() * buffer.duration)
    source.stop(at + seconds + M.PAD_RELEASE + 0.05)
  }

  private melody(note: Note, at: number, beat: number): void {
    const { mood, mixer } = this
    const voice = note.part === 'lead' ? mood.lead : mood.answer
    const v = note.velocity
    const base: PlayOptions = { bus: 'music', at, pan: note.part === 'lead' ? 0.18 : -0.12 }
    switch (voice) {
      case 'flute': {
        const length = Math.min(2.7, note.length * beat * 0.96 + 0.15)
        mixer.note('flute', note.midi, {
          ...base,
          gain: v * 0.2,
          duration: length,
          fadeOut: Math.min(0.3, length * 0.4),
          lowpass: 1800 + v * 2600,
          echo: 0.55,
        })
        break
      }
      case 'bowl':
        this.bowl(note.midi, at, v * 0.2, 0.25, note.length * beat + 1)
        break
      case 'glass':
        mixer.note('glass', note.midi, {
          ...base,
          gain: v * 0.25,
          lowpass: 2200 + v * 3000,
          echo: 0.65,
        })
        break
      default:
        mixer.note(voice, note.midi, {
          ...base,
          gain: v * 0.54,
          lowpass: 1500 + v * 5000,
          echo: 0.42,
        })
    }
  }

  /** The recorded wine glass, bent to a note, swelling in and out. */
  private bowl(midi: number, at: number, gain: number, pan: number, seconds: number): void {
    let note = midi
    while (note > GLASS_RUB_MIDI + 6) note -= 12
    while (note < GLASS_RUB_MIDI - 8) note += 12
    const rate = 2 ** ((note - GLASS_RUB_MIDI) / 12)
    const length = Math.min(seconds, 2.9 / rate)
    this.mixer.play('glass-rub', {
      bus: 'music',
      at,
      gain,
      rate,
      pan,
      echo: 0.7,
      duration: length,
      fadeIn: length * 0.35,
      fadeOut: length * 0.5,
    })
  }

  /** Something recorded, drifting past: glass, a guitar harmonic, or a chord let ring. */
  private drift(note: Note, at: number): void {
    const roll = this.rand()
    const pan = (this.rand() - 0.5) * 1.1
    const common = { bus: 'music', at, pan, echo: 0.7 } as const
    if (roll < 0.35) this.bowl(note.midi, at, 0.1, pan, 3)
    else if (roll < 0.65)
      this.mixer.play('guitar-harmonic', { ...common, gain: 0.22, rate: 1.0033 })
    else if (roll < 0.85) this.mixer.play('glass-chord', { ...common, gain: 0.12, lowpass: 2400 })
    else this.mixer.play('guitar-em9', { ...common, gain: 0.1, lowpass: 2600 })
  }
}
