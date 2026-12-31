import type { Path } from '@systems/encounter'
import * as THREE from 'three'

const MAX_DOTS = 60
const BONE = new THREE.Color(0xf3eedb)
const MARKER = new THREE.Color(0xf6c945)

const _m = new THREE.Matrix4()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()
const _q = new THREE.Quaternion()

/** The dotted line a crate will fly along, and a ring where it comes down. */
export class ThrowArc {
  private readonly dots: THREE.InstancedMesh
  private readonly ring: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>
  private readonly paint = new THREE.MeshBasicMaterial({
    color: BONE,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  })

  constructor(scene: THREE.Scene) {
    this.dots = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), this.paint, MAX_DOTS)
    this.dots.frustumCulled = false
    this.ring = new THREE.Mesh(
      // A flat ring: a torus with two sides, which the game has loaded already
      new THREE.TorusGeometry(0.93, 0.07, 2, 40).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: BONE,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      })
    )
    this.dots.name = 'ThrowArc'
    this.ring.name = 'ThrowRing'
    scene.add(this.dots, this.ring)
    this.hide()
  }

  /**
   * Draw `path`. `ring` is where to put the ring and how wide: round the feet of the creature it
   * would catch, or where the crate lands.
   */
  public show(
    path: Path<unknown>,
    eye: THREE.Vector3,
    ring: { x: number; y: number; z: number; radius: number } | null
  ): void {
    const onTarget = path.landing.on === 'creature'
    const color = onTarget ? MARKER : BONE
    this.paint.color.copy(color)
    this.ring.material.color.copy(color)
    let n = 0
    for (const p of path.points) {
      const away = eye.distanceTo(_p.set(p.x, p.y, p.z))
      // The first stretch would hang in front of the eye
      if (away < 1.6 || n >= MAX_DOTS) continue
      _m.compose(_p, _q, _s.setScalar(0.024 + away * 0.0042))
      this.dots.setMatrixAt(n++, _m)
    }
    this.dots.count = n
    this.dots.instanceMatrix.needsUpdate = true
    this.dots.visible = n > 0
    this.ring.visible = ring !== null
    if (ring) {
      this.ring.position.set(ring.x, ring.y + 0.06, ring.z)
      this.ring.scale.setScalar(ring.radius)
    }
  }

  public hide(): void {
    this.dots.visible = false
    this.ring.visible = false
  }
}
