/**
 * Four-legged, two-legged and winged animals: a spine carrying hips, belly, ribcage and
 * shoulders, a neck that grows out of the chest, a head, legs and a tail, all in proportion to
 * one another. The body type sets the build, the torso shape its outline, and the shape genes
 * and the body's own rolls make each individual different.
 */

import { stretch } from '@systems/creatures/genome/stretch'
import type { Anatomy, BodyType } from '@systems/creatures/types'
import { growArms } from './arms'
import type { Blueprint } from './blueprint'
import { getBodyTypeScale } from './body-types'
import { growHead, headStyle, isBat } from './head'
import { type FootStyle, growLeg } from './legs'
import { growTails } from './tail'
import { addScaled, mix, mix3, normalize, rotate, type V3 } from './vec'
import { growFoldedWings, growWings } from './wings'

export type Build = {
  /** Body width, height and length multipliers. */
  wide: number
  tall: number
  long: number
  /** Leg length and thickness. */
  leg: number
  heavy: number
  /** Neck length, as a multiple of the usual. */
  neck: number
  /** Head size. */
  head: number
  /** Chest and hip weight, belly sag, waist tuck and hump, about 0..1. */
  chest: number
  hips: number
  sag: number
  tuck: number
  hump: number
  shoulders: number
}

const FRAME: Record<
  BodyType,
  {
    leg: number
    heavy: number
    neck: number
    head: number
    tuck: number
    sag: number
    shoulders: number
  }
> = {
  chubby: { leg: 0.72, heavy: 1.18, neck: 0.6, head: 1.08, tuck: 0, sag: 0.75, shoulders: 0.3 },
  sleek: { leg: 1.06, heavy: 0.86, neck: 1.1, head: 0.92, tuck: 0.8, sag: 0, shoulders: 0.4 },
  muscular: { leg: 0.95, heavy: 1.25, neck: 0.85, head: 0.98, tuck: 0.5, sag: 0.1, shoulders: 1 },
  lanky: { leg: 1.36, heavy: 0.82, neck: 1.7, head: 0.86, tuck: 0.55, sag: 0, shoulders: 0.35 },
  compact: { leg: 0.8, heavy: 1, neck: 0.72, head: 1.12, tuck: 0.15, sag: 0.3, shoulders: 0.4 },
  bulky: { leg: 0.86, heavy: 1.5, neck: 0.7, head: 0.94, tuck: 0, sag: 0.45, shoulders: 0.95 },
}

/** What each torso shape does to the outline. */
const OUTLINE: Record<
  Anatomy['torsoShape'],
  { wide: number; tall: number; long: number; even: number }
> = {
  sphere: { wide: 1.14, tall: 1.14, long: 0.84, even: 0.4 },
  ellipsoid: { wide: 0.92, tall: 0.9, long: 1.05, even: 0.2 },
  capsule: { wide: 0.98, tall: 0.96, long: 1.12, even: 0.9 },
  box: { wide: 1.14, tall: 1.1, long: 1, even: 1 },
  sculpted: { wide: 1, tall: 1, long: 1, even: 0 },
  crystal: { wide: 1, tall: 1, long: 1, even: 0.3 },
  cloud: { wide: 1.1, tall: 1.05, long: 0.95, even: 0.4 },
  segmented: { wide: 1, tall: 1, long: 1, even: 0.3 },
}

export function readBuild(print: Blueprint): Build {
  const { anatomy } = print
  const { genes, bodyType, torsoShape } = anatomy
  const rand = print.roll('body')
  const type = getBodyTypeScale(bodyType)
  const frame = FRAME[bodyType]
  const outline = OUTLINE[torsoShape]
  const girth = stretch('girth', genes.girth)
  // Each body rolls its own chest, hips, belly and hump; sculpted ones roll wider
  const wild = torsoShape === 'sculpted' ? 1 : 0.55
  const chest = 1 + (rand() - 0.5) * 0.44 * wild
  const hips = 1 + (rand() - 0.5) * 0.4 * wild
  const sag = frame.sag + (rand() - 0.35) * 0.6 * wild
  const hump = rand() < 0.35 * wild ? 0.45 + rand() * 0.55 : 0
  return {
    wide: type.width ** 0.75 * girth * outline.wide,
    tall: type.height ** 0.6 * girth * outline.tall,
    long: type.length ** 0.8 * stretch('length', genes.length) * outline.long,
    leg: frame.leg * mix(0.84, 1.22, genes.limb),
    heavy: frame.heavy * mix(0.94, 1.08, genes.girth),
    neck: frame.neck * mix(0.85, 1.2, rand()),
    head: frame.head * mix(0.84, 1.2, genes.head),
    chest: mix(chest, 1, outline.even * 0.5),
    hips: mix(hips, 1, outline.even * 0.5),
    sag: Math.max(0, Math.min(1, sag)),
    tuck: frame.tuck * (1 - outline.even * 0.6),
    hump,
    shoulders: frame.shoulders,
  }
}

