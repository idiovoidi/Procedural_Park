/**
 * One material for every creature. It is Three.js's standard material with a coat added in the
 * shader: the body pattern (spots, stripes, rosettes...), drawn from the skin's own resting
 * position so it is sharp at any distance and never stretches or shows a seam; the fine texture
 * of fur, scales or feathers; the line of the mouth; and a soft glow at the edges for ghostly
 * creatures. All creatures share one shader program.
 */

import type { PatternType } from '@systems/creatures/genome/types'
import * as THREE from 'three'
import { creatureLight, onCreatureLight } from './light-setting'
import type { Lay } from './relief'
import {
  LIGHT_FRAGMENT_HEAD,
  LIGHT_FRAGMENT_LOW,
  LIGHT_FRAGMENT_MODEL,
  LIGHT_FRAGMENT_SETUP,
  LIGHT_FRAGMENT_SKY,
  LIGHT_VERTEX_HEAD,
  LIGHT_VERTEX_SHADOW,
  LIGHT_VERTEX_STRAND,
  PLAIN_TOUCH,
  type SkinTouch,
  touchUniforms,
} from './skin-light'
import { normalize, type V3 } from './vec'

export type SkinKind = 'smooth' | 'fur' | 'scales' | 'feathers'

const PATTERN_ID: Record<PatternType, number> = {
  solid: 0,
  spots: 1,
  stripes: 2,
  gradient: 3,
  patches: 4,
  tiger: 5,
  leopard: 6,
}

const SKIN_ID: Record<SkinKind, number> = { smooth: 0, fur: 1, scales: 2, feathers: 3 }

const VERTEX_HEAD = /* glsl */ `
attribute vec4 coat;
attribute vec2 lip;
varying vec4 vCoat;
varying vec2 vLip;
varying vec3 vRest;
`
const VERTEX_BODY = /* glsl */ `
vCoat = coat;
vLip = lip;
vRest = position;
`

