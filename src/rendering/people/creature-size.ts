import * as THREE from 'three'

/** How big a creature's trunk is, for whoever stands beside it. */
export interface TrunkSize {
  /** From its middle to its side. */
  side: number
  /** Height of its back above the creature's own origin, which may be in the middle of it. */
  back: number
}

const known = new WeakMap<THREE.BufferGeometry, TrunkSize>()

/** Measure a creature's trunk half way along its body, at the scale it is shown. */
export function trunkSize(creature: THREE.Object3D): TrunkSize | null {
  let body: THREE.SkinnedMesh | null = null
  creature.traverse((o) => {
    if (!body && o instanceof THREE.SkinnedMesh) body = o
  })
  if (!body) return null // it hasn't grown yet
  const { geometry, scale } = body as THREE.SkinnedMesh
  let size = known.get(geometry)
  if (!size) {
    size = measure(geometry)
    known.set(geometry, size)
  }
  const s = scale.x * creature.scale.x
  return { side: size.side * s, back: size.back * s }
}

function measure(geometry: THREE.BufferGeometry): TrunkSize {
  geometry.computeBoundingBox()
  const box = geometry.boundingBox as THREE.Box3
  const at = geometry.getAttribute('position')
  const middle = (box.min.z + box.max.z) / 2
  const slice = (box.max.z - box.min.z) * 0.08
  const heights: number[] = []
  const sides: Array<[number, number]> = []
  for (let i = 0; i < at.count; i++) {
    if (Math.abs(at.getZ(i) - middle) > slice) continue
    heights.push(at.getY(i))
    sides.push([at.getY(i), Math.abs(at.getX(i))])
  }
  if (heights.length === 0) return { side: box.max.x, back: box.max.y }
  // Not the very top or widest corner, which may be a spine or the tip of a wing
  const back = quantile(heights, 0.93)
  const upper = sides.filter(([y]) => y > box.min.y + (back - box.min.y) * 0.45).map(([, x]) => x)
  return { side: quantile(upper, 0.8), back }
}

function quantile(values: number[], share: number): number {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 0
}
