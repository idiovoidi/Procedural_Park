import { GAME_CONFIG } from '@core/constants'
import type { Rand } from './dsp'
import type { Mixer } from './Mixer'
import { PITCH_STEP } from './made-sounds'
import type { SampleBank } from './SampleBank'

const A = GAME_CONFIG.SOUND.AMBIENCE

/** What a place sounds like, as amounts from 0 to 1. */
export interface Habitat {
  /** Wind level by day; nights are a little stiller. */
  wind: number
  /** How much of the wind is high and thin (open land) and not low and leafy (woods). */
  bare: number
  birds: number
  /** Share of the bird calls that are the recorded exotic ones. */
  exotic: number
  crickets: number
  frogs: number
  owls: number
  /** Dripping water and the ring of stone. */
  drips: number
  /** Water heard everywhere, on top of what is close by. */
  water: number
  cave: number
  /** Lava: rumble, bubbles and crackling. */
  lava: number
  /** Chimes hung in the wind. */
  chimes: number
  /** Ice that creaks and ticks. */
  ice: number
}

const PARK: Habitat = {
  wind: 0.45,
  bare: 0.35,
  birds: 0.8,
  exotic: 0.35,
  crickets: 0.9,
  frogs: 0.35,
  owls: 0.6,
  drips: 0,
  water: 0,
  cave: 0,
  lava: 0,
  chimes: 0,
  ice: 0,
}
const HABITATS: ReadonlyArray<readonly [RegExp, Partial<Habitat>]> = [
  [/forest|wood|jungle/, { wind: 0.5, bare: 0.1, birds: 1, exotic: 0.6, owls: 1 }],
  [
    /wet|marsh|swamp|coast|reef|sea/,
    { wind: 0.4, bare: 0.5, birds: 0.45, exotic: 0.7, frogs: 1, crickets: 1, water: 0.35 },
  ],
  [
    /cave|crystal/,
    {
      wind: 0.16,
      bare: 0.8,
      birds: 0,
      crickets: 0,
      frogs: 0,
      owls: 0,
      drips: 1,
      water: 0.12,
      cave: 1,
    },
  ],
  [
    /snow|ice|tundra|frost|frozen/,
    { wind: 0.95, bare: 0.9, birds: 0.12, exotic: 0, crickets: 0, frogs: 0, owls: 0.4, ice: 1 },
  ],
  [
    /rocky|mountain/,
    { wind: 0.95, bare: 0.9, birds: 0.12, exotic: 0, crickets: 0, frogs: 0, owls: 0.4 },
  ],
  [
    /float|cloud|sky/,
    {
      wind: 0.7,
      bare: 0.7,
      birds: 0.9,
      exotic: 0.75,
      crickets: 0.25,
      frogs: 0,
      owls: 0.2,
      chimes: 1,
    },
  ],
  [
    /ash|lava|volcan|ember|cinder/,
    { wind: 0.6, bare: 0.45, birds: 0, exotic: 0, crickets: 0, frogs: 0, owls: 0, lava: 1 },
  ],
  [
    /desert|dry|dune|savanna/,
    { wind: 0.7, bare: 0.8, birds: 0.12, exotic: 0.8, crickets: 0.7, frogs: 0, owls: 0.3 },
  ],
]

/** The sounds of a place. The park has its own; worlds go by their biome, new ones included. */
export function habitatFor(atHome: boolean, biome: string): Habitat {
  const match = atHome ? undefined : HABITATS.find(([words]) => words.test(biome))
  return { ...PARK, ...match?.[1] }
}

/** Birds sing most just after dawn, less at midday, a little more before dusk, never at night. */
export function birdActivity(hour: number): number {
  if (hour < 3.5 || hour > 20.5) return 0
  const dawn = Math.exp(-(((hour - 5.5) / 2) ** 2))
  const dusk = Math.exp(-(((hour - 18.5) / 1.4) ** 2))
  const edge = Math.min(1, (hour - 3.5) / 0.7, (20.5 - hour) / 0.8)
  return edge * Math.min(1, 0.42 + 0.58 * dawn + 0.25 * dusk)
}

/** Crickets start at dusk, carry the night and stop before dawn. */
export function cricketActivity(hour: number): number {
  const h = hour < 12 ? hour + 24 : hour
  return Math.max(0, Math.min(1, (h - 18.6) / 1.4, (29 - h) / 1.2))
}

