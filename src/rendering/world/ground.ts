import { WATER_LEVEL } from '@systems/terrain/terrain-height'
import * as THREE from 'three'
import { BUMP_GLSL, patchMaterial } from './world-uniforms'

/**
 * GLSL shared by the ground and the grass on it, so a blade is always the colour of the turf it
 * grows from: the living surface's colour at a spot, with dry and lush patches.
 */
export const TURF_GLSL = /* glsl */ `
uniform sampler2D uNoise;
uniform sampler2D uGroundTint;
uniform sampler2D uGroundMask;
uniform float uMapSize;
uniform float uNight;
uniform float uTime;
uniform vec3 uLampColor;
uniform vec3 uEarth[5];
uniform vec4 uCrust;
uniform float uWet;
vec3 turfColor(vec3 tint, float broad, float mid) {
  vec3 c = tint * tint;
  c *= 0.66 + 0.62 * mid;
  // Grass yellows and greens in patches; snow, sand and ash only lighten and darken
  vec3 dry = c * mix(vec3(1.42, 1.14, 0.72), vec3(1.1), uCrust.x);
  vec3 lush = c * mix(vec3(0.72, 0.98, 0.7), vec3(0.86, 0.88, 0.92), uCrust.x);
  return mix(mix(lush, c, smoothstep(0.25, 0.5, broad)), dry, smoothstep(0.52, 0.8, broad) * 0.75);
}
`

const HEAD = /* glsl */ `
${TURF_GLSL}
${BUMP_GLSL}
varying vec3 vWorld;
varying vec3 vWorldUp;
float gHeight;
float gWet;
float gLamp;
float gLava;

vec2 gHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy);
}

// Irregular flagstones: distance to the joint, and a random number for the stone
vec2 gStones(vec2 p) {
  vec2 base = floor(p);
  float d1 = 9.0;
  float d2 = 9.0;
  float id = 0.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 c = base + vec2(float(x), float(y));
      vec2 h = gHash(c);
      vec2 to = c + 0.18 + 0.64 * h - p;
      float d = max(abs(to.x), abs(to.y)) * 0.45 + length(to) * 0.55;
      if (d < d1) { d2 = d1; d1 = d; id = h.x; } else if (d < d2) d2 = d;
    }
  }
  return vec2(d2 - d1, id);
}
`

