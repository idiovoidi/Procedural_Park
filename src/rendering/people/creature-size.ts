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
  const ring: Array<{ x: number; y: number }> = []
  for (let i = 0; i < at.count; i++) {
    if (Math.abs(at.getZ(i) - middle) <= slice)
      ring.push({ x: Math.abs(at.getX(i)), y: at.getY(i) })
  }
  if (ring.length === 0) return { side: box.max.x, back: box.max.y }
  // Its back is the top of what lies along the middle: a raised wing is out to the side. Not the
  // very top, which may be a spine.
  ring.sort((a, b) => a.x - b.x)
  const spine = ring.slice(0, Math.ceil(ring.length / 4)).map((p) => p.y)
  const back = quantile(spine, 0.9)
  const belly = quantile(spine, 0.1)
  // Its side is the widest it gets below that, unless it is wings: no trunk is much wider than deep
  const widths = ring.filter((p) => p.y > belly && p.y < back).map((p) => p.x)
  return { side: Math.min(quantile(widths, 0.9), Math.max(0.05, (back - belly) * 0.8)), back }
}

function quantile(values: number[], share: number): number {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 0
}
