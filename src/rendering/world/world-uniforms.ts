import * as THREE from 'three'
import { noiseTexture } from './noise-texture'

/**
 * Values shared by every world shader (ground, grass, leaves, water, buildings, sky). They are the
 * same objects in every material, so changing one here changes the whole park at once.
 */
export const worldUniforms = {
  uTime: { value: 0 },
  /** 0 by day, 1 by night. */
  uNight: { value: 0 },
  uNoise: { value: noiseTexture() },
  /** Ground colour of the living surface (square root of linear RGB) and how rocky it is. */
  uGroundTint: { value: null as THREE.Texture | null },
  /** Bare earth, paving, lamplight and grass height, from above. */
  uGroundMask: { value: null as THREE.Texture | null },
  /** Height of the ground, in metres. */
  uGroundHeight: { value: null as THREE.Texture | null },
  /** Side of the square of land those three textures cover, in metres. */
  uMapSize: { value: 300 },
  /** Warm light of the park lamps, for the pools baked into the ground mask. */
  uLampColor: { value: new THREE.Color(1, 0.72, 0.38) },
  uSkyColor: { value: new THREE.Color(0x87b8dc) },
}

type Shader = Parameters<THREE.Material['onBeforeCompile']>[0]

/** Insert `code` straight after `#include <chunk>`, or throw if Three.js no longer has it. */
export function insertAfter(source: string, chunk: string, code: string): string {
  const marker = `#include <${chunk}>`
  if (!source.includes(marker)) throw new Error(`world shader: no ${marker}`)
  return source.replace(marker, `${marker}\n${code}`)
}

export interface ShaderPatch {
  /** Declarations for each stage. */
  vertexHead?: string
  fragmentHead?: string
  /** Code to add after a named Three.js chunk of each stage. */
  vertex?: Record<string, string>
  fragment?: Record<string, string>
  uniforms?: Record<string, THREE.IUniform>
}

/** Extend a standard material's shaders with world code, sharing one program per `key`. */
export function patchMaterial<T extends THREE.Material>(
  material: T,
  key: string,
  patch: ShaderPatch
): T {
  material.onBeforeCompile = (shader: Shader) => {
    Object.assign(shader.uniforms, worldUniforms, patch.uniforms)
    let vertex = insertAfter(shader.vertexShader, 'common', patch.vertexHead ?? '')
    for (const [chunk, code] of Object.entries(patch.vertex ?? {})) {
      vertex = insertAfter(vertex, chunk, code)
    }
    let fragment = insertAfter(shader.fragmentShader, 'common', patch.fragmentHead ?? '')
    for (const [chunk, code] of Object.entries(patch.fragment ?? {})) {
      fragment = insertAfter(fragment, chunk, code)
    }
    shader.vertexShader = vertex
    shader.fragmentShader = fragment
  }
  material.customProgramCacheKey = () => `world-${key}`
  return material
}

/** GLSL: tilt `normal` by the slope of a height worked out per pixel, as a bump map does. */
export const BUMP_GLSL = /* glsl */ `
vec3 worldBump(vec3 n, vec3 viewPos, float h, float most, float face) {
  vec3 px = dFdx(viewPos);
  vec3 py = dFdy(viewPos);
  vec3 r1 = cross(py, n);
  vec3 r2 = cross(n, px);
  float det = dot(px, r1) * face;
  vec3 grad = (dFdx(h) * r1 + dFdy(h) * r2) * sign(det) / max(abs(det), 1e-7);
  return normalize(n - grad * min(1.0, most / max(length(grad), 1e-5)));
}
`
