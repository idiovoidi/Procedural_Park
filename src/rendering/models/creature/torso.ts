import { HALF_PI } from '@core/constants'
import type { Random } from '@core/types'
import { BODY_PLANS } from '@systems/creatures/genome/body-plans'
import { stretch } from '@systems/creatures/genome/stretch'
import type { Anatomy } from '@systems/creatures/types'
import * as THREE from 'three'
import { getBodyTypeScale, getSizeMultiplier } from './body-types'
import { getHeadRadii } from './head'
import { neckBox, neckField, neckFor, withNeck } from './neck'
import { type CreaturePalette, createCreatureMaterial } from './palette'
import {
  type Box,
  blendIntoGrid,
  blobField,
  boundsOf,
  type Ellipsoid,
  gridFor,
  growGrid,
  meshGrid,
  type SdfMesh,
  sampleGrid,
  sampleGrownGrid,
  surfaceBox,
  trimHidden,
} from './sdf'
import { type BodyBounds, boundsFromBox, getHeadPosition, shapeForTorso } from './sockets'

export type BodyShell = {
  object: THREE.Object3D
  /** Half extents of the finished body, centered on the creature origin. */
  bounds: BodyBounds
  /** Spine segments for bodies that undulate (serpents). */
  segments: THREE.Object3D[]
}

/** Per-axis multipliers combining body type, plan proportions and individual genes. */
function getProportions(anatomy: Anatomy) {
  const bodyScale = getBodyTypeScale(anatomy.bodyType)
  const plan = BODY_PLANS[anatomy.bodyPlan].proportion
  const girth = stretch('girth', anatomy.genes.girth)
  const length = stretch('length', anatomy.genes.length)
  return {
    width: bodyScale.width * plan.width * girth,
    height: bodyScale.height * plan.height * girth,
    length: bodyScale.length * plan.length * length,
  }
}

/**
 * Build the torso in a canonical frame (length along +z, width along x, height
 * along y), then recenter it and measure its bounds for part sockets.
 */
export function buildTorso(rand: Random, anatomy: Anatomy, palette: CreaturePalette): BodyShell {
  const sizeMultiplier = getSizeMultiplier(anatomy.size)
  const p = getProportions(anatomy)
  const material = createCreatureMaterial(anatomy, palette, rand)
  const segments: THREE.Object3D[] = []
  let object: THREE.Object3D
  // The body's own box, when the mesh has parts (a neck) that sockets should ignore
  let bodyBox: THREE.Box3 | undefined

  switch (anatomy.torsoShape) {
    case 'sphere': {
      object = new THREE.Mesh(new THREE.SphereGeometry(0.6 * sizeMultiplier, 28, 28), material)
      object.scale.set(p.width, 0.9 * p.height, 1.1 * p.length)
      break
    }
    case 'ellipsoid': {
      object = new THREE.Mesh(new THREE.SphereGeometry(0.5 * sizeMultiplier, 28, 28), material)
      object.scale.set(0.7 * p.width, 0.6 * p.height, 1.3 * p.length)
      break
    }
    case 'capsule': {
      // The capsule's axis is Y; turn it to lie along z. After the turn the mesh's
      // local y scales length and local z scales height.
      object = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.4 * sizeMultiplier, 0.8 * sizeMultiplier, 8, 16),
        material
      )
      object.rotation.x = HALF_PI
      object.scale.set(p.width, p.length, p.height)
      break
    }
    case 'box': {
      object = new THREE.Mesh(
        new THREE.BoxGeometry(
          0.8 * sizeMultiplier * p.width,
          0.6 * sizeMultiplier * p.height,
          1.0 * sizeMultiplier * p.length,
          4,
          4,
          4
        ),
        material
      )
      break
    }
    case 'crystal': {
      object = new THREE.Mesh(
        new THREE.OctahedronGeometry((0.8 + rand() * 0.4) * sizeMultiplier, 1),
        material
      )
      object.scale.set(0.85 * p.width, 1.15 * p.height, 0.85 * p.length)
      break
    }
    case 'sculpted': {
      const sculpted = buildSculptedGeometry(rand, anatomy, sizeMultiplier, p)
      object = new THREE.Mesh(sculpted.geometry, material)
      bodyBox = toBox3(sculpted.bodyBox)
      break
    }
    case 'cloud': {
      object = buildCloud(rand, anatomy, palette, sizeMultiplier, p)
      break
    }
    case 'segmented': {
      object = buildSegmentedBody(rand, anatomy, material, sizeMultiplier, p, segments)
      break
    }
  }

  // Wrap and recenter so every shape sits on the creature origin. A sculpted body is measured
  // without its neck, so limbs, head and the rest sit where they would on a neckless body.
  const shell = new THREE.Group()
  shell.add(object)
  shell.updateMatrixWorld(true)
  const box = bodyBox ?? new THREE.Box3().setFromObject(shell)
  const center = box.getCenter(new THREE.Vector3())
  object.position.sub(center)
  shell.updateMatrixWorld(true)

  return { object: shell, bounds: boundsFromBox(box, shapeForTorso(anatomy.torsoShape)), segments }
}

