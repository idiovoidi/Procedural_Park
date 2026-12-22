import { GAME_CONFIG } from '@core/constants'
import type { Anatomy } from '@systems/creatures/types'
import * as THREE from 'three'
import { isShellFurEnabled } from './fur-setting'
import { injectCoat } from './material'
import type { CreatureModel } from './model'

/**
 * Shell fur (trial). The skin is drawn again as a stack of shells, each pushed a little further
 * out along the surface normals. A noise pattern of strand cells decides where each shell is
 * kept: every strand has its own height and thins toward its tip, so the stack reads as fur.
 *
 * All shells of one creature are a single instanced draw call that reuses the creature's own
 * vertex buffers and bones, so the fur bends with it and wears its pattern. The fur runs from
 * nose to tail in one coat: long on the body, short on the face, none on the nose and feet. The
 * shells are only built the first time a furry creature comes near the camera with the setting
 * on, so with the setting off (the default) this costs nothing.
 */

const FUR = GAME_CONFIG.SHELL_FUR

/** A medium creature's body radius, which the fur's length and strand size are shares of. */
const BODY_RADIUS = 0.21

/** Furry creatures with an opaque body (see-through bodies don't mix with cut-out shells). */
export function wantsShellFur(anatomy: Pick<Anatomy, 'furTufts' | 'archetype'>): boolean {
  return anatomy.furTufts && anatomy.archetype !== 'ethereal' && anatomy.archetype !== 'crystalline'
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
attribute float furShare;
uniform float furLength;
uniform float furDensity;
varying float vShellLayer;
varying float vFurShare;
varying vec3 vFurCell;
`

const VERTEX_PUSH = /* glsl */ `
vShellLayer = shellLayer;
vFurShare = furShare;
vFurCell = position * furDensity;
transformed += normalize(objectNormal) * shellLayer * furLength * furShare;
`

const FRAGMENT_HEAD = /* glsl */ `
uniform float furRootShade;
varying float vShellLayer;
varying float vFurShare;
varying vec3 vFurCell;
float furHash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
`

const FRAGMENT_CUT = /* glsl */ `
{
  if (vFurShare < 0.05) discard;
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

/** A creature's shell fur: call `update` each frame with its distance from the camera. */
export interface ShellFur {
  update(distance: number): void
  /** The shells' mesh, once built. */
  readonly mesh: THREE.SkinnedMesh | null
}

/** Shell fur over a creature's skin, sharing its vertices, bones and coat. */
export function createShellFur(model: CreatureModel): ShellFur {
  const body = model.mesh
  let shells: THREE.SkinnedMesh | null = null
  let geometry: THREE.InstancedBufferGeometry | null = null

  const build = (): THREE.SkinnedMesh => {
    const source = body.geometry
    const radius = BODY_RADIUS * model.size
    geometry = new THREE.InstancedBufferGeometry()
    // Only the skin itself grows fur, not the eyes, claws and horns that follow it in the list
    if (source.index) {
      geometry.setIndex(
        new THREE.BufferAttribute(source.index.array.slice(0, model.skinTriangles * 3), 1)
      )
    }
    for (const name of Object.keys(source.attributes)) {
      geometry.setAttribute(name, source.getAttribute(name))
    }
    const share = new Float32Array(source.getAttribute('position').count)
    share.set(model.furShare)
    geometry.setAttribute('furShare', new THREE.BufferAttribute(share, 1))
    geometry.setAttribute(
      'shellLayer',
      new THREE.InstancedBufferAttribute(shellLayers(FUR.SHELLS), 1)
    )
    geometry.instanceCount = FUR.SHELLS

    const skin = (body.material as THREE.MeshStandardMaterial[])[0]
    const material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      emissive: skin.emissive.clone(),
      emissiveIntensity: skin.emissiveIntensity,
      roughness: 1,
      metalness: 0,
    })
    const uniforms = {
      furLength: { value: FUR.LENGTH * radius },
      furDensity: { value: FUR.DENSITY / radius },
      furRootShade: { value: FUR.ROOT_SHADE },
    }
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, skin.userData.coat, uniforms)
      injectShellFur(shader)
      injectCoat(shader)
    }
    material.customProgramCacheKey = () => 'shell-fur-3'
    material.userData.shellFur = uniforms

    const mesh = new THREE.SkinnedMesh(geometry, material)
    mesh.name = 'shell-fur'
    mesh.castShadow = false
    mesh.receiveShadow = body.receiveShadow
    mesh.boundingSphere = body.boundingSphere?.clone() ?? null
    // A child of the body, moved by the same bones
    body.add(mesh)
    mesh.bind(body.skeleton, body.bindMatrix)
    return mesh
  }

  return {
    get mesh() {
      return shells
    },
    update(distance: number) {
      const count = isShellFurEnabled() ? shellsForDistance(distance) : 0
      if (count === 0) {
        if (shells) shells.visible = false
        return
      }
      if (!shells) shells = build()
      shells.visible = true
      if (geometry) geometry.instanceCount = count
    },
  }
}
