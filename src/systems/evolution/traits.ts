/**
 * What a Kinlands creature inherits: a short row of numbers, one byte each. Most of them show on
 * the body straight away (`expressGenome`). Those that change the build of the body, like fur or
 * horns, only show once a whole camp has moved past a threshold and becomes a new kind
 * (`nextForm`), so within one kind creatures differ in proportions and colour, as they do
 * everywhere else in the game.
 */

import { EVOLUTION } from '@core/constants/evolution-config'
import { ARCHETYPE_THEMES } from '@systems/creatures/genome/archetype-themes'
import { BODY_PLANS } from '@systems/creatures/genome/body-plans'
import { computeSpeciesId } from '@systems/creatures/genome/genome'
import { createSeededRandom, hashSeed, lerp, pickWeighted } from '@systems/creatures/genome/random'
import {
  type Genome,
  PART_FAMILIES,
  type PaletteScheme,
  type PartFamily,
} from '@systems/creatures/genome/types'

export const TRAITS = [
  'girth',
  'length',
  'head',
  'eye',
  'limb',
  'tail',
  'wing',
  'size',
  'build',
  'hue',
  'saturation',
  'lightness',
  'marking',
  'fur',
  'armour',
  'horns',
  'ears',
  'flight',
  'bite',
] as const

export type Trait = (typeof TRAITS)[number]
export type Traits = Uint8Array

export const T = Object.fromEntries(TRAITS.map((name, i) => [name, i])) as Record<Trait, number>

/** The parts of a body that are the same for every member of a kind. */
export type Form = Omit<
  Genome,
  'version' | 'seed' | 'speciesId' | 'genes' | 'palette' | 'partSeeds' | 'rarity'
>

const SIZES = ['tiny', 'small', 'medium', 'large', 'huge'] as const
const SIZE_STEPS = [0.14, 0.38, 0.64, 0.86]
/** Builds from slight to heavy. */
const BUILDS = ['lanky', 'sleek', 'compact', 'muscular', 'chubby', 'bulky'] as const

/** Coat lightness from the darkest to the palest a Kinlands creature can be. */
export const EVOLVED_LIGHTNESS = [0.26, 0.86] as const
const SATURATION = [0.08, 0.8] as const

export const toByte = (share: number) => Math.round(Math.min(1, Math.max(0, share)) * 255)
export const toShare = (byte: number) => byte / 255

/** How far apart two hues are, 0 to 0.5. */
export function hueGap(a: number, b: number): number {
  const d = Math.abs(a - b) % 1
  return d > 0.5 ? 1 - d : d
}

/** The traits a wild creature would have had here, read off its genome. */
export function readTraits(genome: Genome): Traits {
  const { genes, palette } = genome
  const share: Record<Trait, number> = {
    girth: genes.girth,
    length: genes.length,
    head: genes.head,
    eye: genes.eye,
    limb: genes.limb,
    tail: genes.tail,
    wing: genes.wing,
    size: [0.07, 0.26, 0.5, 0.75, 0.93][SIZES.indexOf(genome.size)],
    build: (BUILDS.indexOf(genome.bodyType) + 0.5) / BUILDS.length,
    hue: palette.baseHue,
    saturation: (palette.saturation - SATURATION[0]) / (SATURATION[1] - SATURATION[0]),
    lightness:
      (palette.lightness - EVOLVED_LIGHTNESS[0]) / (EVOLVED_LIGHTNESS[1] - EVOLVED_LIGHTNESS[0]),
    marking: genome.pattern === 'solid' ? 0.25 : 0.6,
    fur: genome.furTufts ? 0.7 : 0.35,
    armour: genome.scales ? 0.7 : 0.3,
    horns: genome.horns.count > 0 ? 0.7 : 0.3,
    ears: genome.ears.count > 0 ? 0.65 : 0.3,
    flight: genome.wings.pairs > 0 ? 0.8 : 0.2,
    bite: genome.temperament === 'aggressive' ? 0.7 : 0.25,
  }
  return Uint8Array.from(TRAITS, (name) => toByte(share[name]))
}

export function formOf(genome: Genome): Form {
  const { version, seed, speciesId, genes, palette, partSeeds, rarity, ...form } =
    structuredClone(genome)
  return form
}

