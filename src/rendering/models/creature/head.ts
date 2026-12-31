/**
 * Heads. A head is a skull with cheeks, a brow, a muzzle and a hinged jaw, all part of the one
 * skin. Its style follows what the creature is (a furred muzzle, a beak, a scaled snout...), and
 * its eyes follow its temper: shy creatures have big eyes on the sides of the head, as prey do;
 * aggressive ones have narrow, forward-set eyes under a heavy brow.
 */

import type { Random } from '@core/types'
import type { Blueprint, HeadFrame } from './blueprint'
import { headDirection, inHead } from './blueprint'
import { skinPaint } from './coat'
import { ball, eyeball, eyelid, tube } from './surface'
import { addScaled, cross, mix, normalize, scale, type V3 } from './vec'

export type HeadStyle =
  | 'mammal'
  | 'bird'
  | 'reptile'
  | 'spirit'
  | 'insect'
  | 'fish'
  | 'none'
  | 'soft'
  | 'blunt'

export type HeadPlan = {
  centre: V3
  /** Unit vector in the fore-and-aft plane. */
  forward: V3
  radius: number
  parent: number
  style: HeadStyle
  flow: number
  /** Where the eyes sit, if not where its temper puts them: round from the front, and up. */
  look?: { spread: number; height: number }
}

/** Fliers with skin wings are furred and toothed, like bats; every other aerial creature is a bird. */
export function isBat(print: Blueprint): boolean {
  return print.anatomy.wingCount > 0 && print.anatomy.wingType === 'membrane'
}

export function headStyle(print: Blueprint): HeadStyle {
  const { archetype, bodyPlan, hasScales } = print.anatomy
  if (bodyPlan === 'hexapod') return 'insect'
  if (bodyPlan === 'serpent') return 'reptile'
  if (archetype === 'aerial') return isBat(print) ? 'mammal' : 'bird'
  if (archetype === 'ethereal') return 'spirit'
  if (archetype === 'crystalline') return 'reptile'
  return hasScales ? 'reptile' : 'mammal'
}

