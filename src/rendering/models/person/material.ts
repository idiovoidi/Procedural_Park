/**
 * One material for every person: skin, cloth, hair, leather and metal in a single draw. What a
 * spot is made of travels with it (`STUFF` in layer.ts), and the fine weave, strands and pores are
 * drawn from its resting position, so they stay put while the person moves.
 */

import { BUMP_GLSL, patchMaterial } from '@rendering/world/world-uniforms'
import * as THREE from 'three'

const FRAGMENT_HEAD = /* glsl */ `
uniform sampler2D uNoise;
uniform vec3 uCheck;
uniform vec3 uLips;
// Middle of the mouth (height and depth), and how full the lips are
uniform vec3 uMouth;
varying vec4 vCoat;
varying vec3 vRest;
varying vec3 vRestNormal;
float pHeight;
float pRough;
float pMetal;
float pSoft;
${BUMP_GLSL}
vec4 pTri(float scale) {
  vec3 w = pow(abs(vRestNormal), vec3(4.0));
  w /= w.x + w.y + w.z;
  return texture2D(uNoise, vRest.zy * scale) * w.x + texture2D(uNoise, vRest.xz * scale) * w.y
    + texture2D(uNoise, vRest.xy * scale) * w.z;
}
`

const COLOR = /* glsl */ `
{
  int stuff = int(floor(vCoat.x + 0.5));
  vec3 c = diffuseColor.rgb;
  // 1 close up, 0 where a pixel is wider than a thread or a pore
  float near = 1.0 - smoothstep(0.0004, 0.0016, length(fwidth(vRest)));
  vec4 broad = pTri(1.7);
  pHeight = 0.0;
  pRough = 0.85;
  pMetal = 0.0;
  pSoft = 0.0;
  if (stuff == 0) {
    vec4 fine = pTri(19.0);
    vec4 mottle = pTri(5.0);
    c *= 0.93 + 0.14 * mottle.r;
    c.gb *= 0.97 + 0.06 * mottle.g;
    float mouth = 0.0;
    if (vRest.y > uMouth.x - 0.02 && vRest.y < uMouth.x + 0.02 && vRest.z > uMouth.y) {
      // Lips, drawn from where they are: full in the middle, thinning to corners that turn up
      float x = abs(vRest.x) / 0.0245;
      float y = vRest.y - uMouth.x - 0.0034 * pow(x, 1.6);
      float soft = fwidth(vRest.y) + 0.0007;
      float bow = 0.0078 - 0.0016 * exp(-x * x * 40.0);
      float tall = (y > 0.0 ? bow : 0.0098) * uMouth.z * sqrt(max(0.0, 1.0 - x * x));
      mouth = smoothstep(tall + soft, tall - soft, abs(y)) * step(x, 1.0);
      c = mix(c, uLips, 0.62 * mouth);
      float line = smoothstep(0.0006 + soft, 0.0, abs(y)) * smoothstep(1.06, 0.9, x);
      c = mix(c, uLips * 0.16, 0.85 * line);
    }
    pHeight = (fine.r + fine.g * 0.5) * 0.00045 * near * vCoat.z * (1.0 - mouth);
    pRough = mix(0.62, 0.34, vCoat.y + 0.7 * mouth) + 0.12 * (fine.b - 0.5);
    pSoft = 1.0;
  } else if (stuff == 1 || stuff == 2) {
    if (stuff == 2) {
      // Checks: bands round and down, darker where they cross
      vec2 m = vCoat.zw / 0.05;
      vec2 band = smoothstep(0.44, 0.5, abs(fract(m) - 0.5) * 1.35);
      c = mix(c, uCheck, 0.45 * band.x + 0.45 * band.y);
    }
    vec3 w = vRest * 900.0;
    float weave = sin(w.x + w.z) * sin(w.y);
    vec4 slub = pTri(8.0);
    c *= (0.88 + 0.2 * slub.r) * (0.94 + 0.12 * broad.r) * (1.0 + 0.09 * weave * near);
    pHeight = (weave * 0.00016 * near + (broad.g * 0.7 + slub.b * 0.06) * 0.0036) * (stuff == 2 ? 1.0 : vCoat.z);
    pRough = 0.92;
  } else if (stuff == 3) {
    // Strands: noise drawn out along the way hair lies
    float down = vRest.y * 9.0 + vRest.z * 6.0;
    float across = atan(vRest.x, vRest.z + 0.02) * 16.0 + vRest.x * 40.0 + vRest.z * 16.0;
    vec4 strand = texture2D(uNoise, vec2(across * 0.09, down * 0.05));
    vec4 hair = texture2D(uNoise, vec2(across * 0.31, down * 0.07));
    float s = strand.r * 0.55 + hair.g * 0.45;
    c *= mix(0.95, 0.42 + 1.15 * s, 0.35 + 0.65 * near);
    pHeight = s * 0.0009;
    pRough = 0.58;
  } else if (stuff == 4) {
    vec4 grain = pTri(11.0);
    c *= 0.72 + 0.5 * broad.r * (0.6 + 0.8 * grain.g);
    pHeight = grain.r * 0.0011 * near;
    pRough = mix(0.8, 0.45, vCoat.y);
  } else if (stuff == 5) {
    pRough = 0.08;
  } else if (stuff == 6) {
    pRough = 0.3;
    pMetal = 0.7;
  } else {
    float ring = sin(vCoat.w * 9.0) * 0.5 + 0.5;
    float strip = sin(atan(vRest.x, vRest.z + 0.008) * 110.0 + floor(vCoat.w * 1.43) * 3.14) * 0.5 + 0.5;
    c *= 0.72 + 0.38 * mix(0.7, ring * strip + 0.3, near);
    pHeight = ring * strip * 0.0009 * near;
    pRough = 0.9;
  }
  #ifdef WORLD_LOW
    pMetal = 0.0;
  #endif
  diffuseColor.rgb = c;
}
`