/** A child of two parents: each trait mostly from one of them, with a small change. */
export function inherit(a: Traits, b: Traits, rand: () => number): Traits {
  const { BLEND, NOISE, LEAP_CHANCE, LEAP } = EVOLUTION.INHERIT
  const child = new Uint8Array(TRAITS.length)
  for (let i = 0; i < child.length; i++) {
    const [from, toward] = rand() < 0.5 ? [a[i], b[i]] : [b[i], a[i]]
    let gap = toward - from
    if (i === T.hue) gap = ((((gap + 128) % 256) + 256) % 256) - 128
    // Three rolls make the change bell-shaped: mostly tiny
    const nudge = (rand() + rand() + rand() - 1.5) * 2 * NOISE * 255
    const value = from + gap * rand() * BLEND + nudge
    child[i] = i === T.hue ? wrapByte(value) : clampByte(value)
  }
  if (rand() < LEAP_CHANCE) {
    const i = Math.floor(rand() * child.length)
    const value = child[i] + (rand() - 0.5) * 2 * LEAP * 255
    child[i] = i === T.hue ? wrapByte(value) : clampByte(value)
  }
  return child
}

const clampByte = (v: number) => Math.round(Math.min(255, Math.max(0, v)))
const wrapByte = (v: number) => ((Math.round(v) % 256) + 256) % 256

/** The average of a group, hue taken round the colour wheel. In shares, not bytes. */
export function averageTraits(group: readonly Traits[]): Float64Array {
  const mean = new Float64Array(TRAITS.length)
  if (group.length === 0) return mean
  let x = 0
  let y = 0
  for (const traits of group) {
    for (let i = 0; i < mean.length; i++) mean[i] += traits[i]
    const angle = (traits[T.hue] / 256) * Math.PI * 2
    x += Math.cos(angle)
    y += Math.sin(angle)
  }
  for (let i = 0; i < mean.length; i++) mean[i] /= group.length * 255
  mean[T.hue] = (((Math.atan2(y, x) / (Math.PI * 2)) % 1) + 1) % 1
  return mean
}

/** Which step of a ladder a value stands on; it only leaves the current one by a clear margin. */
function step(value: number, limits: readonly number[], current: number, margin: number): number {
  let at = current
  while (at < limits.length && value > limits[at] + margin) at++
  while (at > 0 && value < limits[at - 1] - margin) at--
  return at
}

/**
 * The body a camp's average now calls for. Returns the form it already has (the same object)
 * when nothing has moved far enough. `seed` picks the style of any part that is new.
 */
export function nextForm(form: Form, mean: ArrayLike<number>, seed: number): Form {
  const { MARGIN } = EVOLUTION.KIND
  const rand = createSeededRandom(seed)
  const next: Form = structuredClone(form)
  let changed = false
  const past = (trait: Trait, limit: number, has: boolean) =>
    has ? mean[T[trait]] > limit - MARGIN : mean[T[trait]] > limit + MARGIN

  changed = changePlan(next, mean) || changed
  const plan = BODY_PLANS[next.bodyPlan]
  const theme = ARCHETYPE_THEMES[next.archetype]

  const size = SIZES[step(mean[T.size], SIZE_STEPS, SIZES.indexOf(next.size), MARGIN)]
  if (size !== next.size) {
    next.size = size
    changed = true
  }

  const builds = BUILDS.filter((build) => plan.bodyTypes.some(([type]) => type === build))
  const limits = builds.slice(1).map((_, i) => (i + 1) / builds.length)
  const at = Math.max(0, builds.indexOf(next.bodyType as (typeof BUILDS)[number]))
  const build = builds[step(mean[T.build], limits, at, MARGIN)]
  if (build !== next.bodyType) {
    next.bodyType = build
    changed = true
  }

  const marked = past('marking', 0.42, next.pattern !== 'solid')
  if (marked !== (next.pattern !== 'solid')) {
    const patterns = theme.patterns.filter(([pattern]) => pattern !== 'solid')
    next.pattern = marked ? pickWeighted(rand, patterns) : 'solid'
    changed = true
  }

  if (theme.furChance > 0) {
    const fur = past('fur', 0.58, next.furTufts)
    if (fur !== next.furTufts) {
      next.furTufts = fur
      changed = true
    }
  }
  const scales = theme.scaleChance > 0 && past('armour', 0.55, next.scales) && !next.furTufts
  if (scales !== next.scales) {
    next.scales = scales
    changed = true
  }
  const spines = past('armour', 0.76, next.spines.count > 0)
  if (spines !== next.spines.count > 0) {
    next.spines = spines ? { count: 7, type: 'back' } : { count: 0, type: 'none' }
    changed = true
  }

  if (next.head.present) {
    const horns = past('horns', 0.6, next.horns.count > 0)
    if (horns !== next.horns.count > 0) {
      next.horns = horns
        ? { count: 2, type: pickWeighted(rand, theme.hornTypes) }
        : { count: 0, type: 'none' }
      changed = true
    }
    const ears = past('ears', 0.45, next.ears.count > 0)
    const earTypes = theme.earTypes.filter(([type]) => type !== 'none')
    if (ears !== next.ears.count > 0 && (!ears || earTypes.length > 0)) {
      next.ears = ears
        ? { count: 2, type: pickWeighted(rand, earTypes) }
        : { count: 0, type: 'none' }
      changed = true
    }
    if (next.horns.count > 0) next.antennae.count = 0
  }

  if (plan.wingChance > 0 && plan.wingChance < 1) {
    const wings = past('flight', 0.72, next.wings.pairs > 0)
    if (wings !== next.wings.pairs > 0) {
      next.wings = { pairs: wings ? 1 : 0, type: pickWeighted(rand, theme.wingTypes) }
      changed = true
    }
  }

  const hunter = past('bite', EVOLUTION.HUNT.HUNTER, next.temperament === 'aggressive')
  if (hunter !== (next.temperament === 'aggressive')) {
    next.temperament = hunter ? 'aggressive' : pickWeighted(rand, theme.temperaments)
    if (!hunter && next.temperament === 'aggressive') next.temperament = 'curious'
    changed = true
  }

  return changed ? tidyForm(next) : form
}

