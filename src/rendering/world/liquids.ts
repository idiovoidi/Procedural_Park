import { WATER_LEVEL } from '@systems/terrain/terrain-height'
import * as THREE from 'three'
import { buildSeaSurface } from './sea/sea-surface'
import { BUMP_GLSL, patchMaterial, type ShaderPatch } from './world-uniforms'

/** What fills the hollows of other worlds: still ice, slow lava, a sea of cloud, or the sea. */
export type Liquid = 'ice' | 'lava' | 'cloud' | 'sea'

const HEAD = /* glsl */ `
uniform sampler2D uNoise;
uniform sampler2D uGroundHeight;
uniform float uMapSize;
uniform float uTime;
uniform float uNight;
uniform vec3 uSkyColor;
varying vec3 vWorld;
varying float vShell;
float lHeight;
float lRough;
vec3 lGlow;
${BUMP_GLSL}
// Metres of liquid above the land's own bed; plenty past the edge of the land
float lDeep(vec2 p) {
  vec2 at = p / uMapSize + 0.5;
  bool inside = all(greaterThan(at, vec2(0.0))) && all(lessThan(at, vec2(1.0)));
  return inside ? ${WATER_LEVEL.toFixed(3)} - texture2D(uGroundHeight, at).r : 4.0;
}
`

const ICE = /* glsl */ `
{
  vec2 p = vWorld.xz;
  float deep = lDeep(p);
  float dist = length(vViewPosition);
  float far = smoothstep(25.0, 120.0, dist);
  vec4 big = texture2D(uNoise, p * 0.013);
  vec4 mid = texture2D(uNoise, p * 0.06 + 0.3);
  vec4 fine = texture2D(uNoise, p * 0.31);
  // Long fractures, each with a paler ghost of itself deeper down
  float crack = abs(texture2D(uNoise, p * 0.034 + fine.rg * 0.008).g - 0.5);
  float hair = abs(texture2D(uNoise, p * 0.11 + 0.6).r - 0.5);
  float line = (1.0 - smoothstep(0.0, 0.010, crack)) + 0.55 * (1.0 - smoothstep(0.0, 0.012, hair));
  float ghost = 1.0 - smoothstep(0.0, 0.07, crack);
  vec3 c = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.2, 0.42, 0.55), smoothstep(0.0, 1.6, deep));
  c *= 0.8 + 0.4 * mid.g;
  c = mix(c, vec3(0.62, 0.8, 0.88), (line * 0.6 + ghost * 0.16) * (1.0 - far * 0.6));
  // Snow the wind has left lying on it
  float drift = smoothstep(0.5, 0.66, big.r + (mid.r - 0.5) * 0.35 + smoothstep(0.35, 0.0, deep) * 0.5);
  c = mix(c, vec3(0.8, 0.86, 0.92) * (0.86 + 0.2 * fine.g), drift);
  diffuseColor.rgb = c;
  diffuseColor.a = 1.0;
  lHeight = (drift * 0.05 + fine.r * 0.012 * drift - line * 0.01) * (1.0 - far);
  lRough = mix(0.09 + 0.16 * mid.b, 0.85, drift);
  lGlow = vec3(0.0);
}
`

const LAVA = /* glsl */ `
{
  vec2 p = vWorld.xz;
  float dist = length(vViewPosition);
  float far = smoothstep(40.0, 200.0, dist);
  vec2 flow = vec2(uTime * 0.0035, uTime * 0.002);
  vec4 bend = texture2D(uNoise, p * 0.02 - flow * 0.4);
  vec2 q = p * 0.045 + bend.rg * 0.16 + flow;
  vec4 plate = texture2D(uNoise, q);
  vec4 fine = texture2D(uNoise, p * 0.22 + bend.rg * 0.3 + flow * 3.0);
  // Plates of cooled crust ride on the melt, bright where they pull apart
  float seam = abs(plate.g - 0.5) + (fine.g - 0.5) * 0.05;
  float split = 1.0 - smoothstep(0.0, 0.055, seam);
  float pool = smoothstep(0.6, 0.72, plate.r + (bend.b - 0.5) * 0.3);
  float shore = smoothstep(0.35, 0.02, lDeep(p));
  float heat = clamp(max(max(split, pool), shore * 0.85), 0.0, 1.0);
  float pulse = 0.86 + 0.14 * sin(uTime * 0.8 + bend.r * 20.0);
  diffuseColor.rgb = vec3(0.03, 0.024, 0.025) * (0.5 + 1.1 * fine.r);
  diffuseColor.a = 1.0;
  float glowing = 0.12 * smoothstep(0.12, 0.0, seam) + heat * heat;
  lGlow = mix(vec3(0.9, 0.09, 0.012), vec3(1.0, 0.42, 0.07), heat * heat * (0.55 + 0.6 * fine.r))
    * glowing * pulse * (1.15 + 0.35 * uNight);
  lGlow += vec3(0.018, 0.0025, 0.0005);
  lHeight = (1.0 - heat) * (0.12 + fine.r * 0.05) * (1.0 - far);
  lRough = 0.72;
}
`

/** How high the cloud heaps up at a spot, 0..1: broad swells with rounder heads on them. */
const PUFF = /* glsl */ `
float lPuff(vec2 p) {
  vec2 wind = vec2(uTime * 0.0007, uTime * 0.0003);
  float a = texture2D(uNoise, p * 0.0047 + wind).r;
  float b = texture2D(uNoise, p * 0.0131 + wind * 2.0 + 0.31).r;
  return smoothstep(0.2, 0.8, a * 0.5 + b * 0.5);
}
`

