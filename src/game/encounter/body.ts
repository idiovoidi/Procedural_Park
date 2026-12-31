import type { CreatureInstance } from '@systems/creatures'
import type { Body } from '@systems/encounter'
import * as THREE from 'three'
import type { CrateSize } from './crate'

/** The space a creature fills, in its own frame at its present scale. */
export interface Shape extends CrateSize {
  /** Its middle, off to the side of or ahead of where it stands. */
  side: number
  ahead: number
  /** Its lowest point below or above its own origin. */
  low: number
}

/** Until a creature has grown its body: metres across, by size. */
const ROUGH = { tiny: 0.7, small: 1, medium: 1.6, large: 2.4, huge: 3.6 } as const
/** Ignore the outermost tips of wings, tails and feelers. */
const TRIM = 0.06
const STRIDE = 5

const measured = new WeakMap<CreatureInstance, Shape>()
const sizes = new WeakMap<CreatureInstance, number>()

/** Remember how big it is now: young ones in the Kinlands are smaller than grown ones. */
export function noteSize(creature: CreatureInstance): void {
  sizes.set(creature, creature.group.scale.y)
}

/** Its own scale, whatever a crate or a blow is doing to it. */
export function sizeOf(creature: CreatureInstance): number {
  return sizes.get(creature) ?? 1
}

function spread(values: number[]): [from: number, to: number] {
  values.sort((a, b) => a - b)
  const cut = Math.floor(values.length * TRIM)
  return [values[cut], values[values.length - 1 - cut]]
}

export function shapeOf(creature: CreatureInstance): Shape {
  const whole = grownShape(creature)
  const size = sizeOf(creature)
  if (size === 1) return whole
  return {
    width: whole.width * size,
    height: whole.height * size,
    depth: whole.depth * size,
    side: whole.side * size,
    ahead: whole.ahead * size,
    low: whole.low * size,
  }
}

function grownShape(creature: CreatureInstance): Shape {
  const known = measured.get(creature)
  if (known) return known
  const skin = creature.group.children.find((o) => o instanceof THREE.SkinnedMesh)
  if (!(skin instanceof THREE.SkinnedMesh)) {
    const d = ROUGH[creature.genome.size]
    return { width: d, height: d, depth: d * 1.3, side: 0, ahead: 0, low: 0 }
  }
  const at = skin.geometry.attributes.position
  const x: number[] = []
  const y: number[] = []
  const z: number[] = []
  for (let i = 0; i < at.count; i += STRIDE) {
    x.push(at.getX(i))
    y.push(at.getY(i))
    z.push(at.getZ(i))
  }
  const [x0, x1] = spread(x)
  // Feet and crown count in full
  const [y0, y1] = [Math.min(...y), Math.max(...y)]
  const [z0, z1] = spread(z)
  const shape = {
    width: x1 - x0,
    height: y1 - y0,
    depth: z1 - z0,
    side: (x0 + x1) / 2,
    ahead: (z0 + z1) / 2,
    low: y0,
  }
  measured.set(creature, shape)
  return shape
}

/** The middle of a creature on the ground plane. */
export function middleOf(creature: CreatureInstance, shape = shapeOf(creature)) {
  const { position, rotation } = creature.group
  const s = Math.sin(rotation.y)
  const c = Math.cos(rotation.y)
  return {
    x: position.x + shape.side * c + shape.ahead * s,
    z: position.z - shape.side * s + shape.ahead * c,
  }
}

/** The part of it a thrown crate can hit. */
export function bodyOf(creature: CreatureInstance): Body {
  const shape = shapeOf(creature)
  const low = creature.group.position.y + shape.low
  return {
    ...middleOf(creature, shape),
    low,
    high: low + shape.height,
    radius: Math.max(0.35, (shape.width + shape.depth) / 4),
  }
}

/** How far it reaches ahead of where it stands: what keeps two fighters from standing in each other. */
export function reachOf(creature: CreatureInstance): number {
  const { width, depth, ahead } = shapeOf(creature)
  return Math.max(width / 2, depth / 2 + ahead) * 1.05
}