function footStyle(print: Blueprint): FootStyle {
  const { archetype, bodyType, hasScales, bodyPlan } = print.anatomy
  if (archetype === 'aerial' && !isBat(print)) return 'bird'
  if (bodyPlan === 'winged_biped') return 'claw'
  if (hasScales || archetype === 'crystalline') return 'claw'
  if (bodyType === 'bulky' || bodyType === 'chubby') return 'pad'
  if (bodyType === 'lanky' || (bodyType === 'muscular' && print.roll('limbs')() < 0.45))
    return 'hoof'
  return 'paw'
}

export function growQuadruped(print: Blueprint): void {
  const b = readBuild(print)
  const leg = 0.66 * b.leg
  const half = 0.4 * b.long
  const w = 0.2 * b.wide
  const h = 0.215 * b.tall
  const y = leg + h * 0.62
  const back = -half
  const front = half * 0.92

  const hips = print.bone(0, [0, y, back])
  const spine = print.bone(hips, [0, y, mix(back, front, 0.38)])
  const chest = print.bone(spine, [0, y, mix(back, front, 0.68)])
  print.rig.chest = chest

  growTrunk(print, b, {
    hip: [0, y + 0.03 * b.hips, back],
    rib: [0, y + 0.01, front * 0.62],
    w,
    h,
    reach: half,
    bones: [hips, spine, chest],
  })

  const T = b.heavy * mix(1, 0.92, b.leg - 1)
  const foot = footStyle(print)
  const stance = w * 0.62
  growLeg(print, {
    parent: chest,
    root: [w * 0.66, y - h * 0.12, front * 0.88],
    ground: [stance, 0.045, front * 0.9 + 0.02],
    end: 'front',
    heavy: T * mix(1, 1.14, b.shoulders),
    foot,
    phase: 0.25,
    flow: 0.5,
    blend: 0.11,
  })
  growLeg(print, {
    parent: hips,
    root: [w * 0.6 * b.hips, y + h * 0.02, back * 0.98],
    ground: [stance * 1.02, 0.045, back - 0.03],
    end: 'hind',
    heavy: T * mix(1, 1.08, b.hips - 0.5),
    foot,
    phase: 0,
    flow: 0.5,
    blend: 0.12,
  })

  // Neck: rises from the front of the chest; longer necks stand steeper
  const neckLong = 0.4 * b.neck
  const steep = mix(0.5, 1.08, Math.min(1, b.neck / 1.7))
  growNeckAndHead(print, b, {
    parent: chest,
    base: [0, y + h * 0.38, front + 0.02],
    length: neckLong,
    angle: steep,
    girth: [w * 0.5, h * 0.6],
    headAngle: -0.24,
    flow: 1.05,
  })

  growTails(print, {
    parent: hips,
    root: [0, y + h * 0.5 * b.hips, back - 0.16 * b.hips],
    direction: [0, print.anatomy.tailType === 'scale' ? -0.12 : 0.05, -1],
    length: mix(0.45, 0.95, print.anatomy.genes.tail) * b.long,
    girth: print.anatomy.tailType === 'scale' ? [0.075 * T, 0.08 * T] : [0.044 * T, 0.046 * T],
    lift: print.anatomy.tailType === 'scale' ? 0.2 : 1,
    flow: -0.1,
    floor: 0.06,
  })
  growWings(print, {
    parent: chest,
    root: [w * 0.55, y + h * 0.62, front * 0.55],
    row: 0.24 * b.long,
  })
}

