import type { SoundEffect } from '../types'
import type { Rand } from './dsp'
import type { Mixer, PlayOptions } from './Mixer'
import { PITCH_STEP } from './made-sounds'

/**
 * Short sounds for things the player does and for good and bad news.
 * Hands and objects are recordings; anything with notes uses the music's own instruments and its
 * seven notes, so a sting always fits whatever is playing.
 */

interface Kit {
  /** Play a recording or a made sound. */
  hit(sound: string, options?: Partial<PlayOptions>): void
  /** Play notes one after another: [midi, seconds from now]. */
  tune(
    kind: string,
    notes: ReadonlyArray<readonly [number, number]>,
    gain: number,
    echo?: number
  ): void
  rand: Rand
}

const vary = (rand: Rand, by: number): number => 1 + (rand() - 0.5) * 2 * by

const EFFECTS: Readonly<Record<SoundEffect, (kit: Kit) => void>> = {
  // Menus: a fingertip on wood
  ui_click: ({ hit, rand }) =>
    hit('marimba:75', { rate: 1.5 * vary(rand, 0.03), gain: 0.16, duration: 0.09, fadeOut: 0.05 }),
  ui_hover: ({ hit, rand }) =>
    hit('marimba:75', { rate: 2 * vary(rand, 0.02), gain: 0.05, duration: 0.05, fadeOut: 0.03 }),
  panel_open: ({ hit }) => {
    hit('air:3', {
      rate: 1,
      rateTo: 1.6,
      offset: 1,
      duration: 0.2,
      fadeIn: 0.07,
      fadeOut: 0.12,
      gain: 0.3,
      highpass: 700,
      lowpass: 4200,
    })
    hit('marimba:63', { gain: 0.1, at: 0.05 })
  },
  panel_close: ({ hit }) => {
    hit('air:3', {
      rate: 1.5,
      rateTo: 0.9,
      offset: 2,
      duration: 0.16,
      fadeIn: 0.03,
      fadeOut: 0.12,
      gain: 0.24,
      highpass: 600,
      lowpass: 3200,
    })
    hit('marimba:57', { gain: 0.08, at: 0.03 })
  },
  refuse: ({ tune }) =>
    tune(
      'marimba',
      [
        [55, 0],
        [50, 0.11],
      ],
      0.24,
      0.1
    ),
  notice: ({ tune }) => tune('kalimba', [[81, 0]], 0.13, 0.3),

  // The camera
  camera_shutter: ({ hit, rand }) => hit('shutter', { gain: 0.54, rate: vary(rand, 0.03) }),
  photo_score: ({ tune }) =>
    tune(
      'kalimba',
      [
        [78, 0.12],
        [81, 0.21],
        [86, 0.3],
      ],
      0.208,
      0.4
    ),

  // Feet and hands
  step_grass: ({ hit, rand }) =>
    hit(`step-${1 + Math.floor(rand() * 4)}`, {
      gain: 0.12,
      rate: 0.74 * vary(rand, 0.09),
      lowpass: 1500,
    }),
  step_gravel: ({ hit, rand }) =>
    hit(`step-${1 + Math.floor(rand() * 4)}`, {
      gain: 0.15,
      rate: vary(rand, 0.08),
      lowpass: 5200,
    }),
  jump: ({ hit }) => hit('step-3', { gain: 0.16, rate: 0.85, lowpass: 2400 }),
  land: ({ hit }) => {
    hit('step-4', { gain: 0.24, rate: 0.62, lowpass: 1300 })
    hit('tom', { gain: 0.1, rate: 0.8, duration: 0.2, fadeOut: 0.15 })
  },

  // Building
  build_place: ({ hit, rand }) => {
    hit('marimba:48', { gain: 0.3, rate: vary(rand, 0.06) })
    hit('step-1', { gain: 0.3, rate: 0.7, lowpass: 2600 })
  },
  build_remove: ({ hit, rand }) => {
    hit('step-3', { gain: 0.36, rate: 0.8 * vary(rand, 0.08) })
    hit('step-2', { gain: 0.26, rate: 0.66, at: 0.09, lowpass: 3000 })
  },

  // Money
  coins: ({ hit, rand }) => {
    hit('coin-2', { gain: 0.3, rate: 1.05 * vary(rand, 0.05), duration: 0.4, fadeOut: 0.2 })
    hit('coin-1', { gain: 0.26, at: 0.07, rate: vary(rand, 0.06), duration: 0.8, fadeOut: 0.5 })
  },
  sale: ({ hit }) => {
    hit('till', { gain: 0.4 })
    hit('coin-1', { gain: 0.26, at: 0.35 })
  },

  // Creatures and good news
  eat: ({ hit, rand }) => {
    for (let i = 0; i < 3; i++) {
      hit('step-2', { gain: 0.16, at: i * 0.17, rate: 1.35 * vary(rand, 0.12), lowpass: 3600 })
    }
  },
  crate: ({ hit, tune }) => {
    hit('door', { gain: 0.34, rate: 1.1 })
    hit('marimba:45', { gain: 0.3, at: 0.28 })
    tune(
      'kalimba',
      [
        [74, 0.5],
        [81, 0.62],
      ],
      0.22,
      0.4
    )
  },
  trust: ({ tune }) =>
    tune(
      'kalimba',
      [
        [74, 0],
        [76, 0.1],
        [81, 0.2],
      ],
      0.192,
      0.45
    ),
  egg: ({ tune }) =>
    tune(
      'glass',
      [
        [78, 0],
        [83, 0.18],
      ],
      0.144,
      0.6
    ),
  hatch: ({ hit, tune }) => {
    // The shell gives, something stirs, and the tune climbs out after it
    for (const [at, rate] of [
      [0, 1.7],
      [0.16, 2],
      [0.27, 1.8],
    ] as const)
      hit('step-1', { gain: 0.198, at, rate })
    hit('plop', { gain: 0.198, at: 0.42, rate: 1.2 })
    tune(
      'kalimba',
      [
        [69, 0.6],
        [74, 0.74],
        [78, 0.88],
        [81, 1.02],
        [86, 1.22],
      ],
      0.185,
      0.5
    )
    tune(
      'glass',
      [
        [74, 1.22],
        [78, 1.24],
      ],
      0.092,
      0.7
    )
  },
  discovery: ({ hit, tune }) => {
    tune(
      'glass',
      [
        [74, 0],
        [81, 0.16],
        [85, 0.32],
        [90, 0.5],
      ],
      0.124,
      0.8
    )
    tune(
      'strings',
      [
        [62, 0.1],
        [69, 0.1],
      ],
      0.074,
      0.6
    )
    hit('bell', { gain: 0.031, at: 0.5, rate: 0.84, echo: 0.7 })
  },
  milestone: ({ hit, tune }) => {
    tune(
      'pluck',
      [
        [50, 0],
        [57, 0.07],
        [62, 0.14],
        [66, 0.21],
        [69, 0.28],
        [74, 0.35],
      ],
      0.218,
      0.5
    )
    tune(
      'flute',
      [
        [74, 0.5],
        [78, 0.85],
        [81, 1.2],
      ],
      0.083,
      0.7
    )
    tune(
      'glass',
      [
        [86, 1.2],
        [90, 1.32],
      ],
      0.102,
      0.8
    )
    hit('tom', { gain: 0.192, rate: 0.8, echo: 0.6 })
  },
  contract: ({ hit, tune }) => {
    hit('till', { gain: 0.208 })
    tune(
      'kalimba',
      [
        [74, 0.3],
        [78, 0.4],
        [81, 0.5],
      ],
      0.208,
      0.4
    )
  },
  travel: ({ hit, tune }) => {
    hit('air:3', {
      rate: 0.6,
      rateTo: 1.5,
      duration: 2.2,
      fadeIn: 1.1,
      fadeOut: 1,
      gain: 0.25,
      lowpass: 1600,
      echo: 0.6,
    })
    tune(
      'glass',
      [
        [69, 0.5],
        [74, 0.8],
        [81, 1.1],
      ],
      0.07,
      0.9
    )
  },

  // The shop: the bell over the counter, a hummed hello, and paper round what was bought
  shop_bell: ({ hit, rand }) => {
    hit('bell', { gain: 0.14, rate: 1.32 * vary(rand, 0.02), echo: 0.3 })
    hit('bell', { gain: 0.09, at: 0.16, rate: 1.48 * vary(rand, 0.02), echo: 0.3 })
  },
  greet: ({ hit, rand }) => {
    // Two or three rising syllables behind closed lips, once the bell has rung
    const count = rand() < 0.5 ? 2 : 3
    for (let i = 0; i < count; i++) {
      const rate = (0.72 + i * 0.09) * vary(rand, 0.03)
      hit('voices:63', {
        gain: 0.2,
        at: 0.55 + i * 0.21,
        offset: 0.4 + i * 0.5,
        rate: rate * 0.94,
        rateTo: rate * 1.05,
        duration: 0.24,
        fadeIn: 0.05,
        fadeOut: 0.12,
        lowpass: 900,
      })
    }
  },
  buy: ({ hit, rand }) => {
    hit('coin-2', { gain: 0.24, rate: vary(rand, 0.05), duration: 0.4, fadeOut: 0.2 })
    hit('step-2', { gain: 0.16, at: 0.16, rate: 1.6, lowpass: 5200 })
    hit('till', { gain: 0.16, at: 0.24 })
  },

  // The globe: light gathering, a point of light touched, and setting off
  globe_open: ({ tune }) =>
    tune(
      'glass',
      [
        [62, 0],
        [69, 0.12],
        [76, 0.24],
        [81, 0.36],
      ],
      0.07,
      0.8
    ),
  globe_choose: ({ tune, rand }) => tune('glass', [[rand() < 0.5 ? 78 : 81, 0]], 0.1, 0.7),
  globe_leave: ({ hit, tune }) => {
    hit('air:3', {
      rate: 0.5,
      rateTo: 2.2,
      duration: 1.3,
      fadeIn: 1.1,
      fadeOut: 0.18,
      gain: 0.24,
      lowpass: 2600,
      echo: 0.7,
    })
    tune(
      'glass',
      [
        [62, 0],
        [66, 0.22],
        [69, 0.42],
        [74, 0.6],
        [78, 0.76],
        [81, 0.9],
      ],
      0.07,
      0.8
    )
  },

  nightfall: ({ tune }) =>
    tune(
      'glass',
      [
        [78, 0],
        [74, 0.4],
        [71, 0.8],
      ],
      0.081,
      0.9
    ),
  dawn: ({ tune }) =>
    tune(
      'kalimba',
      [
        [69, 0],
        [74, 0.25],
        [76, 0.5],
        [81, 0.75],
      ],
      0.17,
      0.6
    ),
}