/** A recording played as an endless bed: overlapping cuts from random places, never one loop. */
class Bed {
  private readonly mixer: Mixer
  private readonly name: string
  private readonly cut: number
  private readonly lap: number
  /** Each cut is played up to this much slower or faster, so none sounds like the last. */
  private readonly drift: number
  private readonly out: GainNode
  private nextAt = 0
  private level = 0

  constructor(
    mixer: Mixer,
    name: string,
    cut: number,
    lap: number,
    echo = 0,
    drift = 0,
    lowpass?: number
  ) {
    this.mixer = mixer
    this.name = name
    this.cut = cut
    this.lap = lap
    this.drift = drift
    this.out = mixer.ctx.createGain()
    this.out.gain.value = 0
    if (lowpass === undefined) {
      mixer.connect(this.out, 'ambient', echo)
      return
    }
    const tone = mixer.ctx.createBiquadFilter()
    tone.type = 'lowpass'
    tone.frequency.value = lowpass
    this.out.connect(tone)
    mixer.connect(tone, 'ambient', echo)
  }

  public update(bank: SampleBank, rand: Rand, level: number, seconds: number): void {
    const { ctx } = this.mixer
    if (Math.abs(level - this.level) > 0.004) {
      this.level = level
      this.out.gain.setTargetAtTime(level, ctx.currentTime, seconds)
    }
    if (level <= 0.001) return
    if (this.nextAt > ctx.currentTime + A.LOOKAHEAD) return
    const buffer = bank.get(this.name)
    if (!buffer) return
    const at = Math.max(ctx.currentTime + 0.02, this.nextAt)
    const rate = 1 + (rand() - 0.5) * 2 * this.drift
    const length =
      Math.min(this.cut, (buffer.duration - 0.2) / rate) * (1 - rand() * this.drift * 2)
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.playbackRate.value = rate
    const fade = ctx.createGain()
    // Equal-power fades, so the join between two cuts can't be heard as a dip
    const steps = 24
    const rise = Float32Array.from({ length: steps }, (_, i) =>
      Math.sin((i / (steps - 1)) * (Math.PI / 2))
    )
    const fall = Float32Array.from({ length: steps }, (_, i) =>
      Math.cos((i / (steps - 1)) * (Math.PI / 2))
    )
    fade.gain.setValueAtTime(0, at)
    fade.gain.setValueCurveAtTime(rise, at, this.lap)
    fade.gain.setValueCurveAtTime(fall, at + length - this.lap, this.lap)
    source.connect(fade).connect(this.out)
    source.start(at, 0.05 + rand() * Math.max(0, buffer.duration - length * rate - 0.1))
    source.stop(at + length)
    this.nextAt = at + length - this.lap
  }
}

/** Wind: two layers of filtered air that rise and fall in gusts of their own. */
class Wind {
  private readonly mixer: Mixer
  private readonly leafy: { gain: GainNode; tone: BiquadFilterNode }
  private readonly thin: { gain: GainNode; tone: BiquadFilterNode }
  private readonly source: AudioBufferSourceNode
  private started = false
  private nextGust = 0

  constructor(mixer: Mixer) {
    this.mixer = mixer
    const { ctx } = mixer
    this.source = ctx.createBufferSource()
    const layer = (type: BiquadFilterType, frequency: number, q: number) => {
      const tone = ctx.createBiquadFilter()
      tone.type = type
      tone.frequency.value = frequency
      tone.Q.value = q
      const gain = ctx.createGain()
      gain.gain.value = 0
      this.source.connect(tone).connect(gain)
      mixer.connect(gain, 'ambient')
      return { gain, tone }
    }
    this.leafy = layer('lowpass', 420, 0.4)
    this.thin = layer('bandpass', 900, 0.9)
  }

  public update(bank: SampleBank, rand: Rand, level: number, bare: number): number {
    const { ctx } = this.mixer
    if (!this.started) {
      const buffer = bank.get('air:1')
      if (!buffer) return 0
      this.source.buffer = buffer
      this.source.loop = true
      this.source.start()
      this.started = true
    }
    if (ctx.currentTime < this.nextGust) return 0
    const seconds = 2.5 + rand() * 5
    const strength = 0.35 + rand() ** 1.6 * 0.9
    const at = ctx.currentTime
    const slow = seconds / 3
    this.leafy.gain.gain.setTargetAtTime(level * strength * (1 - bare * 0.5) * 0.9, at, slow)
    this.leafy.tone.frequency.setTargetAtTime(260 + 520 * strength, at, slow)
    this.thin.gain.gain.setTargetAtTime(level * strength ** 1.5 * (0.1 + bare * 0.6), at, slow)
    this.thin.tone.frequency.setTargetAtTime(420 + strength * 700 + rand() * 250, at, slow)
    this.nextGust = at + seconds
    return strength
  }
}

