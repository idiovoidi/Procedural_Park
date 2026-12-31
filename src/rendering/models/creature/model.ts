/**
 * Turns a creature's genome into one skinned mesh: design the skeleton and flesh for its body
 * plan, grow the skin over it (field.ts), add the finishing parts, and bind the lot to a
 * Three.js skeleton. Everything is built once, at spawn, and costs one or two draw calls.
 */

import type { Random } from '@core/types'
import type { Genome, PartFamily } from '@systems/creatures/genome/types'
import type { Anatomy } from '@systems/creatures/types'
import * as THREE from 'three'
import { Blueprint, type Rig, Skin } from './blueprint'
import { getSizeMultiplier } from './body-types'
import { type Coat, makeCoat, skinPaint } from './coat'
import { type FieldMesh, growField, meshField } from './field'
import { createSkinMaterial, type SkinKind } from './material'
import { growOrnaments } from './ornaments'
import { growPlan } from './plans'
import { type BodyPlace, sculpt } from './sculpt'
import { planRelief, shellLook } from './shell'
import { Surface } from './surface'
import { cross, normalize, smoothstep, type V3 } from './vec'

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
  /** The body's own skin comes first in the mesh: this many triangles. */
  skinTriangles: number
  /** How long fur grows at each vertex of that skin, 0..1 (furry creatures only). */
  furShare: Float32Array
  /** From hip to ground, which sets how long its stride is; 0 for creatures without legs. */
  legDrop: number
}

function skinKind(anatomy: Anatomy): SkinKind {
  if (anatomy.bodyPlan === 'hexapod') return 'smooth'
  if (anatomy.hasScales) return 'scales'
  switch (anatomy.archetype) {
    case 'terrestrial':
      return anatomy.bodyPlan === 'serpent' ? 'scales' : 'fur'
    case 'aerial':
      return anatomy.wingCount > 0 && anatomy.wingType === 'membrane' ? 'fur' : 'feathers'
    default:
      return 'smooth'
  }
}