type Trunk = {
  hip: V3
  rib: V3
  w: number
  h: number
  /** Half the body's length. */
  reach: number
  bones: readonly [hips: number, spine: number, chest: number]
}

/** Hips, belly, ribcage, breastbone and shoulders, set along the line from hips to ribs. */
function growTrunk(print: Blueprint, b: Build, t: Trunk): void {
  const { hip, rib, w, h, reach } = t
  const [hips, spine, chest] = t.bones
  const line = normalize([0, rib[1] - hip[1], rib[2] - hip[2]])
  const up: V3 = [0, line[2], -line[1]]
  const lift = (p: V3, u: number, f: number): V3 => addScaled(addScaled(p, up, u), line, f)
  const flows = (a: number, c: number) => [a, c] as const

  print.add({
    a: hip,
    ra: [w * 0.8 * b.hips, h * 0.82 * b.hips],
    axis: line,
    up,
    caps: [reach * 0.42, reach * 0.5],
    k: 0.05,
    bone: hips,
    tag: 'trunk',
    flow: flows(0.15, 0.15),
  })
  print.add({
    a: rib,
    ra: [w * 1.0 * b.chest, h * 1.06 * b.chest],
    axis: line,
    up,
    caps: [reach * 0.62, reach * 0.6],
    k: 0.2,
    bone: chest,
    tag: 'trunk',
    flow: flows(0.8, 0.8),
  })
  // Loins between them: a narrow waist or a hanging belly
  const waist = 1 - 0.3 * b.tuck
  const middle = mix3(hip, rib, 0.45)
  print.add({
    a: lift(hip, h * 0.1, 0),
    b: lift(rib, h * 0.1 + h * 0.06 * b.tuck, 0),
    ra: [w * 0.78 * waist, h * 0.8 * mix(1, waist, 0.5)],
    rb: [w * 0.9 * mix(1, waist, 0.4), h * 0.92],
    up,
    k: 0.2,
    bone: spine,
    tag: 'trunk',
    flow: flows(0.15, 0.8),
  })
  if (b.sag > 0.05) {
    print.add({
      a: lift(middle, -h * (0.2 + 0.26 * b.sag), 0),
      ra: [w * (0.72 + 0.32 * b.sag), h * (0.6 + 0.26 * b.sag)],
      axis: line,
      up,
      caps: [reach * 0.55, reach * 0.55],
      k: 0.16,
      bone: spine,
      tag: 'trunk',
      flow: flows(0.45, 0.45),
    })
  }
  // Breastbone, low between the front legs
  print.add({
    a: lift(rib, -h * 0.42, reach * 0.3),
    ra: [w * 0.6, h * 0.56],
    axis: line,
    up,
    caps: [reach * 0.4, reach * 0.36],
    k: 0.14,
    bone: chest,
    tag: 'trunk',
    flow: flows(0.95, 0.95),
  })
  // Shoulder blades: the muscle that ties the front legs into the back
  if (b.shoulders > 0.2) {
    const s = 0.75 + 0.4 * b.shoulders
    const from = lift(rib, h * 0.62, reach * 0.16)
    const to = lift(rib, -h * 0.05, reach * 0.42)
    print.add({
      a: [w * 0.4, from[1], from[2]],
      b: [w * 0.72, to[1], to[2]],
      ra: [w * 0.3 * s, h * 0.36 * s],
      rb: [w * 0.34 * s, h * 0.42 * s],
      up: line,
      k: 0.1,
      bone: chest,
      tag: 'trunk',
      flow: flows(0.95, 0.95),
    })
  }
  if (b.hump > 0) {
    print.add({
      a: lift(rib, h * 0.8, -reach * 0.05),
      ra: [w * 0.5 * b.hump + 0.03, h * 0.55 * b.hump + 0.02],
      axis: line,
      up,
      caps: [reach * 0.45, reach * 0.38],
      k: 0.16,
      bone: chest,
      tag: 'trunk',
      flow: flows(0.75, 0.75),
    })
  }
}

type NeckPlan = {
  parent: number
  base: V3
  length: number
  /** Radians above level. */
  angle: number
  girth: readonly [number, number]
  /** Which way the head points, radians above level. */
  headAngle: number
  flow: number
}

