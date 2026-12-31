/**
 * Which creatures build, and what. Nobody is handed a craft: it follows from the body a kind has
 * (hands, six legs, short digging legs, a tail to pat mud with), the land it began in, and a
 * talent that runs in its line. Hunters, creatures with nothing to hold a stick with and those
 * always on the move don't build at all.
 *
 * Plain numbers only: no three.js. Works for any body, so a pet could use it one day too.
 */

import { hashSeed } from '@systems/creatures/genome/random'
import type { RegionId } from '@systems/evolution/layout'
import { type Form, T, type Trait } from '@systems/evolution/traits'

export const CRAFT_IDS = ['weave', 'burrow', 'spire', 'lodge', 'cairn', 'hut'] as const
export type CraftId = (typeof CRAFT_IDS)[number]

/** What the player reads about each craft. */
export const CRAFTS: Readonly<Record<CraftId, { maker: string; home: string; how: string }>> = {
  weave: {
    maker: 'weavers',
    home: 'woven nest',
    how: 'weaves twigs and grass, strand by strand',
  },
  burrow: {
    maker: 'diggers',
    home: 'burrow',
    how: 'digs down and heaps the earth on top',
  },
  spire: {
    maker: 'masons',
    home: 'mud spire',
    how: 'raises towers a mouthful of mud at a time',
  },
  lodge: {
    maker: 'lodge builders',
    home: 'stick lodge',
    how: 'drags branches together and seals them with mud',
  },
  cairn: {
    maker: 'stone stackers',
    home: 'stone den',
    how: 'stacks stones without anything to hold them',
  },
  hut: {
    maker: 'house builders',
    home: 'hut',
    how: 'puts up posts, walls and a roof, in that order',
  },
}

/** What a craft is judged from: any creature's fixed body and its traits as bytes. */
export type Builder = {
  form: Pick<Form, 'bodyPlan' | 'size' | 'limbSets' | 'wings' | 'temperament'>
  traits: ArrayLike<number>
  /** Seed of the founder its line goes back to: talents run in families. */
  line: number
  region: RegionId
}

/** A body has to be at least this good at a craft to take it up. */
const GOOD_ENOUGH = 0.7
/** How much talent can take away from a body's skill, or add to it. */
const TALENT = [0.68, 1.18] as const

const SIZES = ['tiny', 'small', 'medium', 'large', 'huge']
const unit = (...seeds: number[]) => hashSeed(...seeds) / 4294967296

/** How clever a creature is: a big head, and eyes to go with it. */
export function witsOf(traits: ArrayLike<number>): number {
  return (traits[T.head] * 0.65 + traits[T.eye] * 0.35) / 255
}

/** 0 to about 1: how well a body can do each craft, before talent. */
function skills({ form, traits, region }: Builder): Record<CraftId, number> {
  const at = (trait: Trait) => traits[T[trait]] / 255
  const size = SIZES.indexOf(form.size)
  const arms = form.limbSets.some((set) => set.type === 'arm')
  const four = form.bodyPlan === 'quadruped'
  const two = form.bodyPlan === 'biped' || form.bodyPlan === 'winged_biped'
  const by = (table: Partial<Record<RegionId, number>>) => table[region] ?? 0
  return {
    weave:
      form.wings.pairs > 0 && size <= 2
        ? 1
        : (two && size <= 1 ? 0.8 : four && size === 0 ? 0.72 : 0) + by({ wood: 0.1, plain: 0.05 }),
    burrow:
      four && size <= 2
        ? 0.68 + 0.5 * (at('head') - 0.5) + 0.75 * (0.5 - at('limb')) + 0.35 * (0.5 - at('size'))
        : 0,
    spire: form.bodyPlan === 'hexapod' ? 0.95 - 1.6 * Math.max(0, at('limb') - 0.6) : 0,
    lodge:
      four && size >= 1 && size <= 3
        ? 0.45 * at('tail') +
          0.5 * at('head') +
          0.35 * (0.6 - at('limb')) +
          by({ fen: 0.3, wood: 0.22, frost: 0.05 })
        : 0,
    cairn:
      size >= 2 && (four || two)
        ? 0.55 * at('size') +
          0.3 * at('head') +
          (at('horns') > 0.6 ? 0.15 : 0) +
          by({ frost: 0.25, plain: 0.05 })
        : 0,
    hut: two && arms ? 0.35 + 0.85 * witsOf(traits) - (size === 0 ? 0.15 : 0) : 0,
  }
}

/** What a kind builds, or null if it doesn't. The same body, line and land always agree. */
export function craftOf(builder: Builder): CraftId | null {
  const { form, line } = builder
  if (form.temperament === 'aggressive') return null
  if (form.limbSets.length === 0 && form.wings.pairs === 0) return null
  const skill = skills(builder)
  let best: CraftId | null = null
  let most = GOOD_ENOUGH
  CRAFT_IDS.forEach((id, i) => {
    const [low, high] = TALENT
    const score = skill[id] * (low + (high - low) * unit(line, i, 0x6e6573))
    if (score > most) {
      most = score
      best = id
    }
  })
  return best
}

/** How a kind goes about its craft, each 0 to 1. It drifts as the kind does. */
export type Style = {
  /** How big the builder is, and so its doors and rooms. */
  scale: number
  tall: number
  twist: number
  /** Tidy work, or whatever came to hand. */
  neat: number
  /** How much of its own colour it puts on things. */
  trim: number
  /** Up off the ground. */
  perch: number
  /** The family's own way of doing things, the same for a whole line. */
  clan: number
}

/** Why build higher: wet feet in the fen, boughs to hang from in the wood. */
const OFF_THE_GROUND: Readonly<Record<RegionId, number>> = {
  crossing: 0,
  frost: 0,
  plain: 0,
  fen: 0.4,
  wood: 0.25,
}

/** Half from the family, half from the body, so cousins build alike and strangers don't. */
export function styleOf({ form, traits, line, region }: Builder): Style {
  const at = (trait: Trait) => traits[T[trait]] / 255
  const family = (i: number) => unit(line, i, 0x7374)
  const mix = (i: number, body: number) => Math.min(1, Math.max(0, family(i) * 0.5 + body * 0.5))
  const light = form.wings.pairs > 0 || form.size === 'tiny'
  return {
    scale: at('size'),
    tall: mix(1, 0.7 * (1 - at('girth')) + 0.3 * at('limb')),
    twist: mix(2, at('tail')),
    neat: mix(3, 0.6 * at('eye') + 0.4 * at('head')),
    trim: mix(4, 0.5 * at('marking') + 0.5 * at('saturation')),
    perch: Math.min(1, (light ? 0.45 : 0) + OFF_THE_GROUND[region] + 0.3 * family(5)),
    clan: family(6),
  }
}