const FRAGMENT_HEAD = /* glsl */ `
uniform int uPattern;
uniform int uSkin;
uniform vec3 uPatternColor;
uniform vec3 uSeed;
uniform float uFreq;
uniform float uSize;
uniform vec3 uMouth;
uniform vec4 uRim;
uniform vec3 uMiddle;
uniform int uCells;
uniform mat3 uLay;
uniform float uTip;
uniform float uShag;
varying vec4 vCoat;
varying vec2 vLip;
varying vec3 vRest;

float cHash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}
vec3 cHash3(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}
float cNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(cHash(i), cHash(i + vec3(1, 0, 0)), f.x),
        mix(cHash(i + vec3(0, 1, 0)), cHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(cHash(i + vec3(0, 0, 1)), cHash(i + vec3(1, 0, 1)), f.x),
        mix(cHash(i + vec3(0, 1, 1)), cHash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
// Nearest and second nearest of a scatter of points, and a random number for the nearest
vec3 cToCell;
vec3 cCells(vec3 p) {
  vec3 base = floor(p - 0.5);
  float d1 = 9.0;
  float d2 = 9.0;
  float id = 0.0;
  for (int i = 0; i < 8; i++) {
    vec3 c = base + vec3(float(i & 1), float((i >> 1) & 1), float((i >> 2) & 1));
    vec3 h = cHash3(c);
    vec3 to = p - (c + 0.2 + 0.6 * h);
    float d = length(to);
    if (d < d1) { d2 = d1; d1 = d; id = h.x; cToCell = to; } else if (d < d2) d2 = d;
  }
  return vec3(d1, d2, id);
}
// The scales, feathers and tufts that relief.ts sculpts into the skin, found the same way, so
// painted edges lie on the sculpted ones
vec3 cPlates(vec3 p) {
  ivec3 base = ivec3(floor(p - 0.5));
  float d1 = 9.0;
  float d2 = 9.0;
  float id = 0.0;
  for (int i = 0; i < 8; i++) {
    ivec3 c = base + ivec3(i & 1, (i >> 1) & 1, i >> 2);
    uint h = uint(c.x * 0x27d4eb2d) ^ uint(c.y * 0x165667b1) ^ uint(c.z * 0x1b873593) ^ uint(uCells);
    h = (h ^ (h >> 15)) * 0x85ebca6bu;
    h = (h ^ (h >> 13)) * 0xc2b2ae35u;
    h ^= h >> 16;
    vec3 r = vec3(h & 1023u, (h >> 10) & 1023u, (h >> 20) & 1023u) / 1023.0;
    vec3 to = p - vec3(c) - 0.22 - 0.56 * r;
    float across = dot(to.xy, to.xy);
    float d = length(vec2(sqrt(across), to.z + uTip * across));
    if (d < d1) { d2 = d1; d1 = d; id = r.x; cToCell = to; } else if (d < d2) d2 = d;
  }
  return vec3(d1, d2, id);
}
float cEdge(float at, float v) {
  float w = max(fwidth(v), 0.02);
  return smoothstep(at - w, at + w, v);
}
float cPattern() {
  vec3 p = vRest / uSize * uFreq + uSeed;
  float flow = vCoat.w * uFreq;
  float wob = cNoise(p * 0.9) - 0.5;
  if (uPattern == 1) {
    vec3 c = cCells(p * 1.25 + wob * 0.35);
    return 1.0 - cEdge(0.2 + 0.16 * c.z, c.x);
  }
  if (uPattern == 2) return cEdge(0.15, sin(flow * 4.2 + wob * 2.2));
  if (uPattern == 3) return smoothstep(-0.4, 1.0, sin(vCoat.w * 2.1 + uSeed.x + wob * 0.5));
  if (uPattern == 4) return cEdge(0.53, cNoise(p * 0.8) * 0.75 + cNoise(p * 2.1) * 0.25);
  if (uPattern == 5) {
    float broken = cNoise(vec3(p.x * 1.4, p.y * 0.9, p.z * 0.5));
    float s = sin(flow * 5.2 + (cNoise(p * 0.7) - 0.5) * 7.0);
    return cEdge(0.42 + 0.55 * smoothstep(0.35, 0.75, broken), s);
  }
  if (uPattern == 6) {
    vec3 c = cCells(p * 1.5 + wob * 0.5);
    float gapNoise = cNoise(p * 4.0);
    float ring = cEdge(0.2, c.x) * (1.0 - cEdge(0.36, c.x)) * cEdge(0.34, gapNoise);
    return max(ring, (1.0 - cEdge(0.2, c.x)) * 0.28);
  }
  return 0.0;
}
// Shell: growth rings on plates or ribs along wing cases, worn and flecked
float cShell(out float shade) {
  vec3 p = vRest / uSize;
  float wide = fwidth(vLip.x);
  float lines = clamp(-vLip.y * 1.05 - 0.05, 0.0, 1.0) * (1.0 - smoothstep(0.2, 0.6, wide));
  float ring = 0.5 + 0.5 * cos(vLip.x * 6.2832);
  float fade = 1.0 - smoothstep(0.25, 0.9, length(fwidth(p * 45.0)));
  float fleck = (cNoise(p * 45.0) - 0.5) * fade;
  shade = (pow(ring, 3.0) * -0.26 + 0.08) * lines + fleck * 0.16 + (cNoise(p * 9.0) - 0.5) * 0.2;
  return (1.0 - pow(ring, 2.0)) * 0.55 * lines + fleck * 0.12;
}
// A random number for the scale or feather here
float cPlate = 0.0;
// Height of the fine skin texture, about -1 to 1, fading out where it would shimmer
float cGrain(out float shade) {
  vec3 p = vRest / uSize;
  shade = 0.0;
  if (uSkin == 0) {
    float fade = 1.0 - smoothstep(0.25, 0.9, length(fwidth(p * 30.0)));
    float n = fade > 0.0 ? cNoise(p * 14.0) * 0.6 + cNoise(p * 30.0) * 0.4 - 0.5 : 0.0;
    shade = n * 0.16 * fade;
    return n * 0.2 * fade;
  }
  // Everything else lies back along the body: q.z runs from the root of a hair to its tip
  vec3 q = uLay * (p + uMiddle);
  if (uSkin == 1) {
    // Fur: strands along the coat, gathered in tufts that lighten toward their tips
    vec3 s = q * vec3(2.4, 2.4, 2.1);
    float fade = 1.0 - smoothstep(0.3, 1.1, length(fwidth(s)));
    // Far away the strands are finer than a pixel
    float n = fade > 0.0 ? cNoise(s) * 0.6 + cNoise(s * vec3(2.3, 2.3, 1.7)) * 0.4 - 0.5 : 0.0;
    float far = 1.0 - smoothstep(0.35, 1.2, length(fwidth(q)));
    shade = n * 0.5 * fade + (cNoise(p * 7.0) - 0.5) * 0.12;
    if (far <= 0.0) return 0.0;
    // Strands of different lengths fray the ends of each tuft
    vec3 c = cPlates(q + vec3(0.0, 0.0, n * 1.1 * fade));
    float lie = clamp(0.5 + cToCell.z * 0.8, 0.0, 1.0);
    float whole = smoothstep(0.0, 0.3, c.y - c.x);
    shade += (lie - 0.5) * 0.3 * uShag * far;
    return n * 0.4 * fade + lie * whole * 0.16 * uShag * far;
  }
  float soft = (cNoise(p * 5.0) - 0.5) * 0.12;
  float fade = 1.0 - smoothstep(0.35, 1.1, length(fwidth(q)));
  // Too far away to tell one from the next
  shade = soft;
  if (fade <= 0.0) return 0.0;
  vec3 c = cPlates(q);
  cPlate = c.z;
  float gap = c.y - c.x;
  if (uSkin == 3) {
    // Feathers: a pale shaft with barbs running off it, shadowed where the next one covers it
    float lie = clamp(0.5 + cToCell.z * 0.85, 0.0, 1.0);
    float side = abs(cToCell.x) + abs(cToCell.y) * 0.4;
    float shaft = 1.0 - smoothstep(0.02, 0.06, side);
    float barbs = sin((cToCell.z - side * 1.3) * 60.0) * (1.0 - smoothstep(0.4, 1.4, length(fwidth(q)) * 9.0));
    float edge = smoothstep(0.0, 0.1, gap);
    shade = ((lie - 0.55) * 0.42 + (edge - 0.9) * 0.3 + shaft * 0.1 * lie + barbs * 0.05
      + (c.z - 0.5) * 0.12) * fade + soft;
    return (lie * 0.16 + 0.1) * smoothstep(0.0, 0.2, gap) * fade;
  }
  // Scales: plates with a thin dark edge, each one's rear edge raised a little
  float edge = smoothstep(0.0, 0.13, gap);
  float lie = clamp(0.5 + cToCell.z * 0.8, 0.0, 1.0);
  shade = ((edge - 0.8) * 0.4 + (cNoise(p * 60.0) - 0.5) * 0.12) * fade + soft;
  float height = edge * (0.16 + lie * 0.1);
  #if CREATURE_LIGHT > 0
    // Each one is a little domed, so each catches the light in its own place
    height -= c.x * c.x * 0.55;
  #endif
  return height * fade;
}
`