/** Grow the head's flesh and queue its eyes, nose and beak. */
export function growHead(print: Blueprint, plan: HeadPlan): HeadFrame {
  const rand = print.roll('head')
  const { centre, forward, radius: R, style, flow } = plan
  const up: V3 = [0, forward[2], -forward[1]]
  const bone = print.bone(plan.parent, inHeadBase(centre, forward, up, R))
  const head: HeadFrame = { centre, forward, up, radius: R, bone, reach: 1 }
  print.head = head
  print.rig.head = bone
  const at = (x: number, y: number, z: number) => inHead(head, x, y, z)
  const jawBone = print.bone(bone, at(0, -0.12, 0.08))
  print.rig.jaw = jawBone
  const r = (w: number, h: number) => [w * R, h * R] as const
  const base = { up, axis: forward, bone, flow: [flow, flow + 0.1] as const }

  // Every head rolls its own muzzle, cheeks and brow
  const long = rand()
  const broad = rand()
  const deep = rand()
  const cheek = rand()
  const fierce = { aggressive: 1, territorial: 0.7, curious: 0.35, playful: 0.2, shy: 0 }[
    print.anatomy.temperament
  ]
  let reach = 1

  switch (style) {
    case 'mammal':
    case 'spirit': {
      const spirit = style === 'spirit'
      const ml = spirit ? mix(0.05, 0.42, long) : mix(0.12, 0.82, long * long * 0.6 + long * 0.4)
      const mw = mix(0.8, 1.15, broad) * (1 - 0.18 * ml)
      const md = mix(0.85, 1.15, deep)
      print.add({
        ...base,
        tag: 'head',
        a: at(0, 0.1, -0.14),
        ra: r(0.7, 0.68),
        caps: [0.8 * R, 0.8 * R],
        k: 0.3 * R,
      })
      // Forehead running down onto the bridge of the nose
      print.add({
        ...base,
        tag: 'head',
        a: at(0, 0.2, 0.2),
        b: at(0, -0.02, 0.62 + ml * 0.55),
        ra: r(0.46, 0.42),
        rb: r(0.23 * mw, 0.2),
        k: 0.28 * R,
      })
      print.add({
        ...base,
        tag: 'muzzle',
        a: at(0, -0.08, 0.36),
        b: at(0, -0.13, 0.64 + ml),
        ra: r(0.46 * mw, 0.34 * md),
        rb: r(0.29 * mw, 0.23 * md),
        k: 0.24 * R,
      })
      const full = mix(0.8, 1.15, cheek)
      print.add({
        ...base,
        tag: 'head',
        a: at(0.36, -0.13, 0.1),
        ra: r(0.34 * full, 0.4 * full),
        caps: [0.46 * R, 0.46 * R],
        k: 0.26 * R,
      })
      print.add({
        ...base,
        tag: 'head',
        a: at(0.3, 0.36, 0.34),
        b: at(0.5, 0.3 - 0.08 * fierce, 0.26),
        ra: r(0.15, 0.1 + 0.05 * fierce),
        k: 0.2 * R,
      })
      print.add({
        ...base,
        bone: jawBone,
        tag: 'jaw',
        a: at(0, -0.3, 0.06),
        b: at(0, -0.43, 0.5 + ml),
        ra: r(0.38, 0.2),
        rb: r(0.21 * mw, 0.12 * md),
        k: 0.09 * R,
      })
      reach = 0.64 + ml + 0.23
      const tip = at(0, -0.02, 0.64 + ml + 0.17)
      if (!spirit) finishNose(print, head, tip, 0.13 * mw, bone)
      break
    }
    case 'reptile': {
      const ml = mix(0.35, 1.05, long)
      const mw = mix(0.8, 1.2, broad)
      const md = mix(0.8, 1.1, deep)
      print.add({
        ...base,
        tag: 'head',
        a: at(0, 0.04, -0.12),
        ra: r(0.66, 0.54),
        caps: [0.8 * R, 0.8 * R],
        k: 0.3 * R,
      })
      print.add({
        ...base,
        tag: 'muzzle',
        a: at(0, 0, 0.3),
        b: at(0, -0.1, 0.6 + ml),
        ra: r(0.5 * mw, 0.36),
        rb: r(0.27 * mw, 0.18 * md),
        k: 0.26 * R,
      })
      // Heavy brow ridge from the snout back over the eye
      print.add({
        ...base,
        tag: 'head',
        a: at(0.2, 0.24, 0.62),
        b: at(0.46, 0.4, 0.02),
        ra: r(0.1, 0.09),
        rb: r(0.15 + 0.05 * fierce, 0.12 + 0.05 * fierce),
        k: 0.17 * R,
      })
      // Jaw muscle
      print.add({
        ...base,
        tag: 'head',
        a: at(0.4, -0.12, -0.12),
        ra: r(0.3, 0.36),
        caps: [0.4 * R, 0.4 * R],
        k: 0.22 * R,
      })
      print.add({
        ...base,
        tag: 'muzzle',
        a: at(0.12 * mw, 0.03, 0.6 + ml),
        ra: r(0.09, 0.08),
        k: 0.1 * R,
      })
      print.add({
        ...base,
        bone: jawBone,
        tag: 'jaw',
        a: at(0, -0.24, -0.02),
        b: at(0, -0.33, 0.54 + ml),
        ra: r(0.42 * mw, 0.17),
        rb: r(0.22 * mw, 0.1),
        k: 0.08 * R,
      })
      reach = 0.6 + ml + 0.2
      finishNostrils(print, head, 0.13 * mw, 0.08, 0.6 + ml + 0.09, bone)
      break
    }
    case 'bird': {
      print.add({
        ...base,
        tag: 'head',
        a: at(0, 0.06, -0.06),
        ra: r(0.62, 0.62),
        caps: [0.72 * R, 0.72 * R],
        k: 0.3 * R,
      })
      print.add({
        ...base,
        tag: 'head',
        a: at(0, -0.02, 0.3),
        b: at(0, -0.08, 0.52),
        ra: r(0.42, 0.4),
        rb: r(0.3, 0.27),
        k: 0.24 * R,
      })
      print.add({
        ...base,
        tag: 'head',
        a: at(0.3, 0.26, 0.3),
        b: at(0.48, 0.22, 0.08),
        ra: r(0.12, 0.08 + 0.05 * fierce),
        k: 0.18 * R,
      })
      reach = finishBeak(print, head, bone, jawBone, { long, broad, deep }, rand)
      break
    }
    case 'insect': {
      print.add({
        ...base,
        tag: 'head',
        a: at(0, 0.02, 0),
        ra: r(0.66, 0.58),
        caps: [0.62 * R, 0.62 * R],
        k: 0.25 * R,
      })
      print.add({
        ...base,
        tag: 'muzzle',
        a: at(0, -0.22, 0.28),
        b: at(0, -0.36, 0.55),
        ra: r(0.38, 0.32),
        rb: r(0.24, 0.18),
        k: 0.22 * R,
      })
      reach = 0.75
      finishMandibles(print, head, jawBone, mix(0.5, 1.2, long), broad)
      break
    }
    // The swimmer's body supplies the head itself
    case 'fish':
      reach = 1.2
      break
    // A turtle's: a rounded skull closing in a short hooked beak
    case 'blunt': {
      print.add({
        ...base,
        tag: 'head',
        a: at(0, 0.05, -0.05),
        ra: r(0.62, 0.6),
        caps: [0.8 * R, 0.72 * R],
        k: 0.25 * R,
      })
      print.add({
        ...base,
        tag: 'muzzle',
        a: at(0, 0.02, 0.3),
        b: at(0, -0.12, 0.72),
        ra: r(0.46, 0.4),
        rb: r(0.2, 0.2),
        k: 0.2 * R,
      })
      print.add({
        ...base,
        bone: jawBone,
        tag: 'jaw',
        a: at(0, -0.3, 0.05),
        b: at(0, -0.36, 0.58),
        ra: r(0.42, 0.18),
        rb: r(0.18, 0.09),
        k: 0.08 * R,
      })
      reach = 0.95
      finishNostrils(print, head, 0.07, 0.06, 0.8, bone)
      break
    }
    // Nothing but eyes, on a body with no face: an octopus, a crab
    case 'soft':
      break
    case 'none': {
      // A face with no skull of its own: soft lips on the front of a bell or a core
      print.add({
        ...base,
        tag: 'muzzle',
        a: at(0, -0.36, 0.8),
        ra: r(0.34, 0.15),
        caps: [0.2 * R, 0.2 * R],
        k: 0.2 * R,
      })
      print.add({
        ...base,
        bone: jawBone,
        tag: 'jaw',
        a: at(0, -0.58, 0.74),
        ra: r(0.27, 0.13),
        caps: [0.2 * R, 0.2 * R],
        k: 0.07 * R,
      })
      reach = 1
      break
    }
  }
  head.reach = reach

  growEyes(print, head, style, fierce, rand, plan.look)

  // Closer grid lines over the whole head, muzzle included
  const nose = at(0, -0.1, reach)
  const back = at(0, 0, -0.8)
  print.focus.push({
    min: [0, Math.min(nose[1], back[1], centre[1]) - 0.65 * R, Math.min(back[2], nose[2])],
    max: [0.7 * R, Math.max(nose[1], back[1], centre[1]) + 0.65 * R, Math.max(back[2], nose[2])],
    step: R * 0.125,
  })
  return head
}

