/**
 * How creature skin answers light. Three.js lights everything as one hard, even surface; this
 * replaces that part of its standard shader with what living coverings do:
 *
 * - light sinks into flesh and comes out nearby, so shade begins softly and thin parts (ears,
 *   fins, wings) glow when the sun is behind them;
 * - fur and feathers shine along the way they lie, not in a round spot, and catch a bright edge
 *   against the light;
 * - scales each shine by themselves; shell, horn, wet skin and eyes have a clear, glossy coat;
 * - cut stone lets light in and throws it back from faces inside;
 * - folds and the undersides of things get less light from the sky (light-bake.ts).
 *
 * `CREATURE_LIGHT` is the graphics level: 0 keeps Three.js's own light and only shades the folds.
 */

import type { V3 } from './vec'

export const LIGHT_VERTEX_HEAD = /* glsl */ `
attribute vec4 light;
varying vec4 vBody;
#if CREATURE_LIGHT > 0
uniform vec3 uStrand;
uniform float uSoftness;
varying vec3 vStrand;
varying vec3 vInto;
#endif
`

/** After `skinnormal_vertex`: which way the coat lies here, turned with the bones. */
export const LIGHT_VERTEX_STRAND = /* glsl */ `
vBody = light;
#if CREATURE_LIGHT > 0
{
  vec3 lie = uStrand;
  #ifdef USE_SKINNING
    lie = (skinMatrix * vec4(lie, 0.0)).xyz;
  #endif
  vStrand = (modelViewMatrix * vec4(lie, 0.0)).xyz;
}
#endif
`

/**
 * After `shadowmap_vertex`: skin facing away from the sun asks for its shadow a little nearer the
 * sun than it is. Behind a thick body that spot is still inside the body, and dark; behind an ear
 * it is out in the open, so the sun comes through. The same step softens where shade begins.
 */
export const LIGHT_VERTEX_SHADOW = /* glsl */ `
#if CREATURE_LIGHT > 0
// The line of sight, turned the way the creature is
vInto = (vec4(mvPosition.xyz, 0.0) * modelViewMatrix).xyz;
#endif
#if CREATURE_LIGHT > 0 && defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
{
  mat4 cM = directionalShadowMatrix[0];
  vec3 cSun = -normalize(vec3(cM[0].z, cM[1].z, cM[2].z));
  float cAway = 1.0 - smoothstep(-0.1, 0.3, dot(shadowWorldNormal, cSun));
  vDirectionalShadowCoord[0] += cM * vec4(cSun * uSoftness * cAway, 0.0);
}
#endif
`

export const LIGHT_FRAGMENT_HEAD = /* glsl */ `
varying vec4 vBody;
#if CREATURE_LIGHT > 0
uniform vec4 uTouch;
uniform vec4 uTouch2;
varying vec3 vStrand;
varying vec3 vInto;
#endif
`

