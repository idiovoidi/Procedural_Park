/**
 * Plain words for what evolution did: how a kind differs from the one it came from, and why
 * that helps where it lives.
 */

import type { Kind } from './Evolution'
import type { RegionId } from './layout'
import { REGIONS, type Want } from './regions'
import { type Form, T, type Trait } from './traits'

export type Change = {
  /** What is different, like "longer legs". */
  what: string
  /** Why it helps here, if the place asked for it. */
  why: string | null
  /** How much it stands out, for picking the few worth showing. */
  weight: number
}

/** What more of a trait looks like, and less of it. */
const DRIFTS: Partial<Record<Trait, readonly [string, string]>> = {
  girth: ['rounder body', 'slimmer body'],
  length: ['longer body', 'shorter body'],
  head: ['bigger head', 'smaller head'],
  eye: ['bigger eyes', 'smaller eyes'],
  limb: ['longer legs', 'shorter legs'],
  tail: ['longer tail', 'shorter tail'],
  lightness: ['paler coat', 'darker coat'],
  saturation: ['brighter coat', 'greyer coat'],
}
/** A trait has to move this far before anyone would notice. */
const NOTICEABLE = 0.13

const SIZES = ['tiny', 'small', 'medium', 'large', 'huge']
const BUILDS = ['lanky', 'sleek', 'compact', 'muscular', 'chubby', 'bulky']
const HUES: ReadonlyArray<readonly [number, string]> = [
  [0.04, 'red'],
  [0.1, 'orange'],
  [0.17, 'golden'],
  [0.27, 'moss green'],
  [0.4, 'green'],
  [0.5, 'teal'],
  [0.68, 'blue'],
  [0.8, 'violet'],
  [0.94, 'pink'],
  [1, 'red'],
]

export function hueName(hue: number): string {
  const at = ((hue % 1) + 1) % 1
  return (HUES.find(([limit]) => at <= limit) ?? HUES[0])[1]
}

/** How `to` differs from `from`, the most striking change first. */
export function changesBetween(
  from: Pick<Kind, 'form' | 'look'>,
  to: Pick<Kind, 'form' | 'look'>,
  region: RegionId
): Change[] {
  const wants = [...REGIONS[region].climate, ...REGIONS[region].livings.flatMap((l) => l.wants)]
  const changes: Change[] = []
  const add = (what: string, weight: number, trait: Trait, now: number) => {
    changes.push({ what, weight, why: reason(wants, trait, to.look[T[trait]] / 255, now) })
  }
  const a = from.form
  const b = to.form
  const was = (trait: Trait) => from.look[T[trait]] / 255

  if (a.bodyPlan !== b.bodyPlan) add('no more legs', 3, 'limb', was('limb'))
  const size = SIZES.indexOf(b.size) - SIZES.indexOf(a.size)
  if (size !== 0)
    add(size > 0 ? 'much bigger' : 'much smaller', 1 + Math.abs(size) * 0.5, 'size', was('size'))
  const build = BUILDS.indexOf(b.bodyType) - BUILDS.indexOf(a.bodyType)
  if (build !== 0)
    add(
      build > 0 ? 'heavier build' : 'lighter build',
      0.5 + Math.abs(build) * 0.3,
      'build',
      was('build')
    )
  gained(add, was, a, b)
  if (hueName(was('hue')) !== hueName(to.look[T.hue] / 255)) {
    add(`${hueName(to.look[T.hue] / 255)} coat`, 1.1, 'hue', was('hue'))
  }
  for (const [trait, [more, less]] of Object.entries(DRIFTS) as Array<[Trait, [string, string]]>) {
    if (trait === 'limb' && b.limbSets.length === 0) continue
    const move = (to.look[T[trait]] - from.look[T[trait]]) / 255
    if (Math.abs(move) > NOTICEABLE)
      add(move > 0 ? more : less, Math.abs(move) * 2.6, trait, was(trait))
  }
  return changes.sort((x, y) => y.weight - x.weight)
}

function gained(
  add: (what: string, weight: number, trait: Trait, was: number) => void,
  was: (trait: Trait) => number,
  a: Form,
  b: Form
): void {
  const parts: ReadonlyArray<readonly [boolean, boolean, string, string, Trait, number]> = [
    [a.furTufts, b.furTufts, 'a shaggy coat', 'no more shaggy coat', 'fur', 1.3],
    [a.scales, b.scales, 'scales', 'no more scales', 'armour', 1.2],
    [a.spines.count > 0, b.spines.count > 0, 'a spiny back', 'no more spines', 'armour', 1.1],
    [a.horns.count > 0, b.horns.count > 0, 'horns', 'no more horns', 'horns', 1.4],
    [a.ears.count > 0, b.ears.count > 0, 'big ears', 'hidden ears', 'ears', 0.8],
    [a.wings.pairs > 0, b.wings.pairs > 0, 'wings', 'no more wings', 'flight', 2],
    [a.pattern !== 'solid', b.pattern !== 'solid', 'a marked coat', 'a plain coat', 'marking', 0.9],
    [
      a.temperament === 'aggressive',
      b.temperament === 'aggressive',
      'a hunter now',
      'no longer a hunter',
      'bite',
      1.8,
    ],
  ]
  for (const [before, after, gain, loss, trait, weight] of parts) {
    if (before !== after) add(after ? gain : loss, weight, trait, was(trait))
  }
}

/** The place's own reason, if the trait has moved toward what the place asks for. */
function reason(wants: readonly Want[], trait: Trait, now: number, before: number): string | null {
  let best: Want | null = null
  for (const want of wants) {
    if (want.trait !== trait) continue
    const gap = (value: number) => {
      const d = Math.abs(value - want.best)
      return trait === 'hue' && d > 0.5 ? 1 - d : d
    }
    if (gap(now) < gap(before) && (!best || gap(now) < Math.abs(now - best.best))) best = want
  }
  return best?.why ?? null
}
