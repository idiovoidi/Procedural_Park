import { GAME_CONFIG } from '@core/constants'
import type { Mixer } from './Mixer'
import type { SampleBank } from './SampleBank'

const H = GAME_CONFIG.SOUND.HUM

/** The notes it holds, as semitones from the made voices' own note: D, A and a high D. */
const VOICES = [
  { semitones: -13, level: 1, lowpass: 420, beat: 0.13 },
  { semitones: -6, level: 0.45, lowpass: 700, beat: 0.21 },
  { semitones: 11, level: 0.12, lowpass: 2400, beat: 0.34 },
] as const

/**
 * Hum
 * The globe: a held chord of made voices in the key of all the music, each note slowly breathing
 * at its own pace. It is only started once someone comes near.
 */
export class Hum {
  private readonly mixer: Mixer
  private readonly bank: SampleBank
  private readonly out: GainNode
  private readonly side: StereoPannerNode
  private started = false

  constructor(mixer: Mixer, bank: SampleBank) {
    this.mixer = mixer
    this.bank = bank
    this.out = mixer.ctx.createGain()
    this.out.gain.value = 0
    this.side = mixer.ctx.createStereoPanner()
    this.out.connect(this.side)
    mixer.connect(this.side, 'ambient', 0.5)
  }

  public update(near: number, pan: number): void {
    if (!this.started && (near <= 0 || !this.start())) return
    const now = this.mixer.ctx.currentTime
    this.out.gain.setTargetAtTime(near * H.LEVEL, now, 0.5)
    this.side.pan.setTargetAtTime(pan, now, 0.2)
  }

  private start(): boolean {
    const { ctx } = this.mixer
    const buffer = this.bank.get('voices:63')
    if (!buffer) return false
    this.started = true
    for (const v of VOICES) {
      const source = ctx.createBufferSource()
      source.buffer = buffer
      source.loop = true
      source.playbackRate.value = 2 ** (v.semitones / 12)
      const tone = ctx.createBiquadFilter()
      tone.type = 'lowpass'
      tone.frequency.value = v.lowpass
      const level = ctx.createGain()
      level.gain.value = v.level
      const breath = ctx.createOscillator()
      breath.frequency.value = v.beat
      const depth = ctx.createGain()
      depth.gain.value = v.level * 0.35
      breath.connect(depth).connect(level.gain)
      source.connect(tone).connect(level).connect(this.out)
      source.start()
      breath.start()
    }
    return true
  }
}