export const EFFECT_NAMES = Object.keys(EFFECTS) as SoundEffect[]

/** Play an effect. `volume` scales it; `at` and gains inside a recipe are relative to now. */
export function playEffect(mixer: Mixer, name: SoundEffect, volume: number, rand: Rand): void {
  const now = mixer.ctx.currentTime
  const hit: Kit['hit'] = (sound, o = {}) => {
    mixer.play(sound, {
      echo: 0.08,
      ...o,
      bus: 'effects',
      gain: (o.gain ?? 1) * volume,
      at: now + (o.at ?? 0),
    })
  }
  const tune: Kit['tune'] = (kind, notes, gain, echo = 0.3) => {
    for (const [midi, at] of notes) {
      const swell = kind === 'strings' ? { duration: 2, fadeIn: 0.5, fadeOut: 1.2 } : {}
      const breath = kind === 'flute' ? { duration: 0.75, fadeOut: 0.3 } : {}
      mixer.note(kind, midi, {
        bus: 'effects',
        at: now + at,
        gain: gain * volume,
        echo,
        ...swell,
        ...breath,
      })
    }
  }
  EFFECTS[name]({ hit, tune, rand })
}

/** What each effect needs, found by playing it to a stand-in, so all of it can load in advance. */
export function soundsInEffects(names: readonly SoundEffect[] = EFFECT_NAMES): string[] {
  const needed = new Set<string>()
  const steps = [0, 0.3, 0.6, 0.9]
  for (const name of names) {
    for (const roll of steps) {
      EFFECTS[name]({
        hit: (sound) => needed.add(sound),
        tune: (kind, notes) => {
          for (const [midi] of notes) {
            needed.add(`${kind}:${Math.round(midi / PITCH_STEP) * PITCH_STEP}`)
          }
        },
        rand: () => roll,
      })
    }
  }
  return [...needed]
}