const FRAGMENT_COLOR = /* glsl */ `
float cShade;
float cHeight;
float cDeep = 1.0;
if (vLip.y < -0.005) cHeight = cShell(cShade);
else {
  cHeight = cGrain(cShade) * vCoat.z;
  cDeep = vCoat.z;
}
{
  float mask = vCoat.x > 0.01 ? cPattern() * vCoat.x : 0.0;
  // The pattern takes the light and shade of the coat under it
  float value = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  diffuseColor.rgb = mix(diffuseColor.rgb, uPatternColor * clamp(0.65 + value, 0.6, 1.25), mask);
  diffuseColor.rgb *= 1.0 + cShade * cDeep;
  float line = max(fwidth(vLip.x), 0.012);
  float lips = (1.0 - smoothstep(line * 0.7, line * 2.0, abs(vLip.x))) * max(vLip.y, 0.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, uMouth, lips);
}
`

const FRAGMENT_ROUGHNESS = /* glsl */ `
roughnessFactor = mix(roughnessFactor, 0.12, vCoat.y);
`

const FRAGMENT_NORMAL = /* glsl */ `
if (cDeep > 0.01) {
  // Tilt the surface by the slope of its texture, as a bump map does
  vec3 cPx = dFdx(-vViewPosition);
  vec3 cPy = dFdy(-vViewPosition);
  vec3 cR1 = cross(cPy, normal);
  vec3 cR2 = cross(normal, cPx);
  float cDet = dot(cPx, cR1) * faceDirection;
  float cBump = cHeight * 0.008 * uSize;
  vec3 cGrad = (dFdx(cBump) * cR1 + dFdy(cBump) * cR2) * sign(cDet) / max(abs(cDet), 1e-9);
  // Never steeper than a gentle dent, or cell edges sparkle
  cGrad *= min(1.0, 0.4 / max(length(cGrad), 1e-5));
  normal = normalize(normal - cGrad);
}
`

const FRAGMENT_RIM = /* glsl */ `
{
  float facing = abs(dot(normalize(vViewPosition), normal));
  // Without the skin's own light (skin-light.ts) every edge is helped along a little
  #if CREATURE_LIGHT > 0
    float glow = uRim.a * uTouch2.z;
  #else
    float glow = uRim.a;
  #endif
  totalEmissiveRadiance += uRim.rgb * glow * pow(1.0 - facing, 2.5);
}
`

/** Insert `code` after the first `#include <chunk>`, or throw if Three.js no longer has it. */
function after(source: string, chunk: string, code: string): string {
  const marker = `#include <${chunk}>`
  if (!source.includes(marker)) throw new Error(`creature skin: shader has no ${marker}`)
  return source.replace(marker, `${marker}\n${code}`)
}