/** The head turns on the top of the neck, behind and under the skull. */
function inHeadBase(centre: V3, forward: V3, up: V3, R: number): V3 {
  return addScaled(addScaled(centre, up, -0.3 * R), forward, -0.4 * R)
}

function finishNose(print: Blueprint, head: HeadFrame, tip: V3, width: number, bone: number): void {
  print.finish((out) => {
    const R = head.radius
    const { nose } = print.coat
    ball(
      out,
      tip,
      [width * 1.05 * R, width * 0.72 * R, width * 0.62 * R],
      head.forward,
      head.up,
      [[bone, 1]],
      () => ({ color: nose, gloss: 0.6 }),
      8
    )
  })
}

function finishNostrils(
  print: Blueprint,
  head: HeadFrame,
  x: number,
  y: number,
  z: number,
  bone: number
): void {
  print.finish((out, skin) => {
    for (const side of [1, -1]) {
      const spot = skin.cast(
        inHead(head, side * x, y - 0.12, z),
        headDirection(head, side * 0.8, 0.7, 0.5)
      )
      if (!spot) continue
      ball(
        out,
        spot.p,
        [0.03 * head.radius, 0.03 * head.radius, 0.06 * head.radius],
        headDirection(head, side * 0.4, 0.2, 1),
        head.up,
        [[bone, 1]],
        () => ({ color: [0.01, 0.008, 0.008], gloss: 0.4 }),
        4
      )
    }
  })
}

