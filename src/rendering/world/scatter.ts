import * as THREE from 'three'
import { type PropKind, propDef, propGeometry, propMaterial } from './plant-library'

/** Side of the squares props are grouped by, so what is out of view costs nothing. */
const CHUNK = 50

interface Spot {
  matrix: THREE.Matrix4
  color: THREE.Color
}

const _euler = new THREE.Euler()
const _quat = new THREE.Quaternion()
const _at = new THREE.Vector3()
const _scale = new THREE.Vector3()

export interface Placement {
  x: number
  y: number
  z: number
  yaw: number
  scale: number
  tilt?: [number, number]
  stretch?: number
  /** Multiplies the prop's own colours. */
  tint?: THREE.Color
}

/**
 * Collects thousands of small things and draws them in few pieces: one instanced mesh for each
 * kind in each square of land. `cull` hides squares too far off for things of that size.
 */
export class Scatter {
  private readonly buckets = new Map<string, { kind: PropKind; variant: number; spots: Spot[] }>()
  private readonly meshes: THREE.InstancedMesh[] = []
  public readonly group = new THREE.Group()

  constructor(name: string) {
    this.group.name = name
  }

  /** `pick` (0..1) chooses which variant of the kind stands here. */
  public place(kind: PropKind, pick: number, p: Placement): void {
    const variant = Math.min(propDef(kind).variants - 1, Math.floor(pick * propDef(kind).variants))
    const key = `${kind}:${variant}:${Math.floor(p.x / CHUNK)}:${Math.floor(p.z / CHUNK)}`
    let bucket = this.buckets.get(key)
    if (!bucket) {
      bucket = { kind, variant, spots: [] }
      this.buckets.set(key, bucket)
    }
    _quat.setFromEuler(_euler.set(p.tilt?.[0] ?? 0, p.yaw, p.tilt?.[1] ?? 0, 'YXZ'))
    _at.set(p.x, p.y, p.z)
    _scale.set(p.scale, p.scale * (p.stretch ?? 1), p.scale)
    bucket.spots.push({
      matrix: new THREE.Matrix4().compose(_at, _quat, _scale),
      color: p.tint?.clone() ?? new THREE.Color(1, 1, 1),
    })
  }

  public build(): THREE.Group {
    for (const { kind, variant, spots } of this.buckets.values()) {
      const def = propDef(kind)
      const mesh = new THREE.InstancedMesh(
        propGeometry(kind, variant),
        propMaterial(kind),
        spots.length
      )
      spots.forEach((spot, i) => {
        mesh.setMatrixAt(i, spot.matrix)
        mesh.setColorAt(i, spot.color)
      })
      mesh.name = kind
      mesh.castShadow = def.shadow
      mesh.receiveShadow = true
      mesh.computeBoundingSphere()
      this.meshes.push(mesh)
      this.group.add(mesh)
    }
    this.buckets.clear()
    return this.group
  }

  /** Hide squares out of sight range. `share` shortens every range, for slow machines. */
  public cull(eye: THREE.Vector3, share = 1): void {
    for (const mesh of this.meshes) {
      const ball = mesh.boundingSphere
      if (!ball) continue
      const reach = propDef(mesh.name as PropKind).reach
      mesh.visible = ball.center.distanceTo(eye) - ball.radius < reach * share
    }
  }

  /** Frees the placements. The props' own shapes are shared and stay. */
  public dispose(): void {
    for (const mesh of this.meshes) mesh.dispose()
    this.meshes.length = 0
    this.group.removeFromParent()
  }
}