/** Overlapping puffs on a golden-angle spiral: a loose blob with a denser core. */
function buildCloud(
  rand: Random,
  anatomy: Anatomy,
  palette: CreaturePalette,
  sizeMultiplier: number,
  p: { width: number; height: number; length: number }
): THREE.Object3D {
  const cloud = new THREE.Group()
  const material = new THREE.MeshStandardMaterial({
    color: palette.base,
    transparent: true,
    opacity: 0.7,
    metalness: 0.1,
    roughness: 0.9,
  })
  if (anatomy.genes.glow > 0) {
    material.emissive.copy(palette.accent)
    material.emissiveIntensity = 0.35 * anatomy.genes.glow
  }

  const puffs = 6 + Math.floor(rand() * 2)
  for (let i = 0; i < puffs; i++) {
    const t = i / puffs
    const angle = i * 2.4
    const ring = 0.2 + 0.9 * t
    const radius = (0.62 - 0.28 * t + rand() * 0.08) * sizeMultiplier
    const puff = new THREE.Mesh(new THREE.SphereGeometry(radius, 16, 16), material)
    puff.position.set(
      Math.cos(angle) * ring * sizeMultiplier * p.width,
      (i % 2 === 0 ? 1 : -1) * 0.2 * t * sizeMultiplier * p.height,
      Math.sin(angle) * ring * sizeMultiplier * p.length
    )
    cloud.add(puff)
  }
  return cloud
}

/**
 * A chain of overlapping spheres from head end (+z) to tail tip (-z), thickest
 * just behind the head and tapering to a point. The segments are returned so
 * the rig can ripple them.
 */
function buildSegmentedBody(
  rand: Random,
  anatomy: Anatomy,
  material: THREE.Material,
  sizeMultiplier: number,
  p: { width: number; height: number; length: number },
  segments: THREE.Object3D[]
): THREE.Object3D {
  const body = new THREE.Group()
  const count = 7 + Math.round(anatomy.genes.length * 3) + Math.floor(rand() * 2)
  const maxRadius = 0.34 * sizeMultiplier

  let z = 0
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1)
    const radius =
      maxRadius *
      (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, 0.18 + t * 0.6))) *
      (1 - 0.82 * t ** 1.6)
    const segment = new THREE.Mesh(
      new THREE.SphereGeometry(Math.max(radius, 0.04), 18, 14),
      material
    )
    segment.scale.set(p.width, p.height, 1)
    segment.position.z = z
    body.add(segment)
    segments.push(segment)
    z -= radius * 1.15 * p.length
  }
  return body
}

/** Grid cells along the longest side when meshing a sculpted body (about 2,000 triangles). */
const SCULPT_CELLS = 26

/** The neck's tube stays at least this many grid cells thick, so it never meshes with holes. */
const NECK_MIN_CELLS = 1.6

/**
 * Skin this far inside the skull (as a share of its radii) is cut from the mesh: the skull
 * hides it. A little short of the full skull, so the cut edge stays well out of sight.
 */
const SKULL_TRIM = 0.92

/**
 * The ellipsoids of a sculpted body: chest, hips, belly and sometimes a hump, sized from the
 * creature's proportions and a few rolls of its body stream. How heavy the chest is against
 * the hips, how much the belly sags and whether there is a hump give outlines the primitive
 * torsos can't: barrel-chested, pear-shaped, pot-bellied, hunched. Exported for tests.
 */