/** A beak: hooked, dagger, stubby or broad, always deepest at the face and closing to a point. */
function finishBeak(
  print: Blueprint,
  head: HeadFrame,
  bone: number,
  jaw: number,
  rolls: { long: number; broad: number; deep: number },
  rand: Random
): number {
  const hooked = rand() < 0.4
  const flat = !hooked && rand() < 0.25
  const reach = hooked ? mix(0.5, 0.75, rolls.long) : mix(0.5, 1.5, rolls.long ** 1.6)
  const width = (flat ? 0.34 : 0.25) * mix(0.85, 1.15, rolls.broad)
  const height = (flat ? 0.17 : hooked ? 0.3 : 0.25) * mix(0.85, 1.15, rolls.deep)
  const R = head.radius
  const droop = hooked ? 0.36 : flat ? 0.08 : 0.14
  const { horn, hornTip, accent } = print.coat
  const root = mixColour(horn, accent, 0.6)
  print.finish((out) => {
    const at = (x: number, y: number, z: number) => inHead(head, x, y, z)
    const colour = (t: number, a: number) => ({
      color: scale(
        mixColour(root, hornTip, Math.max(0, t * 1.5 - 0.55)),
        Math.cos(a) < -0.6 ? 0.6 : 1
      ),
      gloss: 0.55,
    })
    // The upper beak hangs over the lower one, its underside flat
    tube(out, {
      points: [
        at(0, -0.02, 0.44),
        at(0, 0.02, 0.44 + reach * 0.42),
        at(0, -0.05 - droop * 0.35, 0.44 + reach * 0.8),
        at(0, -0.1 - droop, 0.44 + reach),
      ],
      radius: (t) => {
        const taper = (1 - t) ** (flat ? 0.45 : hooked ? 0.62 : 0.8)
        return [Math.max(0.0005, width * taper) * R, Math.max(0.0005, height * taper) * R]
      },
      rings: 9,
      sides: 10,
      up: head.up,
      chain: [{ bone, from: 0 }],
      paint: colour,
    })
    tube(out, {
      points: [
        at(0, -0.2, 0.36),
        at(0, -0.24, 0.42 + reach * 0.4),
        at(0, -0.17 - droop * 0.4, 0.42 + reach * (hooked ? 0.62 : 0.86)),
      ],
      radius: (t) => {
        const taper = (1 - t) ** (flat ? 0.45 : 0.7)
        return [
          Math.max(0.0005, width * 0.84 * taper) * R,
          Math.max(0.0005, height * 0.5 * taper) * R,
        ]
      },
      rings: 6,
      sides: 8,
      up: head.up,
      chain: [{ bone: jaw, from: 0 }],
      paint: (t, a) => {
        const p = colour(t, a)
        return { ...p, color: scale(p.color, 0.8) }
      },
    })
    for (const side of [1, -1]) {
      ball(
        out,
        at(side * width * 0.62, 0.09, 0.44 + reach * 0.27),
        [0.02 * R, 0.022 * R, 0.05 * R],
        head.forward,
        head.up,
        [[bone, 1]],
        () => ({ color: [0.01, 0.01, 0.01] }),
        4
      )
    }
  })
  return 0.44 + reach * 0.5
}

