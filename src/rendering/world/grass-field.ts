import { TAU } from '@core/constants'
import { createRng } from '@systems/terrain/noise-utils'
import * as THREE from 'three'
import { TURF_GLSL } from './ground'
import { patchMaterial } from './world-uniforms'

/**
 * Grass round the camera. One fixed handful of tufts is wrapped round wherever the camera stands,
 * in the shader, so the whole park is thick with grass for one draw call and no work per frame.
 */

const VERTEX_HEAD = /* glsl */ `
${TURF_GLSL}
uniform sampler2D uGroundHeight;
uniform float uPatch;
uniform vec3 uGrassEye;
attribute vec4 tuft;
varying vec3 vBlade;
varying float vLamp;
`

const VERTEX_BODY = /* glsl */ `
{
  vec2 spot = uGrassEye.xz + mod(tuft.xy * uPatch - uGrassEye.xz, uPatch) - uPatch * 0.5;
  vec2 at = spot / uMapSize + 0.5;
  vec4 mask = texture2D(uGroundMask, at);
  vec4 tint = texture2D(uGroundTint, at);
  vec4 broad = texture2D(uNoise, spot * 0.019);
  vec4 mid = texture2D(uNoise, spot * 0.115 + 0.37);
  float ground = texture2D(uGroundHeight, at).r;
  float away = length(spot - uGrassEye.xz) / (uPatch * 0.5);
  float tall = mask.a * (1.0 - smoothstep(0.12, 0.5, max(mask.r, mask.g))) * (1.0 - tint.a * 0.55);
  tall *= 0.42 + 0.95 * mid.g * mid.r + 0.3 * tuft.w * tuft.w;
  #ifndef FOG_EXP2
    // Only the sea has that kind of fog, and seagrass
    tall *= smoothstep(-0.5, -0.28, ground);
  #endif
  // Thin out toward the edge of the patch rather than ending in a ring
  float keep = step(away, 0.55 + 0.45 * tuft.w) * step(0.07, tall);
  float grow = keep * tall * (1.0 - smoothstep(0.7, 1.0, away) * 0.6);
  float turn = tuft.z * ${TAU.toFixed(5)};
  mat2 yaw = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
  vec3 blade = vec3(yaw * position.xz, position.y).xzy;
  float wide = keep * (0.75 + 0.9 * away);
  float gust = texture2D(uNoise, spot * 0.012 + uTime * 0.018).r - 0.4;
  float sway = (gust * 0.55 + sin(uTime * 1.7 + tuft.w * 30.0 + spot.x) * 0.05) * position.y * position.y;
  transformed = vec3(
    spot.x + blade.x * wide + sway * grow,
    ground - 0.03 + blade.y * grow,
    spot.y + blade.z * wide + sway * 0.5 * grow
  );
  vec3 turf = turfColor(tint.rgb, broad.r, mid.r);
  float up = position.y;
  vBlade = turf * mix(0.62, 1.55, up) * (0.86 + 0.3 * tuft.w);
  vBlade = mix(vBlade, vBlade * vec3(1.35, 1.12, 0.65), up * up * smoothstep(0.35, 0.8, broad.r) * 0.8);
  vLamp = mask.b;
}
`

/** A tuft of curved blades. Height runs 0..1; the shader scales it to the turf. */
function tuftGeometry(blades: number, segments: number, seed: number): THREE.BufferGeometry {
  const rand = createRng(seed)
  const positions: number[] = []
  const indices: number[] = []
  for (let b = 0; b < blades; b++) {
    const angle = rand() * TAU
    const from = Math.sqrt(rand()) * 0.16
    const x = Math.cos(angle) * from
    const z = Math.sin(angle) * from
    const face = rand() * TAU
    const half = 0.012 + rand() * 0.012
    const height = 0.55 + rand() * 0.45
    const lean = 0.08 + rand() * 0.26
    const leanAt = angle + (rand() - 0.5) * 1.6
    const start = positions.length / 3
    for (let s = 0; s <= segments; s++) {
      const t = s / segments
      const cx = x + Math.cos(leanAt) * lean * t * t
      const cz = z + Math.sin(leanAt) * lean * t * t
      const y = height * t * (1 - 0.12 * t)
      if (s === segments) positions.push(cx, y, cz)
      else {
        const w = half * (1 - t * 0.55)
        positions.push(cx - Math.cos(face) * w, y, cz - Math.sin(face) * w)
        positions.push(cx + Math.cos(face) * w, y, cz + Math.sin(face) * w)
      }
    }
    for (let s = 0; s < segments - 1; s++) {
      const a = start + s * 2
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
    const a = start + (segments - 1) * 2
    indices.push(a, a + 1, a + 2)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  // Lit as turf, facing the sky: a blade's own normal is edge-on to the sun and goes dark
  const normals = new Float32Array(positions.length)
  for (let i = 1; i < normals.length; i += 3) normals[i] = 1
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
  geometry.setIndex(indices)
  return geometry
}

interface GrassRing {
  /** Side of the square patch that follows the camera, in metres. */
  patch: number
  tufts: number
  blades: number
  segments: number
}

const RINGS: GrassRing[] = [
  { patch: 34, tufts: 15000, blades: 5, segments: 3 },
  { patch: 96, tufts: 21000, blades: 4, segments: 1 },
]

export class GrassField {
  public readonly group = new THREE.Group()
  private readonly eye = { value: new THREE.Vector3() }
  private readonly rings: Array<{ geometry: THREE.InstancedBufferGeometry; full: number }> = []

  constructor() {
    this.group.name = 'Grass'
    RINGS.forEach((ring, index) => {
      const rand = createRng(77 + index)
      const tuft = tuftGeometry(ring.blades, ring.segments, 5 + index)
      const geometry = new THREE.InstancedBufferGeometry()
      geometry.index = tuft.index
      geometry.attributes = tuft.attributes
      const spots = new Float32Array(ring.tufts * 4)
      for (let i = 0; i < spots.length; i++) spots[i] = rand()
      geometry.setAttribute('tuft', new THREE.InstancedBufferAttribute(spots, 4))
      geometry.instanceCount = ring.tufts
      const material = patchMaterial(
        new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide }),
        'grass',
        {
          matte: true,
          uniforms: { uPatch: { value: ring.patch }, uGrassEye: this.eye },
          vertexHead: VERTEX_HEAD,
          vertex: { begin_vertex: VERTEX_BODY },
          fragmentHead:
            'varying vec3 vBlade;\nvarying float vLamp;\nuniform float uNight;\nuniform vec3 uLampColor;',
          fragment: {
            color_fragment: 'diffuseColor.rgb = vBlade;',
            // Both sides are lit as the upper one
            normal_fragment_maps: 'normal *= faceDirection;',
            emissivemap_fragment:
              'totalEmissiveRadiance += vBlade * uLampColor * vLamp * uNight * 1.5;',
          },
        }
      )
      const mesh = new THREE.Mesh(geometry, material)
      mesh.name = `Grass${index}`
      mesh.frustumCulled = false
      mesh.receiveShadow = true
      this.group.add(mesh)
      this.rings.push({ geometry, full: ring.tufts })
    })
  }

  public follow(eye: THREE.Vector3): void {
    this.eye.value.copy(eye)
  }

  /** Draw a share (0..1) of the tufts, for slower machines. */
  public setDensity(share: number): void {
    for (const ring of this.rings) ring.geometry.instanceCount = Math.floor(ring.full * share)
  }

  public dispose(): void {
    for (const mesh of this.group.children as THREE.Mesh[]) {
      mesh.geometry.dispose()
      ;(mesh.material as THREE.Material).dispose()
    }
  }
}