/**
 * Take off whatever the rules for bodies don't allow together (see `validateGenome`), so that no
 * change, and no old save, leaves a kind that can't be grown.
 */
export function tidyForm(form: Form): Form {
  const plan = BODY_PLANS[form.bodyPlan]
  const next = structuredClone(form)
  if (!plan.archetypes[next.archetype]) {
    const allowed = Object.keys(plan.archetypes) as Form['archetype'][]
    next.archetype = allowed[0]
  }
  if (!plan.torso.some(([shape]) => shape === next.torsoShape)) next.torsoShape = plan.torso[0][0]
  next.locomotion = plan.locomotion
  next.limbSets = next.limbSets.filter((set) =>
    plan.limbs.some((r) => r.layout === set.layout && r.type.some(([type]) => type === set.type))
  )
  if (plan.wingChance === 0) next.wings.pairs = 0
  if (plan.tailChance === 0) next.tails.count = 0
  if (!next.head.present) {
    next.head.eyeCount = 0
    next.horns.count = 0
    next.ears.count = 0
    next.antennae.count = 0
  }
  if (next.horns.count > 0) next.antennae.count = 0
  if (next.spines.type === 'tail' && next.tails.count === 0) next.spines.type = 'none'
  if (next.spines.type === 'none') next.spines.count = 0
  return next
}

/** The great leaps: a body that no longer uses its legs loses them; one that lives on the wing flies. */
function changePlan(form: Form, mean: ArrayLike<number>): boolean {
  const walks = form.bodyPlan === 'quadruped' || form.bodyPlan === 'biped'
  // Creatures of the air or of crystal keep their legs: no serpent is made of either
  const allowed = BODY_PLANS.serpent.archetypes[form.archetype] !== undefined
  if (walks && allowed && mean[T.limb] < 0.12 && mean[T.length] > 0.68) {
    form.bodyPlan = 'serpent'
    form.locomotion = 'slither'
    form.torsoShape = 'segmented'
    form.limbSets = []
    form.tails.count = 0
    form.bodyType = 'muscular'
    return true
  }
  return false
}

const SPLIT_SEEDS: ReadonlySet<PartFamily> = new Set(['surface', 'motion', 'placement', 'behavior'])

/** The full genome of one creature: its kind's body with its own proportions and colour. */
export function expressGenome(
  form: Form,
  kindSeed: number,
  accents: { scheme: PaletteScheme; accent: number; pattern: number },
  traits: ArrayLike<number>,
  seed: number,
  rarity: number
): Genome {
  const at = (trait: Trait) => traits[T[trait]] / 255
  const wrap = (hue: number) => ((hue % 1) + 1) % 1
  const partSeeds = {} as Record<PartFamily, number>
  PART_FAMILIES.forEach((family, i) => {
    // Kin share the make of their bodies; markings and habits are each one's own
    partSeeds[family] = hashSeed(SPLIT_SEEDS.has(family) ? seed : kindSeed, i + 1)
  })
  const genome: Genome = {
    version: 1,
    seed: seed >>> 0,
    speciesId: 0,
    ...structuredClone(form),
    rarity,
    genes: {
      girth: at('girth'),
      length: at('length'),
      head: at('head'),
      eye: at('eye'),
      limb: at('limb'),
      tail: at('tail'),
      wing: at('wing'),
      glow: Math.max(0, (rarity - 0.75) / 0.25),
    },
    palette: {
      scheme: accents.scheme,
      baseHue: traits[T.hue] / 256,
      accentHue: wrap(traits[T.hue] / 256 + accents.accent),
      patternHue: wrap(traits[T.hue] / 256 + accents.pattern),
      saturation: lerp(SATURATION[0], SATURATION[1], at('saturation')),
      lightness: lerp(EVOLVED_LIGHTNESS[0], EVOLVED_LIGHTNESS[1], at('lightness')),
    },
    partSeeds,
  }
  genome.speciesId = computeSpeciesId(genome)
  return genome
}