function finishMandibles(
  print: Blueprint,
  head: HeadFrame,
  bone: number,
  reach: number,
  broad: number
): void {
  print.finish((out) => {
    const { horn, hornTip } = print.coat
    const R = head.radius
    for (const side of [1, -1]) {
      const at = (x: number, y: number, z: number) => inHead(head, side * x, y, z)
      const wide = mix(0.3, 0.45, broad)
      tube(out, {
        points: [
          at(0.16, -0.36, 0.45),
          at(wide, -0.42, 0.45 + reach * 0.35),
          at(wide * 0.85, -0.46, 0.45 + reach * 0.7),
          at(0.05, -0.48, 0.45 + reach * 0.86),
        ],
        radius: (t) => [0.085 * R * (1 - t) ** 0.7 + 0.0005, 0.065 * R * (1 - t) ** 0.7 + 0.0005],
        rings: 8,
        sides: 6,
        up: head.up,
        chain: [{ bone, from: 0 }],
        paint: (t) => ({ color: mixColour(horn, hornTip, t), gloss: 0.7 }),
      })
    }
  })
}

/** Where the eyes go: how far round the head, how high, and how big. */
function eyeSlots(
  count: number,
  spread: number,
  height: number
): Array<{ x: number; y: number; size: number }> {
  const slots: Array<{ x: number; y: number; size: number }> = []
  const pairs = Math.floor(count / 2)
  for (let i = 0; i < pairs; i++) {
    // Extra pairs climb the head, moving in and shrinking
    slots.push({ x: spread * (1 - 0.2 * i), y: height + 0.52 * i, size: 1 - 0.26 * i })
  }
  if (count % 2 === 1)
    slots.push({ x: 0, y: pairs > 0 ? height + 0.5 : height, size: pairs ? 0.7 : 1.45 })
  return slots
}

