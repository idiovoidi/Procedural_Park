import * as THREE from 'three'
import { worldUniforms } from '../world-uniforms'
import { SEA_GLSL } from './sea-light'
import { seaUniforms } from './sea-uniforms'

const COUNT = 60
/** Side of the square of sea round the camera that is kept hung with shafts, in metres. */
const SPREAD = 64
const LENGTH = 30

/** Shafts of sunlight slanting down from the surface: one boxful, wrapped round the camera. */
export function buildSunShafts(): THREE.Mesh {
  const geometry = new THREE.InstancedBufferGeometry()
  // Across -1..1, down 0..1
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3)
  )
  geometry.setIndex([0, 2, 1, 1, 2, 3])
  const seeds = new Float32Array(COUNT * 4)
  for (let i = 0; i < COUNT; i++) {
    seeds.set(
      [(i * 0.7548776) % 1, (i * 0.5698402) % 1, (i * 0.8191725) % 1, (i * 0.6180339) % 1],
      i * 4
    )
  }
  geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4))
  geometry.instanceCount = COUNT
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { ...seaUniforms, uTime: worldUniforms.uTime, uNight: worldUniforms.uNight },
    vertexShader: /* glsl */ `
      attribute vec4 seed;
      uniform vec3 uSunFrom;
      uniform float uTime;
      varying vec2 vAt;
      varying float vShow;
      ${SEA_GLSL}
      void main() {
        // Straightened by the water, as sunlight is
        vec3 down = -normalize(vec3(uSunFrom.x * 0.55, 1.0, uSunFrom.z * 0.55));
        vec2 spot = seed.xy * ${SPREAD.toFixed(1)} + uTime * vec2(0.12, 0.05) * (seed.z - 0.3);
        spot = mod(spot - cameraPosition.xz, ${SPREAD.toFixed(1)}) - ${(SPREAD / 2).toFixed(1)} + cameraPosition.xz;
        float run = ${LENGTH.toFixed(1)} * (0.55 + 0.6 * seed.w);
        vec3 axis = vec3(spot.x, SEA_LEVEL, spot.y) + down * run * position.y;
        vec3 toEye = cameraPosition - axis;
        vec3 side = normalize(cross(down, toEye));
        float wide = (0.7 + 2.6 * seed.z * seed.z) * (0.7 + 0.8 * position.y);
        vec3 at = axis + side * position.x * wide;
        vAt = vec2(position.x, position.y);
        float far = length(spot - cameraPosition.xz);
        float flicker = 0.55 + 0.45 * sin(uTime * (0.25 + 0.4 * seed.w) + seed.x * 40.0);
        vShow = flicker * smoothstep(${(SPREAD * 0.5).toFixed(1)}, ${(SPREAD * 0.3).toFixed(1)}, far) * smoothstep(2.0, 7.0, far)
          * step(cameraPosition.y, SEA_LEVEL) * exp(-far * 0.03);
        gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uWater;
      uniform vec3 uSun;
      uniform float uNight;
      varying vec2 vAt;
      varying float vShow;
      void main() {
        float across = 1.0 - abs(vAt.x);
        float body = pow(across, 2.2);
        float fall = pow(1.0 - vAt.y, 1.5) * smoothstep(0.0, 0.04, vAt.y);
        vec3 c = (uWater * 0.9 + uSun * vec3(0.018, 0.05, 0.05)) * body * fall * vShow * mix(0.2, 0.16, uNight);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'SunShafts'
  mesh.frustumCulled = false
  mesh.renderOrder = 5
  return mesh
}
