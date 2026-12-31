/**
 * Grows a person from their look: skin, clothes and hair as one skinned mesh and one draw. Pose
 * it with pose.ts. A second, plainer mesh is grown the first time they are seen from far away.
 */

import * as THREE from 'three'
import { Surface } from '../creature/surface'
import type { V3 } from '../creature/vec'
import { growClothes } from './clothes'
import { dressHead } from './hair'
import { growHands } from './hands'
import { growHead, headFlesh, lipSize, lipTone, MOUTH_Y } from './head'
import type { PersonLook } from './look'
import { createPersonMaterial } from './material'
import {
  BONE,
  type BoneName,
  DESIGN_HEIGHT,
  HEAD,
  type Joint,
  joints,
  type Measures,
  measure,
} from './skeleton'

export type PersonDetail = 'near' | 'far'

export type PersonModel = {
  /** Stands on y = 0, facing +z. */
  mesh: THREE.SkinnedMesh
  bones: THREE.Bone[]
  joints: Joint[]
  measures: Measures
  look: PersonLook
  /** Size compared with the height everything is designed at. */
  size: number
  setDetail(detail: PersonDetail): void
  dispose(): void
}

const FAR_DETAIL = 0.36

function growGeometry(look: PersonLook, m: Measures, detail: number): THREE.BufferGeometry {
  const surface = new Surface()
  const head = headFlesh(look, detail)
  growHead(surface, look, head)
  dressHead(surface, look, head, detail)
  growHands(surface, look, m, detail)
  growClothes(surface, look, m, detail)
  const geometry = new THREE.BufferGeometry()
  const { count } = surface
  for (const name of ['position', 'normal', 'color', 'coat', 'skinIndex', 'skinWeight'] as const) {
    const column = surface[name]
    geometry.setAttribute(name, new THREE.BufferAttribute(column.used(count), column.width))
  }
  const indices = surface.solid.concat(surface.thin)
  geometry.setIndex(
    new THREE.BufferAttribute(
      count > 65535 ? Uint32Array.from(indices) : Uint16Array.from(indices),
      1
    )
  )
  return geometry
}

/** `detail` is the mesh to start with; the other is grown when it is first asked for. */
export function buildPerson(look: PersonLook, detail: PersonDetail = 'near'): PersonModel {
  const m = measure(look.frame, look.build)
  const list = joints(m)
  const size = look.height / DESIGN_HEIGHT
  const bones = list.map((joint) => {
    const bone = new THREE.Bone()
    bone.name = joint.name
    return bone
  })
  const inverses = list.map(({ parent, at }, i) => {
    const from: V3 = parent >= 0 ? list[parent].at : [0, 0, 0]
    bones[i].position.set(at[0] - from[0], at[1] - from[1], at[2] - from[2])
    if (parent >= 0) bones[parent].add(bones[i])
    return new THREE.Matrix4().makeTranslation(-at[0], -at[1], -at[2])
  })
  const material = createPersonMaterial({
    check: new THREE.Color(look.outfit.check ?? 0xffffff),
    lips: new THREE.Color(...lipTone(look)),
    mouth: new THREE.Vector3(HEAD[1] + MOUTH_Y, HEAD[2] + 0.064, lipSize(look)),
  })
  const grown: Partial<Record<PersonDetail, THREE.BufferGeometry>> = {}
  const geometryFor = (which: PersonDetail) => {
    grown[which] ??= growGeometry(look, m, which === 'near' ? 1 : FAR_DETAIL)
    return grown[which]
  }
  const mesh = new THREE.SkinnedMesh(geometryFor(detail), material)
  mesh.name = 'person'
  mesh.scale.setScalar(size)
  mesh.add(bones[BONE.hips])
  mesh.bind(new THREE.Skeleton(bones, inverses), new THREE.Matrix4())
  // Room for any pose, so Three.js needn't skin every corner to tell whether they are in view
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.35)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return {
    mesh,
    bones,
    joints: list,
    measures: m,
    look,
    size,
    setDetail(which) {
      const geometry = geometryFor(which)
      if (mesh.geometry !== geometry) mesh.geometry = geometry
    },
    dispose() {
      for (const geometry of Object.values(grown)) geometry.dispose()
      material.dispose()
      mesh.skeleton.dispose()
      mesh.removeFromParent()
    },
  }
}

/** Put something in a person's hand (or on any other bone). It moves with them. */
export function hold(person: PersonModel, bone: BoneName, thing: THREE.Object3D): void {
  person.bones[BONE[bone]].add(thing)
}
