/**
 * Which relief a creature wears: the texture of its skin and the shells that grow from it.
 * Armour follows the build: hoops on compact bodies, a domed carapace on heavy ones, rows of
 * keeled plates on the rest. Insects always have a shell; the stocky and the armoured ones
 * are beetles with wing cases, the others have an abdomen of overlapping rings.
 */

import type { Blueprint } from './blueprint'
import { mixColour } from './head'
import { Relief, type ReliefPlan, type ShellPatch, type SkinRelief } from './relief'
import type { ShellLook } from './sculpt'
import { add, clamp, scale, smoothstep, type V3 } from './vec'

const PLAIN: Omit<ShellPatch, 'from' | 'to' | 'cover'> = {
  thick: 0.02,
  dome: 0,
  band: 0,
  across: 0,
  hex: false,
  lap: 0,
  keel: 0,
  groove: 0,
  rings: 0,
  ribs: 0,
  seam: false,
  rim: 0,
  fade: 0,
}

/** The line through the body from the rump to the base of the neck. */
function spineOf(print: Blueprint): V3[] {
  const { bones, rig } = print
  const line: V3[] = []
  if (rig.wave) for (const b of rig.wave.bones) line.unshift(bones[b].at)
  for (let b = rig.chest; b > 0 && !rig.wave; b = bones[b].parent) line.unshift(bones[b].at)
  if (line.length === 1) line.unshift(add(line[0], [0, 0, -0.3]))
  if (rig.neck.length > 0) line.push(bones[rig.neck[0]].at)
  return line
}

/** Wide in the middle, drawing in to a rounded end at front and rear. */
const oval = (wide: number, front: number, rear: number) => (t: number) =>
  wide *
  Math.sqrt(clamp(1 - (1 - smoothstep(0, rear, t)) ** 2)) *
  Math.sqrt(clamp(1 - smoothstep(1 - front, 1, t) ** 2))

function armour(print: Blueprint, long: number): ShellPatch[] {
  const { bodyType } = print.anatomy
  // From the root of the tail to the base of the neck
  const back = { from: -0.17, to: long + 0.03 }
  const reach = back.to - back.from
  switch (bodyType) {
    case 'bulky':
    case 'chubby':
      // A tortoise's back: a few great plates with growth rings, over a flared rim
      return [
        {
          ...PLAIN,
          ...back,
          cover: oval(1.75, 0.22, 0.22),
          thick: 0.03,
          dome: 0.075,
          band: reach / 5,
          across: 5,
          hex: true,
          groove: 0.014,
          rings: 4,
          rim: 0.02,
          fade: 0.35,
        },
      ]
    case 'compact':
      // An armadillo's hoops
      return [
        {
          ...PLAIN,
          ...back,
          cover: oval(1.75, 0.3, 0.3),
          thick: 0.018,
          band: reach / 9,
          lap: 0.022,
          rim: 0.004,
          fade: 0.5,
        },
      ]
    default:
      // A crocodile's rows
      return [
        {
          ...PLAIN,
          ...back,
          cover: oval(1.15, 0.4, 0.4),
          thick: 0.01,
          band: reach / 12,
          across: print.anatomy.bodyPlan === 'swimmer' ? 5 : 7,
          lap: 0.012,
          keel: 0.026,
          groove: 0.014,
          rings: 2,
          fade: 0.6,
        },
      ]
  }
}

function skinOf(print: Blueprint): SkinRelief {
  const { anatomy } = print
  if (print.faceted || anatomy.bodyPlan === 'hexapod') return 'none'
  switch (anatomy.bodyPlan) {
    case 'jelly':
      return 'bell'
    case 'turtle':
    case 'plesiosaur':
    case 'angler':
      return anatomy.hasScales ? 'scales' : 'none'
    case 'ray':
    case 'octopus':
    case 'squid':
    case 'nautilus':
    case 'crab':
    case 'seahorse':
    case 'eel':
    case 'radiodont':
      return 'none'
  }
  const snake = anatomy.bodyPlan === 'serpent'
  if (anatomy.hasScales) return snake ? 'snake' : 'scales'
  switch (anatomy.archetype) {
    case 'terrestrial':
      return snake ? 'snake' : 'fur'
    case 'aerial':
      return anatomy.wingCount > 0 && anatomy.wingType === 'membrane' ? 'fur' : 'feathers'
    case 'aquatic':
      if (anatomy.bodyPlan === 'floater') return 'bell'
      if (snake) return 'snake'
      return anatomy.bodyType === 'bulky' ? 'whale' : 'hide'
    case 'crystalline':
      return snake ? 'snake' : 'cut'
    default:
      return anatomy.bodyPlan === 'floater' ? 'bell' : 'flow'
  }
}

/** Bodies too soft or slim for armour, whatever their parents passed on. */
const SOFT: ReadonlySet<string> = new Set([
  'ray',
  'jelly',
  'octopus',
  'squid',
  'nautilus',
  'eel',
  'plesiosaur',
])

/** The relief for a designed body. */
export function planRelief(print: Blueprint): Relief {
  const { anatomy } = print
  const skin = skinOf(print)
  const spine = print.spine ?? spineOf(print)
  const rest: Omit<ReliefPlan, 'shells'> = {
    skin,
    shag: anatomy.furTufts ? 1 : 0.45,
    fine: anatomy.bodyPlan === 'winged_biped' ? 1.45 : 1,
    spine,
    seed: anatomy.patternSeed | 0,
  }
  if (print.shells.length > 0) return new Relief({ ...rest, shells: print.shells })
  const bare = new Relief({ ...rest, shells: [] })
  if (!anatomy.hasScales || SOFT.has(anatomy.bodyPlan)) return bare
  return new Relief({ ...rest, shells: armour(print, bare.length) })
}

export function shellLook(print: Blueprint): ShellLook {
  const { coat, anatomy } = print
  const insect = anatomy.bodyPlan === 'hexapod'
  if (anatomy.bodyPlan === 'seahorse')
    return { color: mixColour(coat.body, coat.back, 0.35), gloss: 0.25, grain: 0, pattern: 0.8 }
  return {
    color: insect
      ? scale(mixColour(coat.body, coat.accent, 0.7), 0.75)
      : mixColour(mixColour(coat.accent, coat.back, 0.3), coat.horn, 0.25),
    gloss: insect ? 0.75 : anatomy.bodyPlan === 'turtle' ? 0.08 : 0.3,
    grain: 0,
    pattern: insect ? 0.9 : 0.35,
  }
}

export { oval, PLAIN as PLAIN_SHELL }