/** After `lights_physical_pars_fragment`. */
export const LIGHT_FRAGMENT_MODEL = /* glsl */ `
#if CREATURE_LIGHT > 0
// Worked out once for the pixel, then used by every light
float cOpen;        // how much of the sky it sees
vec3 cSoft;         // how far light spreads through it, by colour
vec3 cThrough;      // colour and strength of light from behind
float cClear;       // clear coat over it (1 is a film of water), and how rough that is
float cClearRough;
vec3 cTint;         // colour of that coat's shine
float cHair;        // how much it shines like hair
vec3 cStrandDir;
float cShift;
vec3 cFuzz;         // soft light caught at the edge by fine hairs
float cGem;
vec3 cGemColor;
vec3 cInside;       // a face inside the stone
float cMilky;       // how cloudy the body is all through
vec3 cGround;       // what the ground sends back, against the sky

// The sky picture is as bright below the horizon as above it; the ground isn't
vec3 cFrom(vec3 dir, float blur) {
  return mix(cGround, vec3(1.0), smoothstep(-0.05 - blur, 0.05 + blur * 0.6, dot(viewMatrix[1].xyz, dir)));
}

float cGgx(vec3 n, vec3 h, float nl, float nv, float rough) {
  float a = rough * rough;
  return D_GGX(a, saturate(dot(n, h))) * V_GGX_SmithCorrelated(a, nl, nv);
}

void RE_Direct_Creature(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  vec3 l = directLight.direction;
  float side = dot(geometryNormal, l);
  float nl = saturate(side);
  float nv = clamp(dot(geometryNormal, geometryViewDir), 1e-4, 1.0);
  vec3 h = normalize(l + geometryViewDir);
  float vh = saturate(dot(geometryViewDir, h));
  float edge = pow(1.0 - vh, 5.0);

  // Light that went in, wandered and came out again
  vec3 soft = saturate((side + cSoft) / ((1.0 + cSoft) * (1.0 + cSoft)));
  float ahead = saturate(-dot(l, geometryViewDir));
  float ahead4 = ahead * ahead * ahead * ahead;
  float rim = 1.0 - nv;
  vec3 behind = cThrough * (0.55 * saturate(0.35 - side) + 0.9 * ahead4 + 0.35 * cMilky * rim * rim);
  reflectedLight.directDiffuse += directLight.color * RECIPROCAL_PI * (material.diffuseColor * soft + behind);

  // Shine off the surface itself
  vec3 shine = (material.specularColor + (1.0 - material.specularColor) * edge) * nl * (1.0 - cHair * 0.8)
    * cGgx(geometryNormal, h, nl, nv, material.roughness);
  if (cClear > 0.0) {
    float f = min((0.04 + 0.96 * edge) * cClear, 1.0);
    shine = shine * (1.0 - f) + cTint * f * nl * cGgx(geometryNormal, h, nl, nv, cClearRough);
  }
  if (cHair > 0.0) {
    // Hair shines in a band across the way it lies: a white one off the outside of each hair and
    // a wider, coloured one from inside it
    float lit = saturate(side * 0.8 + 0.2);
    float t1 = dot(normalize(cStrandDir + geometryNormal * (0.12 + cShift)), h);
    float t2 = dot(normalize(cStrandDir - geometryNormal * (0.16 - cShift)), h);
    float s1 = pow(max(1.0 - t1 * t1, 0.0), 14.0);
    float s2 = pow(max(1.0 - t2 * t2, 0.0), 5.0);
    shine += cHair * lit * (0.05 * s1 + 0.085 * s2 * cGemColor);
  }
  // Fine hairs at the edge, brightest with the light behind them
  shine += cFuzz * rim * sqrt(rim) * (0.28 * saturate(side + 0.35) + 2.6 * ahead * ahead * saturate(side + 0.75) * rim) * RECIPROCAL_PI;
  if (cGem > 0.0) {
    // A face inside sends the light back out, coloured by the stone it went through
    float glint = pow(saturate(dot(reflect(-l, cInside), geometryViewDir)), 22.0);
    shine += cGem * cGemColor * (0.8 * glint + 0.05);
  }
  reflectedLight.directSpecular += directLight.color * shine;
}

// What a pale fold loses it partly gets back from its own other side
vec3 cShaded(vec3 color) {
  return mix(vec3(cOpen), vec3(1.0), 0.45 * color * cOpen);
}

void RE_IndirectDiffuse_Creature(const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  float rim = 1.0 - saturate(dot(geometryNormal, geometryViewDir));
  reflectedLight.indirectDiffuse += irradiance * RECIPROCAL_PI
    * (material.diffuseColor * cShaded(material.diffuseColor) + (cThrough * 0.3 + cFuzz * 0.45 * rim * rim * rim) * cOpen);
}

void RE_IndirectSpecular_Creature(const in vec3 radiance, const in vec3 irradiance, const in vec3 clearcoatRadiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  float nv = saturate(dot(geometryNormal, geometryViewDir));
  float seen = computeSpecularOcclusion(nv, cOpen, material.roughness);
  vec2 fab = DFGApprox(geometryNormal, geometryViewDir, material.roughness);
  vec3 off = (material.specularColor * fab.x + fab.y) * (1.0 - 0.5 * cHair);
  vec3 bounce = reflect(-geometryViewDir, geometryNormal);
  // One look at the sky picture does for both layers: the sharp one if there is a clear coat
  // (LIGHT_FRAGMENT_SKY), and then the rough one under it makes do with the overall light
  vec3 shine = cClear > 0.0
    ? irradiance * RECIPROCAL_PI * cFrom(geometryNormal, 0.9) * off * cOpen
    : radiance * off * seen * cFrom(bounce, material.roughness);
  #ifdef USE_ENVMAP
  if (cClear > 0.0) {
    float f = min((0.04 + 0.96 * pow(1.0 - nv, 5.0)) * cClear, 1.0);
    shine = shine * (1.0 - f) + cTint * f * radiance * cFrom(bounce, cClearRough)
      * computeSpecularOcclusion(nv, cOpen, cClearRough);
  }
  if (cGem > 0.0) {
    shine += cGem * cGemColor * 0.55 * mix(cOpen, 1.0, 0.4) * getIBLRadiance(geometryViewDir, cInside, 0.3)
      * cFrom(reflect(-geometryViewDir, cInside), 0.2);
  }
  #endif
  reflectedLight.indirectSpecular += shine;
  RE_IndirectDiffuse_Creature(irradiance * cFrom(geometryNormal, 0.9) * (1.0 - max3(off)), geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Creature
#undef RE_IndirectDiffuse
#define RE_IndirectDiffuse RE_IndirectDiffuse_Creature
#undef RE_IndirectSpecular
#define RE_IndirectSpecular RE_IndirectSpecular_Creature
#endif
`