const COLOR = /* glsl */ `
{
  vec2 p = vWorld.xz;
  vec2 at = p / uMapSize + 0.5;
  #ifdef FOG_EXP2
    // The sea has cliffs: grain them from the side, not in streaks from above
    if (vWorldUp.y < 0.7) p = vec2(abs(vWorldUp.x) > abs(vWorldUp.z) ? vWorld.z : vWorld.x, vWorld.y);
  #endif
  vec4 tint = texture2D(uGroundTint, at);
  vec4 mask = texture2D(uGroundMask, at);
  vec4 broad = texture2D(uNoise, p * 0.019);
  vec4 mid = texture2D(uNoise, p * 0.115 + 0.37);
  vec4 fine = texture2D(uNoise, p * 0.62);
  #ifdef WORLD_LOW
    vec4 grain = fine;
  #else
    vec4 grain = texture2D(uNoise, p * 2.7 + 0.11);
  #endif
  float far = smoothstep(25.0, 130.0, length(vViewPosition));

  vec3 turf = turfColor(tint.rgb, broad.r, mid.r);
  float even = 1.0 - 0.72 * uCrust.x;
  turf *= 1.0 + (0.42 * fine.g - 0.2 + (grain.g - 0.5) * 0.3 * (1.0 - far)) * even;

  float ripple = 0.0;
  if (uCrust.x > 0.0) {
    // The wind's own marks, and here and there a grain that catches the light
    float drift = broad.r * 9.0 + mid.g * 2.5;
    ripple = sin(p.x * 2.6 + p.y * 1.1 + drift) * uCrust.z * (1.0 - far);
    turf *= 1.0 + ripple * 0.07;
    vec2 cell = floor(p * 26.0);
    float near = 1.0 - smoothstep(4.0, 16.0, length(vViewPosition));
    turf += step(0.985, gHash(cell).x) * smoothstep(0.35, 0.1, length(fract(p * 26.0) - 0.5)) * uCrust.y * 0.6 * near;
  }

  // Soil: crumbs, damp patches and a scatter of small stones
  vec3 soil = mix(uEarth[0], uEarth[1], mid.g * 0.6 + broad.r * 0.4);
  soil *= 0.72 + 0.55 * fine.r;
  float pebble = smoothstep(0.66, 0.78, grain.r);
  soil = mix(soil, uEarth[3] * 0.92 * (0.7 + 0.6 * grain.a), pebble * 0.75);

  vec3 stone = mix(uEarth[2], uEarth[3], mid.b * 0.55 + fine.r * 0.45);
  stone *= 0.7 + 0.5 * fine.b;

  // Bare earth breaks up along its edges instead of ending in a line
  float ragged = (mid.g - 0.5) * 0.55 + (fine.r - 0.5) * 0.5;
  float earth = smoothstep(0.38, 0.62, mask.r + ragged * (0.25 + mask.r));
  earth = max(earth, smoothstep(0.74, 0.92, fine.r * 0.55 + broad.b * 0.5) * 0.45 * (1.0 - mask.a));
  float slope = 1.0 - vWorldUp.y;
  float rocky = smoothstep(0.42, 0.66, tint.a * 0.72 + ragged * 0.55 + slope * 1.7);

  vec3 c = mix(turf, soil, earth);
  c = mix(c, stone, rocky);
  gHeight = mix((fine.g * 0.05 + grain.g * 0.02) * even, fine.r * 0.035 + pebble * 0.03, earth);
  gHeight += ripple * 0.022;
  gHeight = mix(gHeight, fine.b * 0.16 + fine.r * 0.08 + mid.b * 0.1, rocky);

  // Beach, then a dark wet edge and the bed
  float over = vWorld.y - (${WATER_LEVEL.toFixed(3)}) + (fine.r - 0.5) * 0.16 + (mid.g - 0.5) * 0.12;
  float beach = 1.0 - smoothstep(0.16, 0.42, over);
  vec3 sand = uEarth[4] * (0.78 + 0.4 * fine.g + 0.12 * grain.a);
  float bare = 0.7;
  #ifdef FOG_EXP2
    bare = 1.0;
  #endif
  c = mix(c, sand, beach * (1.0 - rocky * bare));
  gWet = 0.0;
  #ifndef FOG_EXP2
    // The sea has its own fog, and light of its own on the bed
    gWet = uWet * (1.0 - smoothstep(0.0, 0.14, over));
    c *= mix(1.0, 0.5, gWet);
    c = mix(c, vec3(0.03, 0.055, 0.045), (1.0 - smoothstep(-1.6, -0.1, over)) * 0.7);
  #endif

  // Flagstones, thinning out one by one where paving ends
  if (mask.g > 0.02) {
    vec2 s = gStones(p * 0.92 + (mid.rg - 0.5) * 0.35);
    float laid = step(0.5 + (s.y - 0.5) * 0.85, mask.g);
    float joint = smoothstep(0.03, 0.1, s.x);
    vec3 slab = mix(vec3(0.34, 0.315, 0.275), vec3(0.50, 0.465, 0.40), s.y);
    slab *= 0.74 + 0.36 * fine.g + 0.14 * grain.r;
    slab = mix(slab, vec3(0.24, 0.27, 0.15), smoothstep(0.58, 0.9, mid.r + fine.r * 0.25) * 0.4);
    vec3 gap = mix(soil * 0.8, turf, 0.55);
    c = mix(mix(c, gap, smoothstep(0.1, 0.5, mask.g)), slab, joint * laid);
    gHeight = mix(gHeight, joint * 0.045 + fine.g * 0.012, laid * smoothstep(0.1, 0.3, mask.g));
  }
  gLava = 0.0;
  if (uCrust.w > 0.0) {
    // Cracks in the crust glow, more of them the nearer the ground is to the lava
    float seam = abs(texture2D(uNoise, p * 0.043 + fine.rg * 0.012).g - 0.5) + (fine.b - 0.5) * 0.02;
    float low = smoothstep(2.6, 0.1, over) * smoothstep(0.47, 0.64, texture2D(uNoise, p * 0.011).r + 0.2 * smoothstep(1.0, 0.0, over));
    gLava = ((1.0 - smoothstep(0.0, 0.016, seam)) + (1.0 - smoothstep(0.0, 0.07, seam)) * 0.18) * low * uCrust.w;
    c *= 1.0 - 0.5 * min(1.0, gLava);
  }
  gLamp = mask.b;
  diffuseColor.rgb = c;
  gHeight *= 1.0 - far;
  #ifdef FOG_EXP2
    // Seen along a cliff, bumps finer than the screen would only glitter
    gHeight *= 1.0 - smoothstep(0.02, 0.1, length(fwidth(p)));
  #endif
}
`

/** The material of the land itself: turf, soil, stone, beach and paving, worked out per pixel. */
export function createGroundMaterial(): THREE.MeshStandardMaterial {
  return patchMaterial(
    new THREE.MeshStandardMaterial({ roughness: 0.96, metalness: 0 }),
    'ground',
    {
      vertexHead: 'varying vec3 vWorld;\nvarying vec3 vWorldUp;',
      vertex: { begin_vertex: 'vWorld = position;\nvWorldUp = normal;' },
      fragmentHead: HEAD,
      fragment: {
        color_fragment: COLOR,
        roughnessmap_fragment: 'roughnessFactor = mix(roughnessFactor, 0.35, gWet);',
        normal_fragment_maps:
          'normal = worldBump(normal, -vViewPosition, gHeight, 0.55, faceDirection);',
        // In the sea the lamps are alive, and shine all day
        emissivemap_fragment: `
          #ifdef FOG_EXP2
            totalEmissiveRadiance += diffuseColor.rgb * vec3(0.1, 0.75, 0.95) * gLamp;
          #else
            totalEmissiveRadiance += diffuseColor.rgb * uLampColor * gLamp * uNight * 1.5 + vec3(1.0, 0.2, 0.025) * gLava * (0.8 + 0.6 * uNight);
          #endif`,
      },
    }
  )
}
