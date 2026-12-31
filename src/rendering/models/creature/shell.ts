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
import { add, clamp, normalize, scale, smoothstep, sub, type V3 } from './vec'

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
          across: 7,
          lap: 0.012,
          keel: 0.024,
          groove: 0.01,
          rings: 2,
        },
      ]
  }
}

function skinOf(print: Blueprint): SkinRelief {
  const { anatomy } = print
  if (print.faceted) return 'none'
  if (anatomy.bodyPlan === 'hexapod') return 'none'
  if (anatomy.hasScales || anatomy.bodyPlan === 'serpent') return 'scales'
  switch (anatomy.archetype) {
    case 'terrestrial':
      return 'fur'
    case 'aerial':
      return anatomy.wingCount > 0 && anatomy.wingType === 'membrane' ? 'fur' : 'feathers'
    case 'aquatic':
      return 'hide'
    case 'crystalline':
      return 'cut'
    default:
      return 'none'
  }
}

/** The relief for a designed body, or null for one with nothing to sculpt. */
export function planRelief(print: Blueprint): Relief | null {
  const { anatomy } = print
  const skin = skinOf(print)
  const spine = print.spine ?? spineOf(print)
  const measure = new Relief({ skin, shells: [], spine, seed: 0 })
  const shells =
    print.shells.length > 0 ? print.shells : anatomy.hasScales ? armour(print, measure.length) : []
  if (skin === 'none' && shells.length === 0) return null
  const plan: ReliefPlan = { skin, shells, spine, seed: anatomy.patternSeed | 0 }
  return new Relief(plan)
}

export function shellLook(print: Blueprint): ShellLook {
  const { coat, anatomy } = print
  const insect = anatomy.bodyPlan === 'hexapod'
  return {
    color: insect
      ? scale(mixColour(coat.body, coat.accent, 0.7), 0.75)
      : mixColour(mixColour(coat.accent, coat.back, 0.3), coat.horn, 0.25),
    gloss: insect ? 0.75 : 0.3,
    grain: 0,
    pattern: insect ? 0.9 : 0.35,
  }
}

export { PLAIN as PLAIN_SHELL, oval }
export const lineTo = (a: V3, b: V3, by: number): V3 => add(b, scale(normalize(sub(b, a)), by))