/** After `lights_physical_fragment`: what this pixel is made of. */
export const LIGHT_FRAGMENT_SETUP = /* glsl */ `
#if CREATURE_LIGHT > 0
{
  vec3 base = material.diffuseColor;
  float grain = vCoat.z;
  float stuff = vBody.z;
  bool shell = vLip.y < -0.005;
  // Through a coat or scales far less light comes than through bare skin
  float thin = max(vBody.y * mix(1.0, uSkin == 0 ? 0.75 : 0.35, vBody.w), uTouch.w);
  float wet = uTouch.x;
  float most = max(max3(base), 0.02);
  // The body's own colour, as light that has passed through some of it: deeper, never brighter
  vec3 deep = base * base / most;
  vec3 viewDir = normalize(vViewPosition);

  cOpen = vBody.x;
  cMilky = uTouch.w;
  cGround = vec3(0.35);
  #if NUM_HEMI_LIGHTS > 0
    cGround = hemisphereLights[0].groundColor / max(max3(hemisphereLights[0].skyColor), 1e-3);
    cGround = min(mix(cGround, vec3(dot(cGround, vec3(0.33))), 0.82) * 2.4 + 0.08, vec3(1.0));
  #endif
  cSoft = vec3(0.32, 0.17, 0.13) * uTouch.y;
  cThrough = mix(deep, vec3(most, most * 0.3, most * 0.16), uSkin == 3 ? 0.0 : uTouch.z) * thin * thin * uTouch2.y;
  #if CREATURE_LIGHT > 1
  if (vBody.y > 0.4 && vBody.w < 0.5 && uSkin != 3 && stuff < 0.1) {
    // Fine veins show against the light
    vec3 v = vRest / uSize;
    float warp = cNoise(v * 9.0);
    float line = abs(cNoise(v * 21.0 + warp * 2.5) - 0.5);
    float wide = max(fwidth(line), 0.02);
    cThrough *= 1.0 - 0.32 * (1.0 - smoothstep(wide * 0.6, wide * 2.2, line)) * vBody.y;
  }
  #endif
  cClear = 0.0;
  cClearRough = 0.3;
  cTint = vec3(1.0);
  cHair = 0.0;
  cShift = 0.0;
  cStrandDir = vec3(0.0, 1.0, 0.0);
  cFuzz = vec3(0.0);
  cGem = 0.0;
  cGemColor = deep / most;
  cInside = normal;

  if (stuff > 0.83) {
    // Cut stone: under a polished face, others lie deep inside, and shift as you walk past
    vec3 c = cCells((vRest / uSize + normalize(vInto) * 0.1) * 5.0);
    vec3 cut = cHash3(vec3(c.z * 91.0, 7.0, 3.0));
    float crack = 1.0 - smoothstep(0.0, 0.05, c.y - c.x);
    cInside = normalize(normal * 0.8 + (cut - 0.5) * 2.2);
    cGem = 0.35 + 0.65 * cut.x;
    cGemColor = mix(base, vec3(most), 0.2);
    material.diffuseColor = base * (0.42 + 0.66 * cut.y + 0.2 * crack);
    cClear = 1.0;
    cClearRough = 0.07;
    cSoft = vec3(0.3);
    cThrough = mix(base, deep, 0.5) * (0.15 + 0.3 * cut.z + 0.12 * crack);
    material.roughness = 0.4;
  } else if (stuff > 0.5) {
    // Eyes: a wet window over a coloured bowl
    material.roughness = 0.5;
    cClear = 1.0;
    cClearRough = 0.06;
    cSoft = vec3(0.35);
  } else if (stuff > 0.16) {
    // Horn, claw and beak
    material.roughness = 0.55;
    cClear = 0.55;
    cClearRough = 0.32;
    cSoft = vec3(0.25, 0.18, 0.12);
    cThrough = deep * 0.12;
  } else if (shell) {
    // Shell, and the wing cases of beetles, which change colour with the angle
    material.roughness = mix(0.62, 0.42, vCoat.y);
    cClear = 0.35 + 0.65 * vCoat.y;
    cClearRough = mix(0.36, 0.17, vCoat.y) + 0.12 * cHeight;
    cSoft = vec3(0.06);
    cThrough = vec3(0.0);
    float nv = saturate(dot(normal, viewDir));
    cTint = mix(vec3(1.0), 1.1 + 0.9 * cos(6.2832 * (nv * 0.9 + vec3(0.0, 0.33, 0.67) + uSeed.x * 0.1)), uTouch2.x);
  } else if (uSkin == 1 || uSkin == 3) {
    // Fur and feathers
    vec3 t = vStrand - normal * dot(vStrand, normal);
    float lies = length(t);
    cStrandDir = t / max(lies, 1e-4);
    cHair = (uSkin == 1 ? 1.0 : 0.75) * smoothstep(0.05, 0.4, lies) * saturate(0.35 + grain);
    // Each strand sits at its own angle, which breaks the shine into streaks
    vec3 q = uLay * (vRest / uSize + uMiddle) * (uSkin == 1 ? vec3(6.5, 6.5, 0.7) : vec3(4.0, 4.0, 0.6));
    float fade = 1.0 - smoothstep(0.35, 1.1, length(fwidth(q)));
    float strand = fade > 0.0 ? (cNoise(q) - 0.5) * fade : 0.0;
    cShift = strand * 0.55;
    material.diffuseColor *= 0.95 + strand * 0.6 * grain;
    cFuzz = mix(base, vec3(most), 0.45) * (uSkin == 1 ? 1.5 : 0.6);
    material.roughness = 0.8;
  } else if (uSkin == 2) {
    // Scales: polished in the middle, dull in the gaps, no two alike
    float plate = saturate(cHeight * 5.0);
    float own = fract(cPlate * 7.31);
    material.roughness = mix(0.8, mix(0.4, 0.55, own), plate * saturate(grain * 1.4));
    cClear = plate * saturate(grain * 1.3) * (1.3 + 0.7 * own);
    cClearRough = 0.3 + 0.12 * own;
    cSoft *= 0.45;
  } else {
    // Bare skin: oily in patches, or wet all over
    #if CREATURE_LIGHT > 1
      float patchy = cNoise(vRest / uSize * 6.0);
    #else
      float patchy = 0.5;
    #endif
    material.roughness = mix(0.5 + 0.18 * patchy, 0.42, wet);
    // Insects are polished all over
    float hard = vCoat.y * smoothstep(0.0, 0.3, uTouch2.x);
    cClear = max(max(wet, vCoat.y * 0.7), min(hard * 2.0, 1.0));
    cClearRough = mix(0.34, 0.12 + 0.12 * patchy, max(wet, min(hard * 2.0, 1.0)));
    cSoft *= 1.0 - 0.6 * hard;
    // Water darkens skin and deepens its colour; a cloudy body is palest at its thin edge
    material.diffuseColor *= mix(vec3(1.0), mix(vec3(0.95), deep / max(base, 1e-3), 0.45), wet) * (1.0 - 0.2 * cMilky);
    cFuzz = base * (0.25 * (1.0 - cClear) + 1.3 * cMilky);
  }
  material.roughness = min(material.roughness + geometryRoughness, 1.0);
  cClearRough = min(cClearRough + geometryRoughness, 1.0);
}
#endif
`