function buildMaterial(
  anatomy: Anatomy,
  coat: Coat,
  size: number,
  middle: V3
): THREE.MeshStandardMaterial {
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
    middle,
    cells: anatomy.patternSeed | 0,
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
  const furShare: number[] = []
  const where: BodyPlace = { far: [], face: [], fold: [] }
  for (let i = 0; i < body.positions.length; i += 3) {
    const p: V3 = [body.positions[i], body.positions[i + 1], body.positions[i + 2]]
    const n: V3 = [body.normals[i], body.normals[i + 1], body.normals[i + 2]]
    const read = skin.read(p)
    const fold = skin.fold(p, n)
    const paint = skinPaint(
      coat,
      {
        up: n[1],
        far: read.far,
        fold,
        face: read.face,
        grain: print.grain * (1 - 0.35 * read.face),
        flow: read.flow,
        lip: read.lip,
      },
      print.gloss
    )
    surface.vertex(p, n, paint, read.pull)
    where.far.push(read.far)
    where.face.push(read.face)
    where.fold.push(fold)
    if (anatomy.furTufts) {
      furShare.push((1 - 0.72 * read.face) * (1 - smoothstep(0.35, 0.9, read.far)))
    }
  }
  for (const i of body.indices) surface.solid.push(i)
  const relief = planRelief(print)
  if (relief) {
    const fine = sculpt(surface, grid, relief, where, shellLook(print))
    surface.solid.length = 0
    for (const i of fine) surface.solid.push(i)
  }
  const skinTriangles = surface.solid.length / 3
  for (const finish of print.finishes) finish(surface, skin)

  return assemble(print, surface, buildMaterial(anatomy, coat, size, middleOf(print)), size, skinTriangles, Float32Array.from(furShare))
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
  skinTriangles: number,
  furShare: Float32Array
): CreatureModel {
  const count = surface.count
  faceOutward(surface)
  // Designed standing on the ground; the game holds creatures by the middle of the body
  const middle = middleOf(print)
  const position = surface.position.used(count)
  let floor = Infinity
  for (let i = 0; i < position.length; i++) {
    position[i] = (position[i] - middle[i % 3]) * size
    if (i % 3 === 1 && position[i] < floor) floor = position[i]
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
  const attribute = (
    name: string,
    column: { width: number; used: (n: number) => Float32Array | Uint8Array }
  ) => geometry.setAttribute(name, new THREE.BufferAttribute(column.used(count), column.width))
  attribute('normal', surface.normal)
  attribute('color', surface.color)
  attribute('coat', surface.coat)
  attribute('lip', surface.lip)
  attribute('skinIndex', surface.skinIndex)
  attribute('skinWeight', surface.skinWeight)
  const indices = surface.solid.concat(surface.thin)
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
  print.bones[0].at = middle
  const inverses: THREE.Matrix4[] = []
  print.bones.forEach((bone, i) => {
    const parent = bone.parent >= 0 ? print.bones[bone.parent].at : middle
    for (let a = 0; a < 3; a++) rest[i * 3 + a] = (bone.at[a] - parent[a]) * size
    bones[i].position.set(rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2])
    if (bone.parent >= 0) bones[bone.parent].add(bones[i])
    inverses.push(
      new THREE.Matrix4().makeTranslation(
        (middle[0] - bone.at[0]) * size,
        (middle[1] - bone.at[1]) * size,
        (middle[2] - bone.at[2]) * size
      )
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
  mesh.raycast = quickRaycast(mesh, print, bones, size)
  const leg = print.rig.legs[0]
  return {
    mesh,
    bones,
    rig: print.rig,
    rest,
    size,
    floor,
    skinTriangles,
    furShare,
    legDrop: leg && !leg.tucked ? (leg.joints[0][1] - leg.joints[3][1]) * size : 0,
  }
}

/** The middle of the body, without limbs, neck or tail. */
function middleOf(print: Blueprint): V3 {
  let low: V3 = [0, Infinity, Infinity]
  let high: V3 = [0, -Infinity, -Infinity]
  for (const f of print.flesh) {
    if (f.carve || (f.tag !== 'trunk' && f.tag !== 'bell')) continue
    low = [0, Math.min(low[1], f.min[1]), Math.min(low[2], f.min[2])]
    high = [0, Math.max(high[1], f.max[1]), Math.max(high[2], f.max[2])]
  }
  // Serpents have no trunk: hold them where the body meets the ground
  if (low[1] === Infinity) return [...print.bones[print.rig.chest].at]
  return [0, (low[1] + high[1]) / 2, (low[2] + high[2]) / 2]
}

const _sphere = new THREE.Sphere()
const _hit = new THREE.Vector3()

/**
 * Photos and aiming ask what a ray hits. Testing every skinned triangle takes milliseconds, so
 * a creature answers with a few balls that ride on its bones: its trunk, neck and head.
 */
function quickRaycast(
  mesh: THREE.SkinnedMesh,
  print: Blueprint,
  bones: THREE.Bone[],
  size: number
): THREE.SkinnedMesh['raycast'] {
  const balls: Array<{ bone: THREE.Bone; at: THREE.Vector3; radius: number }> = []
  for (const f of print.flesh) {
    if (f.carve || !['trunk', 'bell', 'neck', 'head'].includes(f.tag)) continue
    const at = print.bones[f.bone].at
    const centre = [0, 1, 2].map((a) => (f.min[a] + f.max[a]) / 2 - at[a])
    balls.push({
      bone: bones[f.bone],
      at: new THREE.Vector3(...(centre as V3)).multiplyScalar(size),
      radius: f.girth * size,
    })
  }
  for (const { bone, radius } of print.solids) {
    balls.push({ bone: bones[bone], at: new THREE.Vector3(), radius: radius * size })
  }
  return (raycaster, intersects) => {
    let best: THREE.Vector3 | null = null
    let nearest = Infinity
    for (const { bone, at, radius } of balls) {
      _sphere.center.copy(at).applyMatrix4(bone.matrixWorld)
      _sphere.radius = radius * bone.matrixWorld.getMaxScaleOnAxis()
      if (!raycaster.ray.intersectSphere(_sphere, _hit)) continue
      const distance = raycaster.ray.origin.distanceTo(_hit)
      if (distance < nearest && distance >= raycaster.near && distance <= raycaster.far) {
        nearest = distance
        best = (best ?? new THREE.Vector3()).copy(_hit)
      }
    }
    if (best) intersects.push({ distance: nearest, point: best, object: mesh })
  }
}

/** Turn any triangle that faces against its own corners' normals the right way round. */
function faceOutward(surface: Surface): void {
  const p = surface.position.data
  const n = surface.normal.data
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
