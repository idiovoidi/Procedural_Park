/**
 * The bones of a person, at a standing height of 1.73 m, facing +z. They rest standing with the
 * arms held a little out from the sides, every bone unrotated. Right is +x.
 */

import { cross, normalize, sub, type V3 } from '../creature/vec'

/** Height everything is designed at; the finished figure is scaled to its own. */
export const DESIGN_HEIGHT = 1.73

const NAMES = [
  'hips',
  'spine',
  'chest',
  'neck',
  'head',
  'jaw',
  'brows',
  'eyeR',
  'eyeL',
  'lidR',
  'lidL',
  'armR',
  'foreR',
  'handR',
  'knuckleR',
  'fingerR',
  'armL',
  'foreL',
  'handL',
  'knuckleL',
  'fingerL',
  'thighR',
  'shinR',
  'footR',
  'thighL',
  'shinL',
  'footL',
] as const
export type BoneName = (typeof NAMES)[number]

export const BONE = Object.fromEntries(NAMES.map((name, i) => [name, i])) as Record<
  BoneName,
  number
>

export type Joint = { name: BoneName; parent: number; at: V3 }

/** Middle of the head, level with the eyes. */
export const HEAD: V3 = [0, 1.606, 0.014]
export const EYE: V3 = [0.0315, HEAD[1] - 0.001, HEAD[2] + 0.0745]
export const EYE_RADIUS = 0.0122

export type Measures = {
  shoulder: V3
  elbow: V3
  wrist: V3
  knuckle: V3
  hip: V3
  knee: V3
  ankle: V3
  /** Which way the right hand points at rest, and which side its thumb is on. */
  handPoint: V3
  handThumb: V3
}

/** Joints of the right side for a frame of 0 (narrow shoulders) to 1 (broad). */
export function measure(frame: number, build: number): Measures {
  const shoulder: V3 = [0.146 + 0.03 * frame + 0.008 * build, 1.392, -0.016]
  const elbow: V3 = [shoulder[0] + 0.15 + 0.02 * build, 1.172, -0.022]
  const wrist: V3 = [elbow[0] + 0.105, 0.948, 0.03]
  const handPoint = normalize([0.36, -0.93, 0.12])
  // Thumbs forward, palms to the thighs
  const handThumb = normalize(cross(handPoint, cross([0, 0, 1], handPoint)))
  const knuckle: V3 = [
    wrist[0] + handPoint[0] * 0.088,
    wrist[1] + handPoint[1] * 0.088,
    wrist[2] + handPoint[2] * 0.088,
  ]
  const hip: V3 = [0.09 - 0.008 * frame + 0.008 * build, 0.915, -0.004]
  return {
    shoulder,
    elbow,
    wrist,
    knuckle,
    hip,
    knee: [hip[0] + 0.004, 0.495, 0.008],
    ankle: [hip[0] + 0.008, 0.085, -0.028],
    handPoint,
    handThumb,
  }
}

const mirror = (p: V3): V3 => [-p[0], p[1], p[2]]

export function joints(m: Measures): Joint[] {
  const list: Joint[] = []
  const add = (name: BoneName, parent: BoneName | null, at: V3) => {
    if (BONE[name] !== list.length) throw new Error(`person: bone ${name} out of order`)
    list.push({ name, parent: parent ? BONE[parent] : -1, at })
  }
  add('hips', null, [0, 0.945, 0])
  add('spine', 'hips', [0, 1.055, -0.005])
  add('chest', 'spine', [0, 1.2, -0.01])
  add('neck', 'chest', [0, 1.455, -0.026])
  add('head', 'neck', [0, 1.53, -0.012])
  add('jaw', 'head', [0, HEAD[1] - 0.028, HEAD[2] - 0.004])
  add('brows', 'head', [0, HEAD[1] + 0.02, HEAD[2] + 0.07])
  add('eyeR', 'head', EYE)
  add('eyeL', 'head', mirror(EYE))
  add('lidR', 'head', EYE)
  add('lidL', 'head', mirror(EYE))
  const finger: V3 = [
    m.knuckle[0] + m.handPoint[0] * 0.042,
    m.knuckle[1] + m.handPoint[1] * 0.042,
    m.knuckle[2] + m.handPoint[2] * 0.042,
  ]
  for (const side of ['R', 'L'] as const) {
    const at = side === 'R' ? (p: V3) => p : mirror
    add(`arm${side}`, 'chest', at(m.shoulder))
    add(`fore${side}`, `arm${side}`, at(m.elbow))
    add(`hand${side}`, `fore${side}`, at(m.wrist))
    add(`knuckle${side}`, `hand${side}`, at(m.knuckle))
    add(`finger${side}`, `knuckle${side}`, at(finger))
  }
  for (const side of ['R', 'L'] as const) {
    const at = side === 'R' ? (p: V3) => p : mirror
    add(`thigh${side}`, 'hips', at(m.hip))
    add(`shin${side}`, `thigh${side}`, at(m.knee))
    add(`foot${side}`, `shin${side}`, at(m.ankle))
  }
  return list
}

/** Unit vector from `a` to `b`. */
export const toward = (a: V3, b: V3): V3 => normalize(sub(b, a))