function growNeckAndHead(print: Blueprint, b: Build, plan: NeckPlan): void {
  const { base, length, angle, girth, flow } = plan
  const style = headStyle(print)
  const R = 0.2 * b.head * (style === 'bird' ? 0.88 : 1)
  // An easy S-curve: out of the chest, up, then over into the back of the skull
  const lean = (a: number, d: number): V3 => [0, Math.sin(a) * d, Math.cos(a) * d]
  const p1 = addTo(base, lean(angle * 0.75, length * 0.5))
  const p2 = addTo(p1, lean(angle * 1.15, length * 0.5))
  const forward: V3 = [0, Math.sin(plan.headAngle), Math.cos(plan.headAngle)]
  const up: V3 = [0, forward[2], -forward[1]]
  const centre = addScaled(addScaled(p2, forward, R * 0.55), up, R * 0.5)
  const [w, h] = girth
  const top: readonly [number, number] = [
    Math.max(R * 0.42, Math.min(w * 0.7, R * 0.56)),
    Math.max(R * 0.48, Math.min(h * 0.7, R * 0.64)),
  ]
  const bone1 = print.bone(plan.parent, base)
  const bone2 = print.bone(bone1, p1)
  print.rig.neck.push(bone1, bone2)
  const start = addTo(base, lean(angle * 0.4, -h * 0.9))
  print.add({
    a: start,
    b: p1,
    ra: [w * 1.08, h * 1.05],
    rb: [mix(w, top[0], 0.7), mix(h, top[1], 0.7)],
    up: [0, 0, -1],
    k: 0.17,
    bone: bone1,
    tag: 'neck',
    flow: [flow, flow + length * 0.5],
  })
  print.add({
    a: p1,
    b: addScaled(addScaled(centre, forward, -0.35 * R), up, -0.25 * R),
    ra: [mix(w, top[0], 0.7), mix(h, top[1], 0.7)],
    rb: top,
    up: [0, 0, -1],
    k: 0.1,
    bone: bone2,
    tag: 'neck',
    flow: [flow + length * 0.5, flow + length],
  })
  growHead(print, { centre, forward, radius: R, parent: bone2, style, flow: flow + length })
}

const addTo = (a: V3, c: V3): V3 => [a[0] + c[0], a[1] + c[1], a[2] + c[2]]

export function growBiped(print: Blueprint): void {
  const b = readBuild(print)
  const { archetype, bodyType } = print.anatomy
  const bird = archetype === 'aerial' && !isBat(print)
  // Birds and lizards lean over their legs; others stand more upright
  const lean = bird
    ? 0.45
    : { chubby: 0.95, compact: 0.78, muscular: 0.66, lanky: 0.45, sleek: 0.4, bulky: 0.75 }[
        bodyType
      ]
  const leg = 0.74 * b.leg
  const w = 0.19 * b.wide
  const h = 0.19 * b.tall
  const reach = 0.3 * b.long * 1.05
  const hip: V3 = [0, leg + h * 0.25, -0.1]
  const rib = addScaled(hip, [0, Math.sin(lean), Math.cos(lean)], reach * 1.15)
  const hips = print.bone(0, hip)
  const spine = print.bone(hips, mix3(hip, rib, 0.45))
  const chest = print.bone(spine, mix3(hip, rib, 0.8))
  print.rig.chest = chest
  growTrunk(print, b, { hip, rib, w, h, reach: reach * 0.95, bones: [hips, spine, chest] })

  growLeg(print, {
    parent: hips,
    root: [w * 0.74 * b.hips, hip[1] + h * 0.05, hip[2] + 0.02],
    ground: [Math.max(0.13, w * 0.82), 0.045, hip[2] + reach * mix(0.5, 0.22, lean)],
    end: 'hind',
    heavy: b.heavy * (bird ? 1 : 1.16),
    foot: footStyle(print),
    phase: 0,
    flow: 0.3,
    bend: bird ? 1.1 : 1.4,
    blend: 0.12,
  })
  if (bird && print.anatomy.wingCount === 0) {
    growFoldedWings(print, {
      parent: chest,
      root: [w * 0.82 * b.chest, rib[1] + h * 0.36, rib[2] + h * 0.3],
      length: 0.62 * mix(1, b.long, 0.6) * mix(0.85, 1.15, print.anatomy.genes.limb),
      back: [0, -Math.sin(lean) * 0.85, -Math.cos(lean)],
    })
  } else if (print.anatomy.limbSets.some((set) => set.type === 'arm')) {
    growArms(print, {
      parent: chest,
      root: [w * 0.92 * b.chest, rib[1] + h * 0.1, rib[2] + h * 0.35],
      length: 0.42 * b.leg * mix(1, 1.15, lean),
      heavy: b.heavy,
      flow: 0.8,
    })
  }

  const line: V3 = [0, Math.sin(lean), Math.cos(lean)]
  growNeckAndHead(print, b, {
    parent: chest,
    base: addScaled(rib, line, reach * 0.42),
    length: 0.22 * b.neck * (bird ? 1.25 : 1),
    angle: mix(lean, 1.35, 0.6),
    girth: [w * 0.66, h * 0.68],
    headAngle: -0.1,
    flow: 1,
  })
  const scaled = print.anatomy.tailType === 'scale' || print.anatomy.tailType === 'crystal'
  growTails(print, {
    parent: hips,
    root: addScaled(addScaled(hip, line, -reach * 0.42), [0, 1, 0], h * 0.1),
    direction: rotate([0, -Math.sin(lean) * 0.5, -1], [1, 0, 0], 0),
    length: mix(0.4, 0.85, print.anatomy.genes.tail) * mix(1, b.long, 0.5),
    girth: scaled ? [0.085 * b.heavy, 0.088 * b.heavy] : [0.05, 0.05],
    lift: scaled ? 0.25 : 0.9,
    flow: -0.1,
    floor: 0.06,
  })
  growWings(print, {
    parent: chest,
    root: [w * 0.62, rib[1] + h * 0.42, rib[2] - h * 0.55],
    row: 0.2,
  })
}