/** Add the coat, and the light on it, to a standard material's shaders. */
export function injectCoat(shader: { vertexShader: string; fragmentShader: string }): void {
  const level = `#define CREATURE_LIGHT ${creatureLight()}\n`
  shader.vertexShader = insert(shader.vertexShader, {
    common: level + VERTEX_HEAD + LIGHT_VERTEX_HEAD,
    skinnormal_vertex: LIGHT_VERTEX_STRAND,
    begin_vertex: VERTEX_BODY,
    shadowmap_vertex: LIGHT_VERTEX_SHADOW,
  })
  const sky = '#include <lights_fragment_maps>'
  if (!shader.fragmentShader.includes(sky)) throw new Error(`creature skin: shader has no ${sky}`)
  shader.fragmentShader = insert(shader.fragmentShader.replace(sky, LIGHT_FRAGMENT_SKY), {
    common: level + FRAGMENT_HEAD + LIGHT_FRAGMENT_HEAD,
    lights_physical_pars_fragment: LIGHT_FRAGMENT_MODEL,
    color_fragment: FRAGMENT_COLOR,
    roughnessmap_fragment: FRAGMENT_ROUGHNESS,
    normal_fragment_maps: FRAGMENT_NORMAL,
    emissivemap_fragment: FRAGMENT_RIM,
    lights_physical_fragment: LIGHT_FRAGMENT_SETUP,
    aomap_fragment: LIGHT_FRAGMENT_LOW,
  })
}

function insert(source: string, code: Record<string, string>): string {
  let out = source
  for (const [chunk, added] of Object.entries(code)) out = after(out, chunk, added)
  return out
}

/** Every live creature material, so a change of graphics quality reaches them all. */
const live = new Set<THREE.Material>()
onCreatureLight(() => {
  for (const material of live) material.needsUpdate = true
})

/** Give a material the coat's shader, sharing one program per `key` and level of light. */
export function wearCoat(
  material: THREE.Material,
  key: string,
  compile: THREE.Material['onBeforeCompile']
): void {
  material.onBeforeCompile = compile
  material.customProgramCacheKey = () => `${key}-${creatureLight()}`
  live.add(material)
  material.addEventListener('dispose', () => live.delete(material))
}

export type SkinOptions = {
  pattern: PatternType
  patternColor: V3
  patternSeed: number
  skin: SkinKind
  roughness: number
  metalness: number
  /** Below 1 the creature is see-through. */
  opacity: number
  /** The creature's size multiplier, so texture and pattern scale with it. */
  size: number
  mouth: V3
  /** Where the body's middle was when it was designed, and its scatter of scales (relief.ts). */
  middle: V3
  lay: Lay
  cells: number
  /** How shaggy the coat is, 0 to 1. */
  shag: number
  /** Colour and strength of the glow around its edges. */
  rim: { color: V3; strength: number }
  glow: { color: V3; strength: number }
  /** How it answers light, where that differs from ordinary skin. */
  touch?: Partial<SkinTouch>
}

export function createSkinMaterial(options: SkinOptions): THREE.MeshStandardMaterial {
  const seeThrough = options.opacity < 1
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: options.roughness,
    metalness: options.metalness,
    transparent: seeThrough,
    opacity: options.opacity,
    emissive: new THREE.Color(...options.glow.color),
    emissiveIntensity: options.glow.strength,
  })
  const seed = options.patternSeed >>> 0
  const uniforms = {
    uPattern: { value: PATTERN_ID[options.pattern] },
    uSkin: { value: SKIN_ID[options.skin] },
    uPatternColor: { value: new THREE.Color(...options.patternColor) },
    uSeed: {
      value: new THREE.Vector3((seed % 97) + 3, ((seed >>> 7) % 89) + 5, ((seed >>> 14) % 83) + 7),
    },
    uFreq: { value: 3.6 + ((seed >>> 21) % 100) / 35 },
    uSize: { value: options.size },
    uMiddle: { value: new THREE.Vector3(...options.middle) },
    uCells: { value: options.cells },
    uLay: { value: new THREE.Matrix3().fromArray(options.lay.rows.flat()).transpose() },
    uTip: { value: options.lay.tip },
    uShag: { value: options.shag },
    uMouth: { value: new THREE.Color(...options.mouth) },
    uRim: { value: new THREE.Vector4(...options.rim.color, options.rim.strength) },
    ...touchUniforms(
      { ...PLAIN_TOUCH, ...options.touch },
      normalize(options.lay.rows[2]),
      options.size
    ),
  }
  wearCoat(material, 'creature-coat-5', (shader) => {
    Object.assign(shader.uniforms, uniforms)
    injectCoat(shader)
  })
  material.userData.coat = uniforms
  return material
}
