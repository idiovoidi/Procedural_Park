import { TAU } from '@core/constants'
import { smoothstep } from '@systems/terrain/terrain-height'
import * as THREE from 'three'
import { fbm3 } from './shape-noise'
import { patchMaterial, worldUniforms } from './world-uniforms'

/** Where it stands: beyond the land, ahead of a traveller as they arrive. */
const SITE = { x: 40, z: -205 }
const FOOT = 104
const HEIGHT = 92
const RIM = 13
const RINGS = 44
const SPOKES = 96

/** The volcano over the Cinderlands: a gullied cone, lava running down it, smoke going up. */
export function buildVolcano(): THREE.Group {
  const group = new THREE.Group()
  group.name = 'Volcano'
  group.position.set(SITE.x, -6, SITE.z)
  group.add(buildCone(), buildPlume())
  return group
}

function buildCone(): THREE.Mesh {
  const side = SPOKES + 1
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  for (let r = 0; r <= RINGS; r++) {
    // The last few rings turn over the rim and drop into the crater
    const t = r / RINGS
    const inside = smoothstep(0.9, 1, t)
    for (let s = 0; s < side; s++) {
      const a = ((s % SPOKES) / SPOKES) * TAU
      const c = Math.cos(a)
      const d = Math.sin(a)
      const climb = Math.min(1, t / 0.9)
      const reach = RIM + (FOOT - RIM) * (1 - climb) ** 1.75
      const gully = fbm3(c * 3.4, d * 3.4, climb * 1.4, 4)
      const radius = t > 0.9 ? RIM * (1 - inside * 0.75) : reach * (1 + gully * 0.16)
      const rim = fbm3(c * 1.3 + 9, d * 1.3, 2, 2) * 9
      const y = HEIGHT * climb ** 1.12 + rim * climb ** 4 - inside * 12 + gully * 5 * (1 - climb)
      positions.push(c * radius, y, d * radius)
      uvs.push(s / SPOKES, climb - inside)
      if (r === RINGS || s === SPOKES) continue
      const k = r * side + s
      indices.push(k, k + side, k + 1, k + 1, k + side, k + side + 1)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const material = patchMaterial(
    new THREE.MeshStandardMaterial({ color: 0x3a3032, roughness: 1 }),
    'volcano',
    {
      vertexHead: 'varying vec3 vAt;\nvarying vec2 vWhere;',
      vertex: { begin_vertex: 'vAt = position;\nvWhere = uv;' },
      fragmentHead: `uniform sampler2D uNoise;\nuniform float uTime;\nuniform float uNight;
        varying vec3 vAt;\nvarying vec2 vWhere;\nfloat vHot;`,
      fragment: {
        color_fragment: `{
          vec4 big = texture2D(uNoise, vec2(vWhere.x * 3.0, vWhere.y * 0.8));
          vec4 fine = texture2D(uNoise, vAt.xz * 0.05 + vAt.y * 0.03);
          diffuseColor.rgb *= 0.5 + 0.6 * big.b + 0.4 * fine.g;
          // Rivers start at the rim, wander, and thin out on the way down
          float wander = (texture2D(uNoise, vec2(vWhere.x * 2.0, vWhere.y * 0.7 + 0.2)).r - 0.5) * 0.09;
          float lane = (vWhere.x + wander) * 11.0;
          float id = floor(lane);
          float longer = fract(sin(id * 91.7) * 437.5);
          float width = 0.05 + 0.11 * smoothstep(0.2, 1.0, vWhere.y);
          float river = 1.0 - smoothstep(width * 0.35, width, abs(fract(lane) - 0.5) + (fine.r - 0.5) * 0.06);
          river *= step(0.2, longer) * smoothstep(1.02 - longer * 0.85, 1.16 - longer * 0.85, vWhere.y);
          float run = texture2D(uNoise, vec2(vWhere.x * 14.0, vWhere.y * 2.2 + uTime * 0.012)).r;
          vHot = max(river * (0.55 + 0.8 * run), smoothstep(0.93, 1.0, vWhere.y) * 0.5);
          vHot = max(vHot, step(vWhere.y, 0.98) * step(length(vAt.xz), 12.0) * 1.4);
        }`,
        emissivemap_fragment:
          'totalEmissiveRadiance += mix(vec3(1.0, 0.1, 0.01), vec3(1.2, 0.5, 0.1), vHot * 0.6) * vHot * (1.3 + uNight * 0.5);',
      },
    }
  )
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'VolcanoCone'
  return mesh
}

/** Smoke, lit from below: soft puffs that rise, spread and lean away on the wind. */
function buildPlume(): THREE.Points {
  const count = 46
  const seeds = new Float32Array(count * 2)
  for (let i = 0; i < count; i++) seeds.set([i / count, (i * 0.6180339) % 1], i * 2)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3))
  geometry.setAttribute('seed', new THREE.BufferAttribute(seeds, 2))
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: worldUniforms.uTime,
      uNight: worldUniforms.uNight,
      uNoise: worldUniforms.uNoise,
      uSky: worldUniforms.uSkyColor,
      uScreen: { value: 800 },
    },
    vertexShader: /* glsl */ `
      attribute vec2 seed;
      uniform float uTime;
      uniform float uScreen;
      varying float vAge;
      varying float vSeed;
      void main() {
        vAge = fract(seed.x + uTime * 0.007);
        vSeed = seed.y;
        float rise = pow(vAge, 0.8);
        vec3 at = vec3(rise * rise * 95.0, ${(HEIGHT - 4).toFixed(1)} + rise * 105.0, rise * rise * 26.0);
        float loose = 4.0 + 20.0 * rise;
        at.x += (seed.y - 0.5) * loose;
        at.z += (fract(seed.y * 7.3) - 0.5) * loose;
        vec4 view = modelViewMatrix * vec4(at, 1.0);
        gl_Position = projectionMatrix * view;
        gl_PointSize = min((16.0 + 62.0 * rise) * uScreen * projectionMatrix[1][1] * 0.5 / length(view.xyz), 1000.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uNoise;
      uniform vec3 uSky;
      uniform float uNight;
      varying float vAge;
      varying float vSeed;
      void main() {
        vec2 p = gl_PointCoord - 0.5;
        float n = texture2D(uNoise, gl_PointCoord * 0.2 + vSeed * 7.0 + vAge * 0.12).r;
        float puff = smoothstep(0.5, 0.12, length(p) + (n - 0.5) * 0.42);
        float light = 0.55 + 0.5 * smoothstep(0.3, -0.35, p.y + (n - 0.5) * 0.5);
        vec3 c = mix(vec3(0.16, 0.13, 0.13), uSky, 0.32) * light * mix(1.0, 0.45, uNight);
        c += vec3(0.95, 0.2, 0.03) * pow(1.0 - vAge, 7.0) * (0.35 + 0.5 * uNight);
        gl_FragColor = vec4(c, puff * 0.42 * smoothstep(0.0, 0.05, vAge) * (1.0 - smoothstep(0.55, 1.0, vAge)));
        #include <colorspace_fragment>
      }`,
  })
  const points = new THREE.Points(geometry, material)
  points.name = 'VolcanoSmoke'
  points.frustumCulled = false
  points.renderOrder = 3
  const size = new THREE.Vector2()
  points.onBeforeRender = (renderer) => {
    renderer.getDrawingBufferSize(size)
    material.uniforms.uScreen.value = size.y
  }
  return points
}
