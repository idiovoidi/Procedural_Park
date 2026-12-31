import * as THREE from 'three'
import { BUMP_GLSL, patchMaterial } from './world-uniforms'

const FRAGMENT_HEAD = /* glsl */ `
uniform sampler2D uNoise;
uniform float uNight;
uniform float uTime;
uniform vec3 uSkyColor;
uniform vec4 uCap;
varying vec3 vWorld;
varying vec3 vWorldNormal;
varying float vKind;
varying vec2 vMetres;
float sHeight;
float sRough;
float sMetal;
vec3 sGlow;
${BUMP_GLSL}
float sHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
// 1 where rows this tall can be drawn, 0 where they are finer than the screen and would shimmer
float sClear(float size) {
  vec2 step2 = fwidth(vMetres);
  return 1.0 - smoothstep(0.22, 0.6, max(step2.x, step2.y) / size);
}
vec4 sTri(float scale) {
  vec3 w = pow(abs(vWorldNormal), vec3(4.0));
  #ifdef WORLD_LOW
    // One look from the nearest side instead of a blend of three
    vec2 at = w.y > max(w.x, w.z) ? vWorld.xz : w.x > w.z ? vWorld.zy : vWorld.xy;
    return texture2D(uNoise, at * scale);
  #endif
  w /= w.x + w.y + w.z;
  return texture2D(uNoise, vWorld.zy * scale) * w.x + texture2D(uNoise, vWorld.xz * scale) * w.y
    + texture2D(uNoise, vWorld.xy * scale) * w.z;
}
`

