/**
 * Turns a creature's genome into one skinned mesh: design the skeleton and flesh for its body
 * plan, grow the skin over it (field.ts), add the finishing parts, and bind the lot to a
 * Three.js skeleton. Everything is built once, at spawn, and costs one or two draw calls.
 */

import type { Random } from '@core/types'
import type { Genome, PartFamily } from '@systems/creatures/genome/types'
import type { Anatomy } from '@systems/creatures/types'
import * as THREE from 'three'
import { getSizeMultiplier } from '../body-types'
import { Blueprint, type Rig, Skin } from './blueprint'
import { type Coat, makeCoat, skinPaint } from './coat'
import { type FieldMesh, growField, meshField } from './field'
import { createSkinMaterial, type SkinKind } from './material'
import { growOrnaments } from './ornaments'
import { growPlan } from './plans'
import { Surface } from './surface'
import { cross, normalize, type V3 } from './vec'

export type CreatureModel = {
  mesh: THREE.SkinnedMesh
  bones: THREE.Bone[]
  rig: Rig
  /** Resting place of each bone relative to its parent, in creature units. */
  rest: Float32Array
  /** The creature's size multiplier, already applied to the mesh and the bones. */
  size: number
  /** Lowest point of the resting body. */
  floor: number
  /** Where shell fur grows: the triangles of the body's own skin. */
  skinTriangles: number
}

function skinKind(anatomy: Anatomy): SkinKind {
  if (anatomy.hasScales) return 'scales'
  switch (anatomy.archetype) {
    case 'terrestrial':
      return anatomy.bodyPlan === 'hexapod' || anatomy.bodyPlan === 'serpent' ? 'scales' : 'fur'
    case 'aerial':
      return anatomy.wingCount > 0 && anatomy.wingType === 'membrane' ? 'fur' : 'feathers'
    default:
      return 'smooth'
  }
}

function buildMaterial(anatomy: Anatomy, coat: Coat, size: number): THREE.MeshStandardMaterial {
  const { archetype, genes } = anatomy
  const spirit = archetype === 'ethereal'
  const crystal = archetype === 'crystalline'
  const wet = archetype === 'aquatic'
  return createSkinMaterial({
    pattern: anatomy.pattern,
    patternColor: coat.pattern,
    patternSeed: anatomy.patternSeed,
    skin: skinKind(anatomy),
    roughness: wet ? 0.38 : crystal ? 0.32 : spirit ? 0.6 : 0.82,
    metalness: crystal ? 0.25 : 0,
    opacity: spirit ? 0.86 : 1,
    size,
    mouth: coat.mouth,
    rim: {
      color: spirit ? coat.accent : coat.belly,
      strength: spirit ? 0.75 : crystal ? 0.22 : wet ? 0.12 : 0.07,
    },
    glow: spirit
      ? { color: coat.body, strength: 0.12 + 0.2 * genes.glow }
      : { color: coat.accent, strength: 0.16 * genes.glow },
  })
}

export function buildCreatureModel(
  genome: Genome,
  anatomy: Anatomy,
  roll: (family: PartFamily) => Random
): CreatureModel {
  const size = getSizeMultiplier(anatomy.size)
  const looks = roll('surface')
  const coat = makeCoat(genome.palette, anatomy.archetype, {
    points: looks(),
    pale: looks(),
    horn: looks(),
    eye: looks(),
  })
  const print = new Blueprint(anatomy, coat, roll)
  print.bone(-1, [0, 0, 0])
  growPlan(print)
  growOrnaments(print)

  const surface = new Surface()
  const grid = growField(print.flesh, print.step, print.focus)
  const body = meshField(grid)
  const skin = new Skin(print, grid)
  if (print.faceted) breakIntoFacets(body)
  for (let i = 0; i < body.positions.length; i += 3) {
    const p: V3 = [body.positions[i], body.positions[i + 1], body.positions[i + 2]]
    const n: V3 = [body.normals[i], body.normals[i + 1], body.normals[i + 2]]
    const read = skin.read(p)
    const paint = skinPaint(
      coat,
      {
        up: n[1],
        far: read.far,
        fold: skin.fold(p, n),
        face: read.face,
        grain: print.grain * (1 - 0.35 * read.face),
        flow: read.flow,
        lip: read.lip,
      },
      print.gloss
    )
    surface.vertex(p, n, paint, read.pull)
  }
  for (const i of body.indices) surface.solid.push(i)
  const skinTriangles = surface.solid.length / 3
  for (const finish of print.finishes) finish(surface, skin)

  return assemble(print, surface, buildMaterial(anatomy, coat, size), size, skinTriangles)
}

