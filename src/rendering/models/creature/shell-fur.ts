import { GAME_CONFIG } from '@core/constants'
import type { Anatomy } from '@systems/creatures/types'
import * as THREE from 'three'
import type { BodyBounds } from './sockets'

/**
 * Shell fur (trial). The body is drawn again as a stack of shells, each pushed a little further
 * out along the surface normals. A noise pattern of strand cells decides where each shell is
 * kept: every strand has its own height and thins toward its tip, so the stack reads as fur.
 *
 * All shells of one creature are a single instanced draw call that reuses the body's own
 * vertex buffers. The shells are only built the first time a furry creature comes near the
 * camera with the setting on, so with the setting off (the default) this costs nothing.
 *
 * Two things keep the fur where it belongs. Bodies stretched by their mesh scale (ellipsoids,
 * capsules) push their shells out by the same length in every direction and get round strands,
 * not long fur at the ends and oval strands. And no fur grows from skin hidden inside the skull
 * (a sculpted neck runs up into the head), so strands never poke out through the face.
 */

const FUR = GAME_CONFIG.SHELL_FUR

let enabled = false

/** Turn shell fur on or off for every creature. Takes effect on the next frame. */
export function setShellFurEnabled(on: boolean): void {
  enabled = on
}

export function isShellFurEnabled(): boolean {
  return enabled
}

/** Bodies the shells sit well on: smooth, closed and opaque. */
const SOFT_TORSOS: ReadonlySet<Anatomy['torsoShape']> = new Set([
  'sculpted',
  'sphere',
  'ellipsoid',
  'capsule',
])

/** Furry creatures with a soft, opaque body (see-through bodies don't mix with cut-out shells). */
export function wantsShellFur(
  anatomy: Pick<Anatomy, 'furTufts' | 'archetype' | 'torsoShape'>
): boolean {
  return (
    anatomy.furTufts &&
    anatomy.archetype !== 'ethereal' &&
    anatomy.archetype !== 'crystalline' &&
    SOFT_TORSOS.has(anatomy.torsoShape)
  )
}

/** How many shells to draw for a creature this far from the camera. */
export function shellsForDistance(distance: number): number {
  if (!(distance >= 0)) return 0
  if (distance <= FUR.NEAR_M) return FUR.SHELLS
  if (distance <= FUR.FAR_M) return FUR.FAR_SHELLS
  return 0
}

/**
 * Each shell's height as a share of the fur length, odd shells first: drawing only the first
 * half still spans the whole fur length, so distant fur thins out instead of getting shorter.
 */
export function shellLayers(count: number): Float32Array {
  const odd: number[] = []
  const even: number[] = []
  for (let i = 1; i <= count; i++) {
    if (i % 2 === 1) odd.push(i / count)
    else even.push(i / count)
  }
  return Float32Array.from([...odd, ...even])
}

const VERTEX_HEAD = /* glsl */ `
attribute float shellLayer;
attribute float furCut;
uniform float furLength;
uniform float furDensity;
uniform vec3 furScale;
varying float vShellLayer;
varying float vFurCut;
varying vec3 vFurCell;
`

// The mesh scale stretches the body after this push. Pushing along the normal divided by the
// scale twice (and normalized once) lands every shell the same distance out once scaled.
const VERTEX_PUSH = /* glsl */ `
vShellLayer = shellLayer;
vFurCut = furCut;
vFurCell = position * furScale * furDensity;
vec3 furDir = normalize(objectNormal) / furScale;
transformed += furDir / (furScale * length(furDir)) * shellLayer * furLength;
`

const FRAGMENT_HEAD = /* glsl */ `
uniform float furRootShade;
varying float vShellLayer;
varying float vFurCut;
varying vec3 vFurCell;
float furHash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
`

const FRAGMENT_CUT = /* glsl */ `
{
  if (vFurCut > 0.5) discard;
  float strandHeight = 0.3 + 0.7 * furHash(floor(vFurCell));
  if (vShellLayer > strandHeight) discard;
  float strandRadius = 0.5 * (1.0 - vShellLayer / strandHeight) + 0.08;
  if (length(fract(vFurCell) - 0.5) > strandRadius) discard;
}
`

const FRAGMENT_SHADE = /* glsl */ `
diffuseColor.rgb *= mix(furRootShade, 1.0, vShellLayer);
`

/** Insert `code` after the first `#include <chunk>`, or throw if three.js no longer has it. */
function after(source: string, chunk: string, code: string): string {
  const marker = `#include <${chunk}>`
  if (!source.includes(marker)) throw new Error(`shell fur: shader has no ${marker}`)
  return source.replace(marker, `${marker}\n${code}`)
}

/** Add the shell push to a standard vertex shader and the strand cut to its fragment shader. */
export function injectShellFur(shader: { vertexShader: string; fragmentShader: string }): void {
  let vertex = after(shader.vertexShader, 'common', VERTEX_HEAD)
  vertex = after(vertex, 'begin_vertex', VERTEX_PUSH)
  let fragment = after(shader.fragmentShader, 'common', FRAGMENT_HEAD)
  fragment = after(fragment, 'clipping_planes_fragment', FRAGMENT_CUT)
  fragment = after(fragment, 'color_fragment', FRAGMENT_SHADE)
  shader.vertexShader = vertex
  shader.fragmentShader = fragment
}

/** The skull ellipsoid in creature space (the head's position and its radii). */
export type Skull = {
  center: THREE.Vector3
  radii: { rx: number; ry: number; rz: number }
}

