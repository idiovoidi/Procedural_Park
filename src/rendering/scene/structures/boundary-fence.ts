import { TAU } from '@core/constants'
import { Kit, PAINT } from '@rendering/world/kit'
import { surfaceMaterial } from '@rendering/world/surface-material'
import { GATE_SITE, PARK_RADIUS } from '@systems/layout/park-sites'
import { WATER_LEVEL } from '@systems/terrain/terrain-height'
import * as THREE from 'three'

const BAYS = 132
const POST = 1.75

/** One bay of post-and-rail fence, a metre long, stretched to fit between posts. */
function bayGeometry(kit: Kit): THREE.BufferGeometry {
  for (const [y, sag] of [
    [0.45, 0.02],
    [0.88, -0.015],
    [1.3, 0.015],
  ]) {
    kit.box([1.04, 0.15, 0.06], { at: [0.5, y, 0.07], turn: [0, 0, sag] }, PAINT.paleOak, 'planks')
  }
  return kit.geometry()
}

function postGeometry(kit: Kit): THREE.BufferGeometry {
  kit.box([0.19, POST, 0.19], { at: [0, POST / 2 - 0.3, 0] }, PAINT.oak, 'planks', { ease: 0.05 })
  return kit.geometry()
}

/**
 * The boundary: a ranch fence over the banks round the park. It stops at the gate and at the
 * lake, where the water is boundary enough.
 */
export function buildBoundaryFence(heightAt: (x: number, z: number) => number): THREE.Group {
  const group = new THREE.Group()
  group.name = 'BoundaryFence'
  const at = (i: number) => {
    const angle = (i / BAYS) * TAU
    const x = Math.cos(angle) * PARK_RADIUS
    const z = Math.sin(angle) * PARK_RADIUS
    return new THREE.Vector3(x, heightAt(x, z), z)
  }
  const open = (p: THREE.Vector3) =>
    p.y < WATER_LEVEL - 0.35 || (p.z > 0 && Math.abs(p.x - GATE_SITE.x) < 7.6)
  const posts: THREE.Matrix4[] = []
  const bays: THREE.Matrix4[] = []
  const across = new THREE.Vector3()
  const up = new THREE.Vector3()
  const out = new THREE.Vector3()
  for (let i = 0; i < BAYS; i++) {
    const a = at(i)
    const b = at((i + 1) % BAYS)
    if (open(a)) continue
    const lean = Math.sin(i * 12.9) * 0.035
    posts.push(
      new THREE.Matrix4()
        .makeRotationFromEuler(new THREE.Euler(lean, i * 0.7, -lean))
        .setPosition(a)
    )
    if (open(b)) continue
    across.subVectors(b, a)
    out.set(a.x, 0, a.z).normalize()
    up.crossVectors(out, across).normalize()
    if (up.y < 0) up.negate()
    out.crossVectors(across, up).normalize()
    bays.push(new THREE.Matrix4().makeBasis(across, up, out).setPosition(a))
  }
  const add = (geometry: THREE.BufferGeometry, matrices: THREE.Matrix4[], name: string) => {
    const mesh = new THREE.InstancedMesh(geometry, surfaceMaterial(), matrices.length)
    matrices.forEach((m, i) => {
      mesh.setMatrixAt(i, m)
    })
    mesh.name = name
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.computeBoundingSphere()
    group.add(mesh)
  }
  add(postGeometry(new Kit()), posts, 'FencePosts')
  add(bayGeometry(new Kit()), bays, 'FenceRails')
  return group
}