// Light thrown back by the ground and walls keeps people readable under an awning. Light that
// sinks into skin comes back out redder, most of all where it turns away
const SOFT = /* glsl */ `
totalEmissiveRadiance += diffuseColor.rgb * mix(vec3(0.17, 0.15, 0.115), vec3(0.05, 0.036, 0.022), uNight);
if (pSoft > 0.5) {
  float facing = saturate(dot(normalize(vViewPosition), normal));
  totalEmissiveRadiance += diffuseColor.rgb * vec3(0.075, 0.026, 0.018) * (1.0 - 0.6 * facing) * uDay;
}
`

export type PersonPaint = {
  check: THREE.Color
  lips: THREE.Color
  /** Height and depth of the mouth, and how full the lips are. */
  mouth: THREE.Vector3
}

export function createPersonMaterial(paint: PersonPaint): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide })
  return patchMaterial(material, 'person', {
    uniforms: {
      uCheck: { value: paint.check },
      uLips: { value: paint.lips },
      uMouth: { value: paint.mouth },
    },
    vertexHead: `attribute vec4 coat;
varying vec4 vCoat;
varying vec3 vRest;
varying vec3 vRestNormal;`,
    vertex: {
      begin_vertex: 'vCoat = coat; vRest = position; vRestNormal = normal;',
    },
    fragmentHead: `${FRAGMENT_HEAD}
uniform float uNight;
#define uDay (1.0 - uNight)`,
    fragment: {
      color_fragment: COLOR,
      roughnessmap_fragment: 'roughnessFactor = pRough;',
      metalnessmap_fragment: 'metalnessFactor = pMetal;',
      normal_fragment_maps:
        'normal = worldBump(normal, -vViewPosition, pHeight, 0.6, faceDirection);',
      emissivemap_fragment: SOFT,
    },
  })
}