export type ShellFurOptions = {
  /** The body's half extents in creature space: sets the fur's length and strand size. */
  bounds?: BodyBounds
  /** No fur grows from skin inside the skull. */
  skull?: Skull | null
}

/**
 * The body radius the fur is sized from: the geometric mean of the body's half extents, so a
 * neck melted into a sculpted body or a stretched mesh scale doesn't make the fur longer.
 */
export function furRadius(bounds: BodyBounds): number {
  return Math.cbrt(Math.max(1e-6, bounds.hx * bounds.hy * bounds.hz))
}

/**
 * 1 for each vertex of the body whose skin lies inside the skull (its fur would poke out through
 * the head), else 0. `toCreature` takes the body's own vertices into creature space.
 */
export function furCutFor(
  positions: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  toCreature: THREE.Matrix4,
  skull: Skull | null | undefined
): Float32Array {
  const cut = new Float32Array(positions.count)
  if (!skull) return cut
  const { center, radii } = skull
  const v = new THREE.Vector3()
  for (let i = 0; i < positions.count; i++) {
    v.fromBufferAttribute(positions, i).applyMatrix4(toCreature)
    const x = (v.x - center.x) / radii.rx
    const y = (v.y - center.y) / radii.ry
    const z = (v.z - center.z) / radii.rz
    if (x * x + y * y + z * z < 1) cut[i] = 1
  }
  return cut
}

/** A body's shell fur: call `update` each frame with the creature's distance from the camera. */
export interface ShellFur {
  update(distance: number): void
  /** The shells' mesh, once built. */
  readonly mesh: THREE.Mesh | null
}

/** The torso's own mesh inside the shell group `buildTorso` returns. */
function findBodyMesh(torso: THREE.Object3D): THREE.Mesh | null {
  if ((torso as THREE.Mesh).isMesh) return torso as THREE.Mesh
  const first = torso.children[0] as THREE.Mesh | undefined
  return first?.isMesh ? first : null
}

/** Shell fur for a creature's torso, or null if the torso has no single mesh to grow it on. */
export function createShellFur(
  torso: THREE.Object3D,
  options: ShellFurOptions = {}
): ShellFur | null {
  const body = findBodyMesh(torso)
  if (!body || Array.isArray(body.material)) return null
  const bodyMesh = body
  let mesh: THREE.Mesh<THREE.InstancedBufferGeometry> | null = null

  const build = (): THREE.Mesh<THREE.InstancedBufferGeometry> => {
    const source = bodyMesh.geometry
    if (!source.boundingSphere) source.computeBoundingSphere()
    const radius = options.bounds ? furRadius(options.bounds) : (source.boundingSphere?.radius ?? 1)
    const length = FUR.LENGTH * radius
    const scale = bodyMesh.scale

    // Reuse the body's buffers: the shells only add one number per shell.
    const geometry = new THREE.InstancedBufferGeometry()
    geometry.index = source.index
    for (const name of ['position', 'normal', 'uv']) {
      const attribute = source.getAttribute(name)
      if (attribute) geometry.setAttribute(name, attribute)
    }
    geometry.setAttribute(
      'shellLayer',
      new THREE.InstancedBufferAttribute(shellLayers(FUR.SHELLS), 1)
    )
    torso.updateMatrix()
    bodyMesh.updateMatrix()
    const toCreature = new THREE.Matrix4().multiplyMatrices(torso.matrix, bodyMesh.matrix)
    const position = source.getAttribute('position')
    geometry.setAttribute(
      'furCut',
      new THREE.BufferAttribute(furCutFor(position, toCreature, options.skull), 1)
    )
    geometry.instanceCount = FUR.SHELLS
    // The fur reaches past the body, so widen the culling sphere by its length (in the mesh's
    // own units, which the smallest scale stretches least).
    if (source.boundingSphere) {
      geometry.boundingSphere = source.boundingSphere.clone()
      geometry.boundingSphere.radius += length / Math.max(1e-6, Math.min(scale.x, scale.y, scale.z))
    }

    const skin = bodyMesh.material as THREE.MeshStandardMaterial
    const material = new THREE.MeshStandardMaterial({
      map: skin.map,
      color: skin.color.clone(),
      emissive: skin.emissive.clone(),
      emissiveIntensity: skin.emissiveIntensity,
      roughness: 1,
      metalness: 0,
    })
    const uniforms = {
      furLength: { value: length },
      furDensity: { value: FUR.DENSITY / radius },
      furScale: { value: scale.clone() },
      furRootShade: { value: FUR.ROOT_SHADE },
    }
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms)
      injectShellFur(shader)
    }
    material.customProgramCacheKey = () => 'shell-fur-2'
    material.userData.shellFur = uniforms

    const shells = new THREE.Mesh(geometry, material)
    shells.name = 'shell-fur'
    shells.castShadow = false
    shells.receiveShadow = bodyMesh.receiveShadow
    // A child of the body mesh, so it follows the body's scale, turn and recentering.
    bodyMesh.add(shells)
    return shells
  }

  return {
    get mesh() {
      return mesh
    },
    update(distance: number) {
      const count = enabled ? shellsForDistance(distance) : 0
      if (count === 0) {
        if (mesh) mesh.visible = false
        return
      }
      if (!mesh) mesh = build()
      mesh.visible = true
      mesh.geometry.instanceCount = count
    },
  }
}