const COLOR = /* glsl */ `
{
  float kind = floor(vKind + 0.5);
  vec2 m = vMetres;
  vec3 c = diffuseColor.rgb;
  vec4 worn = sTri(0.23);
  vec4 grit = sTri(1.3);
  float far = smoothstep(18.0, 70.0, length(vViewPosition));
  sHeight = 0.0;
  sRough = 0.85;
  sMetal = 0.0;
  sGlow = vec3(0.0);
  if (kind == 1.0) {
    // Boards run along u, each one its own tone, with long grain
    float row = floor(m.y / 0.19);
    float in1 = fract(m.y / 0.19);
    float tone = sHash(vec2(row, floor(m.x / 2.6 + sHash(vec2(row, 3.0)))));
    float seam = smoothstep(0.0, 0.07, in1) * smoothstep(1.0, 0.93, in1);
    float clear = sClear(0.19);
    tone = mix(0.5, tone, clear);
    seam = mix(0.86, seam, clear);
    vec4 fibre = texture2D(uNoise, vec2(m.x * 0.22 + tone * 7.0, m.y * 3.1));
    c *= (0.72 + 0.42 * tone) * (0.78 + 0.44 * fibre.g);
    c *= mix(1.0, 0.42 + 0.58 * seam, 1.0 - far * 0.6);
    c = mix(c, c * vec3(0.8, 0.86, 0.9), worn.r * 0.5);
    sHeight = seam * 0.02 + fibre.g * 0.006;
  } else if (kind == 2.0) {
    // Coursed rubble: rows of stones of uneven length in pale mortar
    float row = floor(m.y / 0.34);
    float shift = sHash(vec2(row, 1.0)) * 5.0;
    float len = 0.55 + sHash(vec2(row, 7.0)) * 0.3;
    float col = floor((m.x + shift) / len);
    vec2 cell = vec2(fract((m.x + shift) / len) * len, fract(m.y / 0.34) * 0.34);
    vec2 edge = min(cell, vec2(len, 0.34) - cell) + (grit.r - 0.5) * 0.035;
    float stone = smoothstep(0.008, 0.045, min(edge.x, edge.y));
    float tone = sHash(vec2(col, row));
    float clear = sClear(0.34);
    tone = mix(0.5, tone, clear);
    stone = mix(0.8, stone, clear);
    c *= mix(0.62, (0.66 + 0.55 * tone) * (0.72 + 0.5 * grit.g), stone);
    c = mix(c, vec3(0.13, 0.17, 0.07), smoothstep(0.6, 0.95, worn.r + (0.5 - vWorld.y) * 0.25) * 0.5);
    sHeight = stone * 0.04 + grit.r * 0.02;
  } else if (kind == 3.0) {
    // Wooden shingles: overlapping rows, each tab with its own tone and a ragged lower edge
    float row = floor(m.y / 0.27);
    float x = m.x / 0.24 + sHash(vec2(row, 5.0));
    float tab = floor(x);
    float tone = sHash(vec2(tab, row));
    float drop = fract(m.y / 0.27) + tone * 0.1;
    float gap = smoothstep(0.0, 0.08, fract(x)) * smoothstep(1.0, 0.92, fract(x));
    float lip = smoothstep(0.0, 0.16, drop);
    float clear = sClear(0.25);
    tone = mix(0.5, tone, clear);
    lip = mix(0.85, lip, clear);
    gap = mix(0.9, gap, clear);
    drop = mix(0.5, drop, clear);
    c *= (0.68 + 0.55 * tone) * mix(1.0, 0.4 + 0.6 * lip * gap, 1.0 - far * 0.5) * (0.82 + 0.3 * grit.g);
    c = mix(c, vec3(0.16, 0.2, 0.08), smoothstep(0.62, 0.9, worn.r) * 0.55);
    sHeight = (1.0 - drop) * 0.035 + gap * 0.012;
  } else if (kind == 4.0) {
    c *= 0.84 + 0.2 * worn.r + 0.12 * grit.g;
    c = mix(c, c * vec3(0.62, 0.55, 0.45), smoothstep(0.75, 0.0, vWorld.y - 0.35 + worn.g * 0.7) * 0.6);
    sHeight = grit.r * 0.012;
    sRough = 0.93;
  } else if (kind == 5.0) {
    vec4 big = sTri(0.09);
    c *= 0.5 + 0.65 * worn.b * (0.5 + big.r) + 0.3 * grit.g;
    c = mix(c, c * vec3(1.25, 1.06, 0.84), smoothstep(0.5, 0.8, big.g) * 0.7);
    // Moss, or whatever settles here: a little keeps to the damp places, a lot lies on every top
    float lies = vWorldNormal.y + (worn.r - 0.5) * mix(1.1, 0.5, uCap.a - 1.0) + (grit.g - 0.5) * 0.4;
    float cap = smoothstep(0.35, 0.75, lies + (uCap.a - 1.0) * 0.12) * min(1.0, uCap.a);
    c = mix(c, uCap.rgb * mix(0.6 + 0.8 * grit.g, 0.88 + 0.16 * grit.g, clamp(uCap.a - 1.0, 0.0, 1.0)), cap * 0.9);
    sHeight = worn.b * 0.13 + grit.r * 0.04 + big.b * 0.12;
    sRough = 0.92;
  } else if (kind == 6.0) {
    c *= 0.82 + 0.3 * grit.g;
    sRough = 0.34 + 0.25 * worn.r;
    sMetal = 0.85;
  } else if (kind == 7.0) {
    // Panes: sky in them by day, a lit room behind them by night
    float room = sHash(floor(vWorld.xz * 0.21));
    sGlow = vec3(1.0, 0.62, 0.27) * uNight * (0.75 + 0.35 * worn.r) * (0.8 + 0.4 * room);
    c = mix(vec3(0.035, 0.05, 0.06), vec3(0.2, 0.13, 0.07), uNight);
    sRough = 0.06;
  } else if (kind == 8.0) {
    float rim = pow(1.0 - abs(dot(normalize(vViewPosition), normalize(vNormal))), 2.0);
    float inner = worn.b * 0.5 + grit.b * 0.5;
    sGlow = c * (0.18 + 0.5 * rim + 0.35 * inner * inner) * (0.65 + 1.5 * uNight);
    c *= 0.55 + 0.5 * inner;
    sRough = 0.12;
    sHeight = worn.b * 0.03;
  } else if (kind == 9.0) {
    float band = step(0.5, fract(m.x / 0.9));
    c = mix(c, vec3(0.78, 0.74, 0.66), band) * (0.86 + 0.2 * worn.r);
    sRough = 0.9;
  } else if (kind == 10.0) {
    sGlow = c * (0.12 + 2.1 * uNight);
    sRough = 0.3;
  } else if (kind == 14.0) {
    // Coral: thick with tiny cups, each with a paler lip
    float cups = 0.0;
    #ifndef WORLD_LOW
      vec3 w = pow(abs(vWorldNormal), vec3(4.0));
      vec2 q = (w.y > max(w.x, w.z) ? vWorld.xz : w.x > w.z ? vWorld.zy : vWorld.xy) * 42.0;
      q.x += step(1.0, mod(q.y, 2.0)) * 0.5;
      float to = length(fract(q) - 0.5);
      cups = (smoothstep(0.5, 0.36, to) - 1.3 * smoothstep(0.3, 0.12, to)) * (1.0 - smoothstep(0.12, 0.45, length(fwidth(q))));
    #endif
    c *= 0.72 + 0.3 * grit.g + 0.26 * worn.r + cups * 0.15;
    sHeight = cups * 0.007 + grit.b * 0.02;
    sRough = 0.7;
  } else if (kind == 15.0) {
    // Living light, day and night
    sGlow = c * 1.4;
    sRough = 0.5;
  } else if (kind == 11.0) {
    vec4 chips = sTri(2.2);
    c *= 0.45 + 0.75 * chips.r + 0.35 * (grit.a - 0.5);
    sHeight = chips.r * 0.06 + grit.r * 0.05;
  } else if (kind == 12.0) {
    vec4 ridges = texture2D(uNoise, vec2(m.x * 0.9, m.y * 0.16));
    c *= 0.5 + 0.7 * ridges.b * (0.6 + 0.8 * grit.g);
    sHeight = ridges.b * 0.05;
  } else {
    c *= 0.88 + 0.16 * worn.r + 0.1 * (grit.g - 0.5);
    sRough = 0.72;
  }
  #ifdef WORLD_LOW
    // With no sky to reflect, bare metal would be black
    sMetal *= 0.25;
  #endif
  sHeight *= 1.0 - far;
  diffuseColor.rgb = c;
}
`

