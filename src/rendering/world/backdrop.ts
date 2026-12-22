import { TAU } from '@core/constants'
import { createRng } from '@systems/terrain/noise-utils'
import { smoothstep } from '@systems/terrain/terrain-height'
import * as THREE from 'three'
import { noise3 } from './shape-noise'
import { patchMaterial } from './world-uniforms'

const SPOKES = 288

/** Sharp-crested noise: folds of smooth noise, each scale riding on the ridges of the last. */
function ridges(x: number, y: number, octaves: number): number {
  let sum = 0
  let amp = 0.55
  let weight = 1
  let scale = 1
  for (let o = 0; o < octaves; o++) {
    const fold = 1 - Math.abs(noise3(x * scale, y * scale, o * 7.3))
    const crest = fold * fold * weight
    sum += crest * amp
    weight = Math.min(1, crest * 1.6)
    amp *= 0.5
    scale *= 2.07
  }
  return sum
}

/** A sheet of quads bent round the park: ring by ring, `place` says where each corner goes. */
function ringSheet(
  rings: number,
  inward: boolean,
  place: (t: number, angle: number) => [number, number, number]
): THREE.BufferGeometry {
  const side = SPOKES + 1
  const positions = new Float32Array(rings * side * 3)
  const indices: number[] = []
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < side; s++) {
      positions.set(place(r / (rings - 1), ((s % SPOKES) / SPOKES) * TAU), (r * side + s) * 3)
      if (r === rings - 1 || s === SPOKES) continue
      const a = r * side + s
      const b = a + side
      if (inward) indices.push(a, a + 1, b, a + 1, b + 1, b)
      else indices.push(a, b, a + 1, a + 1, b, b + 1)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  // Close the seam: the first and last spoke are the same place, so share their light
  const n = geometry.attributes.normal
  for (let r = 0; r < rings; r++) {
    const a = r * side
    const b = a + SPOKES
    const x = n.getX(a) + n.getX(b)
    const y = n.getY(a) + n.getY(b)
    const z = n.getZ(a) + n.getZ(b)
    const l = Math.hypot(x, y, z) || 1
    n.setXYZ(a, x / l, y / l, z / l)
    n.setXYZ(b, x / l, y / l, z / l)
  }
  return geometry
}

const HEAD = /* glsl */ `
uniform sampler2D uNoise;
uniform vec3 uHaze;
uniform float uHazeDepth;
uniform float uTime;
uniform float uNight;
varying vec3 vWorld;
varying vec3 vWorldUp;
vec4 mTri(float scale) {
  vec3 w = pow(abs(vWorldUp), vec3(3.0));
  w /= w.x + w.y + w.z;
  return texture2D(uNoise, vWorld.zy * scale) * w.x + texture2D(uNoise, vWorld.xz * scale) * w.y
    + texture2D(uNoise, vWorld.xy * scale) * w.z;
}
`

const VARYINGS = {
  vertexHead: 'varying vec3 vWorld;\nvarying vec3 vWorldUp;',
  vertex: { begin_vertex: 'vWorld = position;\nvWorldUp = normal;' },
}

/** Haze replaces the scene's own fog, which would swallow anything this far off. */
export type HazeUniforms = { uHaze: { value: THREE.Color }; uHazeDepth: { value: number } }