/** Give every triangle its own corners and one flat normal, in place. */
function breakIntoFacets(body: FieldMesh): void {
  const { positions: p, indices } = body
  const positions: number[] = []
  const normals: number[] = []
  for (let t = 0; t < indices.length; t += 3) {
    const [a, b, c] = [indices[t] * 3, indices[t + 1] * 3, indices[t + 2] * 3]
    const u: V3 = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]]
    const v: V3 = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]]
    const n = normalize(cross(u, v))
    for (const i of [a, b, c]) {
      positions.push(p[i], p[i + 1], p[i + 2])
      normals.push(...n)
    }
  }
  body.positions = positions
  body.normals = normals
  body.indices = Array.from({ length: positions.length / 3 }, (_, i) => i)
}

function assemble(
  print: Blueprint,
  surface: Surface,
  material: THREE.MeshStandardMaterial,
  size: number,
  skinTriangles: number
): CreatureModel {
  const count = surface.count
  const position = new Float32Array(count * 3)
  let floor = Infinity
  for (let i = 0; i < position.length; i++) {
    position[i] = surface.position[i] * size
    if (i % 3 === 1 && position[i] < floor) floor = position[i]
  }
  faceOutward(surface)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(surface.normal), 3))
  geometry.setAttribute('color', new THREE.BufferAttribute(Float32Array.from(surface.color), 3))
  geometry.setAttribute('coat', new THREE.BufferAttribute(Float32Array.from(surface.coat), 4))
  geometry.setAttribute('lip', new THREE.BufferAttribute(Float32Array.from(surface.lip), 2))
  geometry.setAttribute(
    'skinIndex',
    new THREE.BufferAttribute(Uint8Array.from(surface.skinIndex), 4)
  )
  geometry.setAttribute(
    'skinWeight',
    new THREE.BufferAttribute(Float32Array.from(surface.skinWeight), 4)
  )
  const indices = [...surface.solid, ...surface.thin]
  geometry.setIndex(
    new THREE.BufferAttribute(
      count > 65535 ? Uint32Array.from(indices) : Uint16Array.from(indices),
      1
    )
  )
  const materials: THREE.Material[] = [material]
  geometry.addGroup(0, surface.solid.length, 0)
  if (surface.thin.length > 0) {
    geometry.addGroup(surface.solid.length, surface.thin.length, 1)
    const both = material.clone()
    both.side = THREE.DoubleSide
    both.onBeforeCompile = material.onBeforeCompile
    both.customProgramCacheKey = material.customProgramCacheKey
    materials.push(both)
  }

  const bones = print.bones.map(() => new THREE.Bone())
  const rest = new Float32Array(bones.length * 3)
  const inverses: THREE.Matrix4[] = []
  print.bones.forEach((bone, i) => {
    const parent = bone.parent >= 0 ? print.bones[bone.parent].at : [0, 0, 0]
    for (let a = 0; a < 3; a++) rest[i * 3 + a] = (bone.at[a] - parent[a]) * size
    bones[i].position.set(rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2])
    if (bone.parent >= 0) bones[bone.parent].add(bones[i])
    inverses.push(
      new THREE.Matrix4().makeTranslation(-bone.at[0] * size, -bone.at[1] * size, -bone.at[2] * size)
    )
  })
  const mesh = new THREE.SkinnedMesh(geometry, materials)
  mesh.name = 'creature'
  mesh.add(bones[0])
  mesh.bind(new THREE.Skeleton(bones, inverses), new THREE.Matrix4())
  // The resting outline plus room to move: Three.js would otherwise skin every vertex to cull
  geometry.computeBoundingSphere()
  if (geometry.boundingSphere) {
    mesh.boundingSphere = geometry.boundingSphere.clone()
    mesh.boundingSphere.radius *= 1.25
  }
  return { mesh, bones, rig: print.rig, rest, size, floor, skinTriangles }
}

/** Turn any triangle that faces against its own corners' normals the right way round. */
function faceOutward(surface: Surface): void {
  const { position: p, normal: n } = surface
  for (const list of [surface.solid, surface.thin]) {
    for (let t = 0; t < list.length; t += 3) {
      const a = list[t] * 3
      const b = list[t + 1] * 3
      const c = list[t + 2] * 3
      const ux = p[b] - p[a]
      const uy = p[b + 1] - p[a + 1]
      const uz = p[b + 2] - p[a + 2]
      const vx = p[c] - p[a]
      const vy = p[c + 1] - p[a + 1]
      const vz = p[c + 2] - p[a + 2]
      const d =
        (uy * vz - uz * vy) * (n[a] + n[b] + n[c]) +
        (uz * vx - ux * vz) * (n[a + 1] + n[b + 1] + n[c + 1]) +
        (ux * vy - uy * vx) * (n[a + 2] + n[b + 2] + n[c + 2])
      if (d < 0) {
        const swap = list[t + 1]
        list[t + 1] = list[t + 2]
        list[t + 2] = swap
      }
    }
  }
}