let shared: THREE.MeshStandardMaterial | null = null
let moving: THREE.MeshStandardMaterial | null = null

/** `grainAt` and `facing` say which space the wear and grain are fixed in. */
function build(key: string, grainAt: string, grainFacing: string): THREE.MeshStandardMaterial {
  const material = patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true }), key, {
    vertexHead: `attribute float extra;
varying vec3 vWorld;
varying vec3 vWorldNormal;
varying float vKind;
varying vec2 vMetres;`,
    vertex: {
      begin_vertex: `{
        vec4 at = vec4(position, 1.0);
        vec3 facing = normal;
        #ifdef USE_INSTANCING
          at = instanceMatrix * at;
          facing = mat3(instanceMatrix) * facing;
        #endif
        vWorld = ${grainAt};
        vWorldNormal = ${grainFacing};
        vKind = extra;
        vMetres = uv;
      }`,
    },
    fragmentHead: FRAGMENT_HEAD,
    fragment: {
      color_fragment: COLOR,
      roughnessmap_fragment: 'roughnessFactor = sRough;',
      metalnessmap_fragment: 'metalnessFactor = sMetal;',
      normal_fragment_maps:
        'normal = worldBump(normal, -vViewPosition, sHeight, 0.7, faceDirection);',
      emissivemap_fragment: 'totalEmissiveRadiance += sGlow;',
    },
  })
  // Shared by everything and kept for the life of the page
  material.userData.shared = true
  return material
}

/**
 * The one material every building, fence, rock and rail is drawn with. The `extra` number on each
 * corner says what that surface is made of (see `Surface`), so a whole building is a single draw.
 */
export function surfaceMaterial(): THREE.MeshStandardMaterial {
  shared ??= build('surface', '(modelMatrix * at).xyz', 'normalize(mat3(modelMatrix) * facing)')
  return shared
}

/**
 * The same paints and timber for things that travel. On a building the wear is fixed in the world;
 * here it is fixed to the thing itself, or it would slide over it as it moves.
 */
export function movingSurfaceMaterial(): THREE.MeshStandardMaterial {
  moving ??= build('surface-moving', 'position', 'normal')
  return moving
}