/** Something that happens now and then, at random but never bunched up. */
class Chance {
  private nextAt = -1

  /** How many times it is due before `until`, given its average number per minute. */
  public due(now: number, until: number, perMinute: number, rand: Rand): number[] {
    if (perMinute <= 0) {
      this.nextAt = -1
      return []
    }
    const wait = () => (60 / perMinute) * (0.35 + rand() * 1.3)
    if (this.nextAt < now) this.nextAt = now + wait() * rand()
    const times: number[] = []
    while (this.nextAt < until && times.length < 6) {
      times.push(this.nextAt)
      this.nextAt += wait()
    }
    return times
  }
}

export interface AmbientScene {
  habitat: Habitat
  /** Hour of the park's day, 0 to 24. */
  hour: number
  /** 0..1: how close the nearest open water is, and on which side (-1 left, 1 right). */
  waterNear: number
  waterPan: number
}

const EXOTIC = [
  'birds-exotic-1',
  'birds-exotic-2',
  'birds-exotic-3',
  'birds-exotic-4',
  'birds-exotic-5',
]

/** A set of chimes hung in the wind, on notes every mood has. */
const CHIME_NOTES = [74, 76, 78, 81, 83, 86, 88] as const
export const CHIME_SOUNDS: readonly string[] = [
  ...new Set(CHIME_NOTES.map((n) => `glass:${Math.round(n / PITCH_STEP) * PITCH_STEP}`)),
]

/**
 * Ambience
 * The living background: wind, water, birds by day, crickets, frogs and owls by night, drips in
 * caves. Recordings carry what is close and natural; made sounds fill in so no minute repeats.
 */
export class Ambience {
  private readonly mixer: Mixer
  private readonly bank: SampleBank
  private readonly rand: Rand
  private readonly wind: Wind
  private readonly stream: Bed
  private readonly farBirds: Bed
  private readonly crickets: Bed[]
  private readonly calls = new Chance()
  private readonly exotics = new Chance()
  private readonly tits = new Chance()
  private readonly frogs = new Chance()
  private readonly owls = new Chance()
  private readonly drips = new Chance()
  private readonly lava: Bed
  private readonly bubbles = new Chance()
  private readonly crackles = new Chance()
  private readonly chimes = new Chance()
  private readonly creaks = new Chance()

  constructor(mixer: Mixer, bank: SampleBank, rand: Rand) {
    this.mixer = mixer
    this.bank = bank
    this.rand = rand
    this.wind = new Wind(mixer)
    this.stream = new Bed(mixer, 'stream', 9, 1.6, 0, 0.04)
    this.farBirds = new Bed(mixer, 'birds-far', 3.4, 0.9, 0.25, 0.1)
    this.lava = new Bed(mixer, 'air:2', 6, 1.5, 0.1, 0.1, 95)
    this.crickets = [0, 1, 2, 3].map((n) => new Bed(mixer, `cricket:${n}`, 5.6, 0.25, 0.12))
  }