/** In place of `lights_fragment_maps`: the sky's soft light, and its reflection. */
export const LIGHT_FRAGMENT_SKY = /* glsl */ `
#if CREATURE_LIGHT > 0
  #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV)
    iblIrradiance += getIBLIrradiance(geometryNormal);
    radiance += getIBLRadiance(geometryViewDir, geometryNormal, cClear > 0.0 ? cClearRough : material.roughness);
  #endif
#else
  #include <lights_fragment_maps>
#endif
`

/** After `aomap_fragment`: on low graphics, only the folds. */
export const LIGHT_FRAGMENT_LOW = /* glsl */ `
#if CREATURE_LIGHT == 0
reflectedLight.indirectDiffuse *= vBody.x;
#endif
`

export type SkinTouch = {
  /** 0 dry, 1 always wet. */
  wet: number
  /** How far light spreads through the flesh; 1 is ordinary skin. */
  soft: number
  /** How red the light is that comes through it, 0 its own colour to 1 blood. */
  blood: number
  /** How cloudy and see-through the whole body is, 0 for ordinary flesh. */
  milky: number
  /** Whether hard shells change colour with the angle, 0..1. */
  beetle: number
  /** Whether its edges glow by themselves, 0..1. */
  ghost: number
  /** How much light thin parts let through. */
  through: number
}

export const PLAIN_TOUCH: SkinTouch = {
  wet: 0,
  soft: 1,
  blood: 0.35,
  milky: 0,
  beetle: 0,
  ghost: 0,
  through: 1,
}

/** The uniforms for a touch, and for which way the coat lies (creature space). */
export function touchUniforms(touch: SkinTouch, strand: V3, size: number) {
  return {
    uTouch: { value: [touch.wet, touch.soft, touch.blood, touch.milky] },
    uTouch2: { value: [touch.beetle, touch.through, touch.ghost, 0] },
    uStrand: { value: strand },
    uSoftness: { value: size * (0.1 + 0.45 * touch.milky) },
  }
}
