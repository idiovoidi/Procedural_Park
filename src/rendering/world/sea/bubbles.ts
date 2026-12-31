import { WATER_LEVEL } from '@systems/terrain/terrain-height'
import * as THREE from 'three'
import { worldUniforms } from '../world-uniforms'
import { SEA_GLSL } from './sea-light'
import { seaUniforms } from './sea-uniforms'

/** Bubbles in one stream. */
const EACH = 34
const RISE_M = 16

/** Thin streams of bubbles rising from cracks in the sea floor. */
export function buildBubbles(
  spots: ReadonlyArray<{ x: number; y: number; z: number }>
): THREE.Points {
  const position = new Float32Array(spots.length * EACH * 3)
  const seeds = new Float32Array(spots.length * EACH * 2)
  spots.forEach((spot, s) => {
    for (let i = 0; i < EACH; i++) {
      const k = s * EACH + i
      position.set([spot.x, spot.y, spot.z], k * 3)
      seeds.set([(k * 0.7548776) % 1, (k * 0.5698402) % 1], k * 2)
    }
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
  geometry.setAttribute('seed', new THREE.BufferAttribute(seeds, 2))
  const screen = { value: 800 }
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { ...seaUniforms, uTime: worldUniforms.uTime, uScreen: screen },
    vertexShader: /* glsl */ `
      attribute vec2 seed;
      uniform float uTime;
      uniform float uScreen;
      varying float vShow;
      varying float vLight;
      ${SEA_GLSL}
      void main() {
        // They come in bursts, and wander more the higher they get
        float t = fract(seed.x + uTime * (0.055 + 0.03 * seed.y));
        vec3 at = position + vec3(0.0, t * ${RISE_M.toFixed(1)}, 0.0);
        float swing = uTime * 2.4 + seed.y * 50.0 + t * 20.0;
        at.xz += (0.05 + 0.5 * t) * vec2(sin(swing), cos(swing * 0.83)) * (0.4 + seed.y) + (seed - 0.5) * 0.25;
        vec4 view = viewMatrix * vec4(at, 1.0);
        gl_Position = projectionMatrix * view;
        float dist = length(view.xyz);
        float size = (0.018 + 0.05 * seed.y * seed.y) * (0.7 + 0.8 * t);
        vShow = smoothstep(0.0, 0.04, t) * smoothstep(1.0, 0.85, t) * step(at.y, SEA_LEVEL) * smoothstep(46.0, 20.0, dist);
        vLight = dot(seaDaylight(at.y), vec3(0.2, 0.4, 0.4));
        gl_PointSize = clamp(size * uScreen * projectionMatrix[1][1] / dist, 1.0, 40.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uWater;
      varying float vShow;
      varying float vLight;
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;
        float rim = smoothstep(0.55, 0.95, r);
        float spark = smoothstep(0.35, 0.05, length(p - vec2(-0.35, -0.4)));
        vec3 c = (uWater * 2.2 + 0.12) * vLight * (0.5 + rim) + spark * vLight * 1.4;
        gl_FragColor = vec4(c, vShow * (0.12 + 0.6 * rim + 0.7 * spark));
        #include <colorspace_fragment>
      }`,
  })
  const points = new THREE.Points(geometry, material)
  points.name = 'Bubbles'
  points.frustumCulled = false
  points.renderOrder = 6
  const size = new THREE.Vector2()
  points.onBeforeRender = (renderer) => {
    screen.value = renderer.getDrawingBufferSize(size).y / 2
  }
  return points
}

/** Where a stream starts: on the floor, and only where it has room to rise. */
export function bubbleSpots(
  places: ReadonlyArray<readonly [number, number]>,
  heightAt: (x: number, z: number) => number
): Array<{ x: number; y: number; z: number }> {
  return places
    .map(([x, z]) => ({ x, y: heightAt(x, z) + 0.1, z }))
    .filter((spot) => spot.y < WATER_LEVEL - 2)
}