export function growFlier(print: Blueprint): void {
  const b = readBuild(print)
  const lean = 0.3
  const w = 0.17 * b.wide
  const h = 0.175 * b.tall
  const reach = 0.32 * b.long
  const line: V3 = [0, Math.sin(lean), Math.cos(lean)]
  const hip: V3 = [0, -0.05, -reach * 0.6]
  const rib = addScaled(hip, line, reach * 1.15)
  const hips = print.bone(0, hip)
  const spine = print.bone(hips, mix3(hip, rib, 0.45))
  const chest = print.bone(spine, mix3(hip, rib, 0.8))
  print.rig.chest = chest
  growTrunk(
    print,
    { ...b, chest: b.chest * 1.12, hips: b.hips * 0.85 },
    { hip, rib, w, h, reach, bones: [hips, spine, chest] }
  )

  // Legs trail back under the body in flight
  const leg = 0.4 * b.leg
  growLeg(print, {
    parent: hips,
    root: [w * 0.55, hip[1] - h * 0.3, hip[2] + 0.02],
    ground: [w * 0.62, hip[1] - h * 0.5 - leg * 0.72, hip[2] - leg * 0.5],
    end: 'hind',
    heavy: b.heavy * 0.78,
    foot: footStyle(print),
    phase: 0,
    tucked: true,
    flow: 0.3,
    blend: 0.09,
  })
  growNeckAndHead(print, b, {
    parent: chest,
    base: addScaled(rib, line, reach * 0.5),
    length: 0.24 * b.neck,
    angle: 0.75,
    girth: [w * 0.62, h * 0.66],
    headAngle: -0.08,
    flow: 1,
  })
  const scaled = print.anatomy.tailType === 'scale' || print.anatomy.tailType === 'crystal'
  growTails(print, {
    parent: hips,
    root: addScaled(hip, line, -reach * 0.42),
    direction: [0, -0.2, -1],
    length: mix(0.4, 0.8, print.anatomy.genes.tail),
    girth: scaled ? [0.06 * b.heavy, 0.062 * b.heavy] : [0.05, 0.045],
    lift: 0.35,
    flow: -0.1,
    floor: -9,
  })
  growWings(print, {
    parent: chest,
    root: [w * 0.6, rib[1] + h * 0.5, rib[2] - reach * 0.05],
    row: reach * 0.42,
  })
}