function growEyes(
  print: Blueprint,
  head: HeadFrame,
  style: HeadStyle,
  fierce: number,
  rand: Random,
  look?: HeadPlan['look']
): void {
  const { anatomy, coat } = print
  const count = anatomy.eyeCount
  if (count <= 0) return
  const R = head.radius
  const gene = anatomy.genes.eye
  const insect = style === 'insect'
  const big = {
    mammal: 1,
    bird: 1,
    reptile: 0.85,
    spirit: 1.25,
    insect: 1.35,
    fish: 0.9,
    none: 1.1,
    soft: 1.3,
    blunt: 1.05,
  }[style]
  const size = mix(0.17, 0.25, gene) * big * (1 - 0.2 * fierce) * (count > 2 ? 0.88 : 1) * R
  // Prey look sideways, hunters ahead
  const spread =
    look?.spread ?? mix(1.02, 0.72, fierce) + (style === 'bird' ? 0.18 : insect ? 0.15 : 0)
  const height = look?.height ?? (style === 'reptile' ? 0.42 : style === 'insect' ? 0.12 : 0.24)
  const pupilShape = rand()
  const slit = style === 'reptile' || (style === 'mammal' && fierce > 0.6 && pupilShape < 0.6)
  const bar = style === 'soft' || (style === 'mammal' && fierce === 0 && pupilShape < 0.45)
  const iris = 0.86
  const pupil: readonly [number, number] = slit
    ? [0.2, 0.74]
    : bar
      ? [0.68, 0.3]
      : [mix(0.36, 0.58, 1 - fierce), mix(0.36, 0.58, 1 - fierce)]

  for (const slot of eyeSlots(count, spread, height)) {
    const sides = slot.x === 0 ? [0] : [1, -1]
    for (const side of sides) {
      print.finish((out, skin) => {
        const x = Math.sin(slot.x) * side
        const direction = headDirection(head, x, slot.y, Math.cos(slot.x))
        const spot = skin.cast(inHead(head, 0, 0.02, 0.12), direction)
        if (!spot) return
        const radius = size * slot.size
        // Look out of the head, leaning forward from where the skin faces
        const forward = normalize(addScaled(addScaled(spot.n, head.forward, 0.45), head.up, -0.1))
        const centre = addScaled(spot.p, spot.n, -radius * (insect ? 0.35 : 0.42))
        const ballBone = print.bone(head.bone, centre)
        const upperBone = print.bone(head.bone, centre)
        const lowerBone = print.bone(head.bone, centre)
        if (insect) {
          // A dark, wet dome with no lids
          ball(
            out,
            centre,
            [radius * 0.95, radius * 1.15, radius * 1.05],
            forward,
            head.up,
            [[ballBone, 1]],
            (_p, n) => ({
              color: mixColour(coat.eye.pupil, coat.eye.iris, 0.12 + 0.35 * Math.max(0, n[1])),
              gloss: 1,
            }),
            10
          )
          return
        }
        const eye = { centre, radius, forward, up: head.up, pupil, iris }
        eyeball(out, eye, coat.eye, [[ballBone, 1]])
        const under = skin.read(spot.p)
        const lidPaint = (_p: V3, n: V3) => {
          const paint = skinPaint(
            coat,
            {
              up: n[1] * 0.5,
              far: 0.12,
              fold: 0.12,
              face: 1,
              grain: print.grain * 0.4,
              flow: under.flow,
            },
            print.gloss
          )
          return paint
        }
        const rim = scale(coat.nose, 0.8)
        // Lids: how far each sits open, then how far it turns to meet the other
        const upperEdge = mix(0.72, 0.42, fierce)
        const lowerEdge = -mix(0.72, 0.6, fierce)
        // An angry brow tips the corners of the eye down toward the nose
        const tilt = side * mix(-0.08, 0.32, fierce)
        const lidUp = normalize(addScaled(head.up, cross(head.up, forward), tilt))
        const lidEye = { centre, radius, forward, up: lidUp }
        eyelid(out, lidEye, 2.2, upperEdge, [[upperBone, 1]], lidPaint, rim)
        eyelid(out, lidEye, -2.0, lowerEdge, [[lowerBone, 1]], lidPaint, rim)
        // A fixed glint: the eye turns under it, as a reflection does
        const glint = normalize(addScaled(addScaled(forward, lidUp, 0.42), [1, 0, 0], 0.22))
        ball(
          out,
          addScaled(centre, glint, radius * 1.035),
          [radius * 0.12, radius * 0.12, radius * 0.03],
          glint,
          head.up,
          [[head.bone, 1]],
          () => ({ color: [1.6, 1.6, 1.6], gloss: 1 }),
          4
        )
        const u = normalize(
          addScaled(
            lidUp,
            forward,
            -(lidUp[0] * forward[0] + lidUp[1] * forward[1] + lidUp[2] * forward[2])
          )
        )
        print.rig.eyes.push({
          ball: ballBone,
          upper: upperBone,
          lower: lowerBone,
          hinge: cross(u, forward),
          forward,
          close: [upperEdge + 0.12, -(lowerEdge + 0.12)],
        })
      })
    }
  }
}

export function mixColour(a: V3, b: V3, t: number): V3 {
  return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
}
