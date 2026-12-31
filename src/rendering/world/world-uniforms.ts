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
  /** What the land is made of: soil dark and light, stone dark and light, beach (linear RGB). */
  uEarth: { value: Array.from({ length: 5 }, () => new THREE.Color()) },
  /** What settles on rocks: its colour, and how much (0 none, 1 moss, 2 snow). */
  uCap: { value: new THREE.Vector4() },
  /** How mineral the turf is (0 grass, 1 snow, sand or ash), its glitter, wind ripples, lava. */
  uCrust: { value: new THREE.Vector4() },
  /** 1 where water darkens the shore. */
  uWet: { value: 1 },
}

// Lamps that are off or out of reach still cost every pixel their full share of light maths;
// Three.js already works out which those are, so skip them
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace(
  /(getPointLightInfo\([^;]*;[\s\S]*?)RE_Direct\(/,
  '$1if ( directLight.visible ) RE_Direct('
)

/**
 * Light for surfaces with no shine worth the cost: no highlight from the sun, and only the soft
 * glow of the sky. Grass and leaves always use it; with `WORLD_LOW` everything here does.
 */
const MATTE_GLSL = /* glsl */ `
void RE_Direct_Matte(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  float facing = saturate(dot(geometryNormal, directLight.direction));
  reflectedLight.directDiffuse += facing * directLight.color * BRDF_Lambert(material.diffuseColor);
}
void RE_IndirectSpecular_Matte(const in vec3 radiance, const in vec3 irradiance, const in vec3 clearcoatRadiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  reflectedLight.indirectDiffuse += material.diffuseColor * irradiance * RECIPROCAL_PI;
}
#if defined(WORLD_LOW) || defined(WORLD_MATTE)
  #undef RE_Direct
  #define RE_Direct RE_Direct_Matte
  #undef RE_IndirectSpecular
  #define RE_IndirectSpecular RE_IndirectSpecular_Matte
#endif
`

/** Every live world material, so a change of graphics quality reaches them all. */
type Defined = THREE.Material & { defines?: Record<string, unknown> }
const patched = new Set<Defined>()
let low = false

const setDefine = (material: Defined, name: string, on: boolean) => {
  material.defines ??= {}
  if (on) material.defines[name] = ''
  else delete material.defines[name]
}

/**
 * Switch the world's shaders between the full look and a plain one for slow machines: flat light,
 * no bumps and fewer textures.
 */
export function setPlainWorld(plain: boolean): void {
  if (plain === low) return
  low = plain
  for (const material of patched) {
    setDefine(material, 'WORLD_LOW', low)
    material.needsUpdate = true
  }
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
  /** No shine, at any quality. */
  matte?: boolean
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
    fragment = insertAfter(fragment, 'lights_physical_pars_fragment', MATTE_GLSL)
    for (const [chunk, code] of Object.entries(patch.fragment ?? {})) {
      fragment = insertAfter(fragment, chunk, code)
    }
    shader.vertexShader = vertex
    shader.fragmentShader = fragment
  }
  material.customProgramCacheKey = () => `world-${key}`
  if (patch.matte) setDefine(material, 'WORLD_MATTE', true)
  if (low) setDefine(material, 'WORLD_LOW', true)
  patched.add(material)
  material.addEventListener('dispose', () => patched.delete(material))
  return material
}

/** GLSL: tilt `normal` by the slope of a height worked out per pixel, as a bump map does. */
export const BUMP_GLSL = /* glsl */ `
vec3 worldBump(vec3 n, vec3 viewPos, float h, float most, float face) {
  #ifdef WORLD_LOW
    return n;
  #else
  vec3 px = dFdx(viewPos);
  vec3 py = dFdy(viewPos);
  vec3 r1 = cross(py, n);
  vec3 r2 = cross(n, px);
  float det = dot(px, r1) * face;
  vec3 grad = (dFdx(h) * r1 + dFdy(h) * r2) * sign(det) / max(abs(det), 1e-7);
  return normalize(n - grad * min(1.0, most / max(length(grad), 1e-5)));
  #endif
}
`