  public update(scene: AmbientScene): void {
    const { mixer, bank, rand } = this
    const { habitat: h, hour } = scene
    const now = mixer.ctx.currentTime
    const until = now + A.LOOKAHEAD
    const birds = birdActivity(hour) * h.birds
    const crickets = cricketActivity(hour) * h.crickets
    const night = cricketActivity(hour)

    this.wind.update(bank, rand, h.wind * (1 - night * 0.3) * A.WIND, h.bare)
    this.stream.update(bank, rand, Math.min(1, h.water + scene.waterNear) * A.WATER, 1.2)
    this.farBirds.update(bank, rand, birds * A.FAR_BIRDS, 5)
    this.crickets.forEach((bed, i) => {
      bed.update(bank, rand, crickets * A.CRICKETS * [1, 0.55, 0.38, 0.24][i], 4)
    })

    // Everything below is somewhere in particular: a side, a distance, its share of echo
    const far = () => {
      const distance = 0.25 + rand() * 0.75
      return {
        bus: 'ambient' as const,
        pan: (rand() - 0.5) * 1.7,
        lowpass: 9500 - distance * 6500,
        echo: 0.2 + distance * 0.55,
        near: 1.15 - distance,
      }
    }
    for (const at of this.calls.due(
      now,
      until,
      birds * (1 - h.exotic * 0.6) * A.BIRD_CALLS,
      rand
    )) {
      const { near, ...place } = far()
      const kind = Math.floor(rand() * 9)
      mixer.play(`birdsong:${kind}`, { ...place, at, gain: near * 0.1, rate: 0.96 + rand() * 0.08 })
    }
    for (const at of this.exotics.due(now, until, birds * h.exotic * A.EXOTIC_CALLS, rand)) {
      const { near, ...place } = far()
      const name = EXOTIC[Math.floor(rand() * EXOTIC.length)]
      const rate = 0.88 + rand() * 0.24
      mixer.play(name, { ...place, at, gain: near * 0.2, rate })
      // Often it calls twice, or another answers from further off
      if (rand() < 0.45) {
        mixer.play(name, {
          ...place,
          at: at + 0.9 + rand() * 1.4,
          gain: near * 0.1,
          rate: rate * (0.97 + rand() * 0.06),
          pan: place.pan * (rand() < 0.5 ? 1 : -1),
        })
      }
    }
    for (const at of this.tits.due(now, until, birds * A.TIT_PHRASES, rand)) {
      const { near, ...place } = far()
      mixer.play('birds-great-tit', { ...place, at, gain: near * 0.12, rate: 0.95 + rand() * 0.1 })
    }
    const wet = Math.max(h.frogs, scene.waterNear)
    for (const at of this.frogs.due(now, until, night * wet * A.FROGS, rand)) {
      const { near, ...place } = far()
      const rate = 0.8 + rand() * 0.4
      const croaks = 1 + Math.floor(rand() * 3)
      for (let i = 0; i < croaks; i++) {
        mixer.play('frog', {
          ...place,
          at: at + i * (0.45 + rand() * 0.15),
          gain: near * 0.19,
          rate,
        })
      }
    }
    for (const at of this.owls.due(now, until, night * h.owls * A.OWLS, rand)) {
      const { near, ...place } = far()
      mixer.play(`owl:${Math.floor(rand() * 2)}`, {
        ...place,
        at,
        gain: 0.03 + near * 0.05,
        lowpass: 1500,
        echo: 0.8,
      })
    }
    for (const at of this.drips.due(now, until, h.drips * A.DRIPS, rand)) {
      const { near, ...place } = far()
      const rate = 1.3 + rand() * 1.5
      mixer.play('plop', { ...place, at, gain: near * 0.14, rate, rateTo: rate * 1.25, echo: 1 })
    }
    this.lava.update(bank, rand, h.lava * A.LAVA, 2)
    for (const at of this.bubbles.due(now, until, h.lava * A.BUBBLES, rand)) {
      // Thick and slow: the drop of water, far down in pitch
      const { near, ...place } = far()
      const rate = 0.28 + rand() * 0.22
      mixer.play('plop', { ...place, at, gain: near * 0.3, rate, rateTo: rate * 1.5, lowpass: 700 })
    }
    for (const at of this.crackles.due(now, until, h.lava * A.CRACKLES, rand)) {
      const { near, ...place } = far()
      mixer.play(`step-${1 + Math.floor(rand() * 4)}`, {
        ...place,
        at,
        offset: 0.02,
        duration: 0.03 + rand() * 0.03,
        fadeOut: 0.02,
        gain: near * 0.07,
        rate: 1.8 + rand(),
        highpass: 1400,
      })
    }
    for (const at of this.chimes.due(now, until, h.chimes * A.CHIMES, rand)) {
      // A gust runs along them: neighbours ring one after another, softer as it passes
      const { near, ...place } = far()
      const from = Math.floor(rand() * CHIME_NOTES.length)
      const way = rand() < 0.5 ? 1 : -1
      const count = 2 + Math.floor(rand() * 4)
      for (let i = 0; i < count; i++) {
        const note = CHIME_NOTES[(from + way * i + CHIME_NOTES.length * 2) % CHIME_NOTES.length]
        mixer.note('glass', note, {
          ...place,
          at: at + i * (0.12 + rand() * 0.16),
          gain: near * 0.07 * (1 - i * 0.13),
          echo: 0.8,
        })
      }
    }
    for (const at of this.creaks.due(now, until, h.ice * A.CREAKS, rand)) {
      const { near, ...place } = far()
      const rate = 0.3 + rand() * 0.15
      mixer.play('door', {
        ...place,
        at,
        duration: 1.4,
        fadeIn: 0.05,
        fadeOut: 0.8,
        gain: near * 0.16,
        rate,
        rateTo: rate * 0.7,
        lowpass: 1100,
        echo: 0.9,
      })
    }
  }
}