export function sculptedBodyParts(
  rand: Random,
  sizeMultiplier: number,
  p: { width: number; height: number; length: number }
): { parts: Ellipsoid[]; blend: number } {
  const w = 0.36 * sizeMultiplier * p.width
  const h = 0.3 * sizeMultiplier * p.height
  const l = 0.62 * sizeMultiplier * p.length
  const chest = 0.78 + rand() * 0.47
  const hips = 0.78 + rand() * 0.47
  const sag = rand()
  const hump = rand() < 0.35 ? 0.55 + rand() * 0.45 : 0
  const humpAt = rand() * 2 - 1

  const parts: Ellipsoid[] = [
    { center: [0, 0.08 * h, 0.42 * l], radius: [w * chest, h * chest, 0.5 * l] },
    { center: [0, -0.04 * h, -0.42 * l], radius: [0.92 * w * hips, 0.95 * h * hips, 0.48 * l] },
    {
      center: [0, -0.28 * h * sag, 0],
      radius: [w * (0.82 + 0.25 * sag), h * (0.8 + 0.2 * sag), 0.55 * l],
    },
  ]
  if (hump > 0) {
    parts.push({
      center: [0, 0.62 * h, 0.3 * l * humpAt],
      radius: [0.5 * w * hump, 0.55 * h * hump, 0.38 * l],
    })
  }
  return { parts, blend: 0.45 * Math.min(w, h) }
}

/**
 * One seamless skin from a smooth union of the sculpted body's ellipsoids (see sdf.ts), with
 * the neck melted in when the creature has a head (see neck.ts). The body is sampled and
 * measured on its own grid first, exactly as a neckless body, so its box (and with it every
 * socket and the head's place) doesn't move; the grid then grows by whole cells to take the
 * neck, reusing every sample it already has.
 */
function buildSculptedGeometry(
  rand: Random,
  anatomy: Anatomy,
  sizeMultiplier: number,
  p: { width: number; height: number; length: number }
): { geometry: THREE.BufferGeometry; bodyBox: Box } {
  const { parts, blend } = sculptedBodyParts(rand, sizeMultiplier, p)
  const body = blobField(parts, blend)
  const uvBox = boundsOf(parts, blend)
  const grid = gridFor(uvBox, SCULPT_CELLS)
  const bodySamples = sampleGrid(body, grid)
  const bodyBox = surfaceBox(bodySamples, grid)

  let mesh: SdfMesh
  if (anatomy.hasHead) {
    const thickness = 0.8 + rand() * 0.4
    const head = headCenterIn(anatomy, bodyBox)
    const skull = getHeadRadii(anatomy)
    const neck = neckFor(parts[0], head, skull, thickness, NECK_MIN_CELLS * grid.step)
    const box = neckBox(neck)
    const grown = growGrid(grid, box)
    const samples = sampleGrownGrid(body, grown, grid, bodySamples)
    blendIntoGrid(samples, grown, box, neckField(neck), neck.blend)
    // The neck's end and throat sit inside the skull: a third of the skin nobody can see
    mesh = trimHidden(meshGrid(withNeck(body, neck), samples, grown, uvBox), (x, y, z) => {
      const dx = (x - head[0]) / skull.rx
      const dy = (y - head[1]) / skull.ry
      const dz = (z - head[2]) / skull.rz
      return dx * dx + dy * dy + dz * dz < SKULL_TRIM * SKULL_TRIM
    })
  } else {
    mesh = meshGrid(body, bodySamples, grid, uvBox)
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(mesh.positions, 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(mesh.normals, 3))
  geometry.setAttribute('uv', new THREE.BufferAttribute(mesh.uvs, 2))
  geometry.setIndex(new THREE.BufferAttribute(mesh.indices, 1))
  geometry.computeBoundingSphere()
  return { geometry, bodyBox }
}

/**
 * Where the head will sit, in the sculpted field's own frame: the socket the head builder uses
 * (which is relative to the recentered body) moved back by the body's center.
 */
function headCenterIn(anatomy: Anatomy, bodyBox: Box): [number, number, number] {
  const box = toBox3(bodyBox)
  const head = getHeadPosition(anatomy, boundsFromBox(box, shapeForTorso('sculpted')))
  head.add(box.getCenter(new THREE.Vector3()))
  return [head.x, head.y, head.z]
}

function toBox3(box: Box): THREE.Box3 {
  return new THREE.Box3(new THREE.Vector3(...box.min), new THREE.Vector3(...box.max))
}
