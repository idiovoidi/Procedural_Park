import { GAME_CONFIG } from '@core/constants'
import type { AudioSettings, SoundEffect } from '../types'
import { Ambience, CHIME_SOUNDS, habitatFor } from './Ambience'
import type { Rand } from './dsp'
import { playEffect, soundsInEffects } from './effects'
import { Hum } from './Hum'
import { type Ears, Mixer } from './Mixer'
import { MusicPlayer, soundsFor } from './MusicPlayer'
import { type Mood, moodFor } from './moods'
import { SampleBank } from './SampleBank'
import { Train, type TrainState } from './Train'
import { type Speaker, type Utterance, utter } from './voices'

const S = GAME_CONFIG.SOUND

/** What the game tells the soundtrack about the moment. */
export interface SoundScene {
  atHome: boolean
  /** The biome of the world being visited; ignored at home, where the park has its own sound. */
  biome: string
  /** The kind of land underfoot, in a world that holds several: its birds, frogs and wind. */
  land?: string
  /** Hour of the park's day, 0 to 24. */
  hour: number
  night: boolean
  waterNear: number
  waterPan: number
  train: TrainState
  /** The globe's hum. */
  hum: { near: number; pan: number }
}

const FIRST_EFFECTS: readonly SoundEffect[] = [
  'ui_click',
  'panel_open',
  'panel_close',
  'step_grass',
  'camera_shutter',
]
const LIVING = [
  'air:1',
  'stream',
  'birds-far',
  'birds-great-tit',
  ...[1, 2, 3, 4, 5].map((n) => `birds-exotic-${n}`),
  ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => `birdsong:${n}`),
  'frog',
  ...[0, 1, 2, 3].map((n) => `cricket:${n}`),
  'owl:0',
  'owl:1',
  'plop',
  ...CHIME_SOUNDS,
]
const VOICES = [
  'voice-grunt',
  'voice-roar',
  'voice-squeak',
  'voice-croak-1',
  'voice-croak-2',
  'voice-chitter-1',
  'voice-chitter-2',
  'glass-rub',
  'voices:63',
]
const DRIFTS = ['glass-rub', 'glass-chord', 'guitar-harmonic', 'guitar-em9']

/**
 * Soundtrack
 * Everything the park sounds like: music, background, train, creatures and effects, on one mixer.
 * Works on any audio context, so a test or a tool can render it to a file with the game's own code.
 */
export class Soundtrack {
  private readonly mixer: Mixer
  private readonly bank: SampleBank
  private readonly rand: Rand
  private readonly ambience: Ambience
  private readonly train: Train
  private readonly hum: Hum
  private music: MusicPlayer | null = null
  private mood: Mood | null = null
  private keepSounds: ReadonlySet<string>
  private queue: string[] = []
  private busy = 0

  constructor(
    ctx: BaseAudioContext,
    settings: AudioSettings,
    worker: Worker | null = null,
    rand: Rand = Math.random
  ) {
    this.rand = rand
    this.bank = new SampleBank(ctx, worker)
    this.mixer = new Mixer(ctx, this.bank, settings)
    this.ambience = new Ambience(this.mixer, this.bank, rand)
    this.train = new Train(this.mixer, this.bank, rand)
    this.hum = new Hum(this.mixer, this.bank)
    const effects = soundsInEffects()
    this.keepSounds = new Set([...effects, ...LIVING, ...VOICES])
    this.prepare(soundsInEffects(FIRST_EFFECTS))
  }

  /** Every sound a place needs, most urgent first. */
  public static soundsOf(mood: Mood): string[] {
    return [
      ...soundsInEffects(FIRST_EFFECTS),
      ...soundsFor(mood),
      ...LIVING,
      ...VOICES,
      ...DRIFTS,
      'air:2',
      'brake:1',
      'steam',
      'bell',
      'clank-2',
      'tom',
      ...soundsInEffects(),
    ]
  }

  public setSettings(settings: AudioSettings): void {
    this.mixer.setSettings(settings)
  }

  /** Paused: the park falls silent and the music drops back. */
  public setPaused(paused: boolean): void {
    this.mixer.setHushed(paused)
  }

  public setEars(ears: Ears): void {
    this.mixer.setListener(ears)
  }

  /** Call a few times a second. */
  public update(scene: SoundScene): void {
    const mood = moodFor(scene.atHome, scene.biome, scene.night)
    if (mood.id !== this.mood?.id) this.changeMood(mood)
    const habitat = habitatFor(scene.atHome, scene.land ?? scene.biome)
    this.mixer.setCave(habitat.cave)
    this.ambience.update({ ...scene, habitat })
    this.train.update(scene.train)
    this.hum.update(scene.hum.near, scene.hum.pan)
    this.music?.update()
  }

  private changeMood(mood: Mood): void {
    const before = this.mood
    this.mood = mood
    this.prepare(Soundtrack.soundsOf(mood))
    if (this.music) this.music.setMood(mood)
    else this.music = new MusicPlayer(this.mixer, this.bank, mood, this.rand)
    if (!before) return
    // The last place's instruments are big and easy to make again: let them go, once they fade
    const still = new Set([...soundsFor(mood), ...DRIFTS])
    const done = soundsFor(before).filter((n) => !still.has(n) && !this.keepSounds.has(n))
    setTimeout(() => {
      const now = this.mood ? new Set(soundsFor(this.mood)) : still
      this.bank.forget(done.filter((n) => !now.has(n)))
    }, S.FORGET_AFTER_MS)
  }

  /** Load these in order, a few at a time, ahead of anything still waiting. */
  private prepare(names: readonly string[]): void {
    const fresh = new Set(names)
    this.queue = [...fresh, ...this.queue.filter((n) => !fresh.has(n))].filter(
      (n) => !this.bank.has(n)
    )
    while (this.busy < S.LOADS_AT_ONCE && this.queue.length > 0) void this.loadNext()
  }

  private async loadNext(): Promise<void> {
    this.busy++
    for (let name = this.queue.shift(); name; name = this.queue.shift()) await this.bank.load(name)
    this.busy--
  }

  /** Resolves when everything asked for so far has loaded (for tools that render to a file). */
  public async loaded(): Promise<void> {
    while (this.busy > 0 || this.queue.length > 0) await new Promise((r) => setTimeout(r, 5))
  }

  public play(effect: SoundEffect, volume = 1): void {
    playEffect(this.mixer, effect, volume, this.rand)
  }

  /** Let a creature speak from where it stands. */
  public speak(
    speaker: Speaker,
    meaning: Utterance,
    position: { x: number; y: number; z: number },
    volume = 1
  ): void {
    const now = this.mixer.ctx.currentTime
    for (const s of utter(speaker, meaning, this.rand)) {
      this.mixer.play(s.sound, {
        bus: 'effects',
        at: now + s.at,
        rate: s.rate,
        rateTo: s.rateTo,
        gain: s.gain * volume * S.VOICE,
        lowpass: s.lowpass,
        echo: s.echo * 0.6,
        position,
        ...(s.swell ? { duration: s.swell, fadeIn: s.swell * 0.4, fadeOut: s.swell * 0.5 } : {}),
      })
    }
  }

  public trainArrives(near: number, pan = 0): void {
    this.train.arrive(near, pan)
  }

  public trainWhistles(near: number, pan = 0): void {
    this.train.whistle(near, pan)
  }

  public trainBrakes(near: number, pan = 0): void {
    this.train.brake(near, pan)
  }

  public getMoodId(): string | null {
    return this.mood?.id ?? null
  }

  public dispose(): void {
    this.queue = []
    this.bank.dispose()
  }
}