/** A range of mountains round the valley: wooded feet, rock faces, snow where it can lie. */
export function buildMountains(haze: HazeUniforms): THREE.Mesh {
  const rand = createRng(7)
  const shift = rand() * 50
  const geometry = ringSheet(46, false, (t, angle) => {
    const r = 186 + t ** 1.25 * 300
    const x = Math.cos(angle) * r
    const z = Math.sin(angle) * r
    const nx = x * 0.0088 + shift
    const nz = z * 0.0088
    // Passes and massifs, so the skyline has high groups and low gaps
    const mass = 0.45 + 0.75 * (noise3(Math.cos(angle) * 1.7 + shift, Math.sin(angle) * 1.7, 3) * 0.5 + 0.5)
    const rise = smoothstep(0.02, 0.62, t) * (1 - smoothstep(0.86, 1, t) * 0.8)
    const y = -9 + rise * (14 + ridges(nx, nz, 5) * 165 * mass) + noise3(x * 0.05, z * 0.05, 1) * 2.5
    return [x, y, z]
  })
  const material = patchMaterial(
    new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, fog: false }),
    'mountains',
    {
      ...VARYINGS,
      uniforms: haze,
      fragmentHead: HEAD,
      fragment: {
        color_fragment: `{
          vec4 big = mTri(0.0065);
          vec4 mid = mTri(0.031);
          vec4 fine = mTri(0.12);
          float steep = 1.0 - vWorldUp.y;
          float y = vWorld.y + (mid.r - 0.5) * 26.0;
          vec3 rock = mix(vec3(0.13, 0.125, 0.125), vec3(0.33, 0.30, 0.27), mid.b * 0.6 + fine.g * 0.4);
          rock *= 0.65 + 0.6 * fine.b;
          vec3 alp = vec3(0.15, 0.19, 0.075) * (0.7 + 0.6 * fine.g);
          vec3 wood = mix(vec3(0.028, 0.055, 0.026), vec3(0.075, 0.115, 0.045), fine.r * mid.g * 1.8);
          float bare = smoothstep(0.32, 0.56, steep + (fine.r - 0.5) * 0.3);
          vec3 c = mix(mix(wood, alp, smoothstep(30.0, 50.0, y)), rock, max(bare, smoothstep(48.0, 74.0, y)));
          float snow = smoothstep(64.0, 88.0, y + big.r * 14.0) * (1.0 - smoothstep(0.42, 0.66, steep + (fine.g - 0.5) * 0.35));
          diffuseColor.rgb = mix(c, vec3(0.86, 0.9, 0.95), snow);
        }`,
        opaque_fragment: `{
          float dist = length(vWorld.xz);
          // Air thickens with distance and pools in the valley floor
          float air = 1.0 - exp(-max(0.0, dist - 90.0) / uHazeDepth);
          air = clamp(air + exp(-max(0.0, vWorld.y) / 26.0) * 0.4, 0.0, 0.97);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, air);
        }`,
      },
    }
  )
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'DistantMountains'
  mesh.frustumCulled = false
  return mesh
}

/** Rock closing overhead: walls that lean in to a hung roof of stalactites and glowing veins. */
export function buildCavern(haze: HazeUniforms): THREE.Mesh {
  const geometry = ringSheet(64, true, (t, angle) => {
    const lean = t * (Math.PI / 2) * 1.02
    const swell = 1 + noise3(Math.cos(angle) * 2.3, Math.sin(angle) * 2.3, t * 3) * 0.16
    const r = Math.max(0.5, Math.cos(lean) ** 0.55 * 205 * swell)
    const x = Math.cos(angle) * r
    const z = Math.sin(angle) * r
    const roof = Math.sin(lean) ** 0.7 * 66
    const teeth = Math.max(0, noise3(x * 0.085, z * 0.085, 9)) ** 2 * 42 * smoothstep(0.35, 0.7, t)
    return [x, -9 + roof + noise3(x * 0.03, z * 0.03, t * 6) * 7 - teeth, z]
  })
  const material = patchMaterial(
    new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, fog: false }),
    'cavern',
    {
      ...VARYINGS,
      uniforms: haze,
      fragmentHead: HEAD,
      fragment: {
        color_fragment: `vec4 cMid = mTri(0.035);
        vec4 cFine = mTri(0.13);
        diffuseColor.rgb = mix(vec3(0.06, 0.05, 0.10), vec3(0.24, 0.21, 0.32), cMid.b * cFine.g * 1.5) * (0.5 + cFine.b * 0.7);`,
        emissivemap_fragment: `{
          float vein = smoothstep(0.93, 0.985, cMid.b) * smoothstep(0.45, 0.7, cFine.r);
          float pulse = 0.7 + 0.3 * sin(uTime * 0.6 + vWorld.x * 0.05);
          totalEmissiveRadiance += mix(vec3(0.16, 0.75, 0.9), vec3(0.6, 0.28, 0.95), cMid.r) * vein * pulse * 0.9;
        }`,
        opaque_fragment: `{
          float dist = length(vViewPosition);
          float air = clamp(1.0 - exp(-dist / uHazeDepth), 0.0, 0.92);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, air);
        }`,
      },
    }
  )
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'Cavern'
  mesh.frustumCulled = false
  return mesh
}