const CLOUD = /* glsl */ `
{
  vec2 p = vWorld.xz;
  float puff = lPuff(p);
  float curl = texture2D(uNoise, p * 0.034 + uTime * 0.0016).r;
  float wisp = texture2D(uNoise, p * 0.09 - uTime * 0.003).r;
  float body = puff + (curl - 0.5) * 0.45 + (wisp - 0.5) * 0.18;
  // Each layer over the first keeps only the thicker parts, so nothing ends in a hard line
  float keep = vShell < 0.01 ? 1.0 : smoothstep(vShell * 0.45, 0.55 + vShell * 0.45, body);
  float deep = lDeep(p) + (vWorld.y - (${WATER_LEVEL.toFixed(3)}));
  keep *= smoothstep(0.0, 1.1, deep + (curl - 0.5) * 1.1);
  diffuseColor.a = keep * (vShell < 0.01 ? 1.0 : 0.55);
  float light = clamp(0.45 + 0.6 * body + vShell * 0.1, 0.0, 1.0);
  diffuseColor.rgb *= mix(vec3(0.6, 0.63, 0.8), vec3(1.0), light);
  lHeight = 0.0;
  lRough = 1.0;
  lGlow = diffuseColor.rgb * uSkyColor * 0.16;
}
`

/** Slopes measured over a couple of metres: finer than that, a cloud has no surface to light. */
const CLOUD_NORMAL = /* glsl */ `{
  const float reach = 2.5;
  float here = lPuff(vWorld.xz);
  vec2 rise = vec2(lPuff(vWorld.xz + vec2(reach, 0.0)), lPuff(vWorld.xz + vec2(0.0, reach))) - here;
  normal = normalize((viewMatrix * vec4(-rise.x * 1.3, 1.0, -rise.y * 1.3, 0.0)).xyz);
}`

/** A sheet finely enough divided to heap up, for the sea of cloud, `layers` deep. */
function heaps(size: number, layers: number, gap: number): THREE.BufferGeometry {
  const cells = 110
  const side = cells + 1
  const positions: number[] = []
  const normals: number[] = []
  const shells: number[] = []
  const indices: number[] = []
  // Small cells near the middle, where the travellers are, and long ones out to the horizon
  const at = (i: number) => {
    const t = (i / cells) * 2 - 1
    return (Math.sign(t) * Math.abs(t) ** 1.7 * size) / 2
  }
  for (let l = 0; l < layers; l++) {
    const start = positions.length / 3
    for (let j = 0; j < side; j++) {
      for (let i = 0; i < side; i++) {
        positions.push(at(i), WATER_LEVEL + l * gap, at(j))
        normals.push(0, 1, 0)
        shells.push(l / Math.max(1, layers - 1))
        if (i === cells || j === cells) continue
        const a = start + j * side + i
        indices.push(a, a + side, a + 1, a + 1, a + side, a + side + 1)
      }
    }
  }
  return sheet(positions, normals, shells, indices)
}

function sheet(positions: number[], normals: number[], shells: number[], indices: number[]) {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geometry.setAttribute('shell', new THREE.Float32BufferAttribute(shells, 1))
  geometry.setIndex(indices)
  return geometry
}

/** One flat square of ice or lava. */
function flat(size: number): THREE.BufferGeometry {
  const h = size / 2
  const y = WATER_LEVEL
  return sheet(
    [-h, y, -h, h, y, -h, h, y, h, -h, y, h],
    [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
    [0, 0, 0, 0],
    [0, 2, 1, 0, 3, 2]
  )
}

const CLOUD_RISE = /* glsl */ `
  transformed.y += lPuff(position.xz) * 1.9 - 0.75;
  #ifdef WORLD_LOW
    // One layer is plenty for a slow machine: fold the rest away
    if (shell > 0.0) transformed = vec3(0.0, -50.0, 0.0);
  #endif
`

export function buildLiquid(kind: Exclude<Liquid, 'sea'>, size: number, color: number): THREE.Mesh
export function buildLiquid(kind: Liquid, size: number, color: number): THREE.Object3D
export function buildLiquid(kind: Liquid, size: number, color: number): THREE.Object3D {
  if (kind === 'sea') return buildSeaSurface(size, color)
  const cloud = kind === 'cloud'
  const patch: ShaderPatch = {
    vertexHead: `attribute float shell;
varying vec3 vWorld;
varying float vShell;
${cloud ? `uniform sampler2D uNoise;\nuniform float uTime;\n${PUFF}` : ''}`,
    vertex: {
      begin_vertex: `${cloud ? CLOUD_RISE : ''}
        vWorld = transformed;
        vShell = shell;`,
    },
    fragmentHead: cloud ? HEAD + PUFF : HEAD,
    fragment: {
      color_fragment: { ice: ICE, lava: LAVA, cloud: CLOUD }[kind],
      roughnessmap_fragment: 'roughnessFactor = lRough;',
      normal_fragment_maps: cloud
        ? CLOUD_NORMAL
        : `normal = worldBump(normal, -vViewPosition, lHeight, ${kind === 'ice' ? '0.3' : '0.6'}, faceDirection);`,
      emissivemap_fragment: 'totalEmissiveRadiance += lGlow;',
    },
    matte: cloud,
  }
  const material = patchMaterial(
    new THREE.MeshStandardMaterial({
      color,
      transparent: cloud,
      depthWrite: !cloud,
      envMapIntensity: kind === 'ice' ? 1.3 : 0.2,
    }),
    kind,
    patch
  )
  const mesh = new THREE.Mesh(cloud ? heaps(size, 4, 0.34) : flat(size), material)
  mesh.name = 'Liquid'
  mesh.receiveShadow = true
  mesh.renderOrder = cloud ? 2 : 1
  return mesh
}
