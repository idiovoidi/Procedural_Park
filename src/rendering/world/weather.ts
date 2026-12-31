import { WATER_LEVEL } from '@systems/terrain/terrain-height'
import * as THREE from 'three'
import type { Weather } from './themes'
import { worldUniforms } from './world-uniforms'

interface WeatherLook {
  count: number
  /** Side of the box of air round the camera that is kept full, in metres. */
  box: number
  /** Metres a second: along x, up, along z. */
  drift: [number, number, number]
  /** How far each speck wanders off its line, in metres. */
  sway: number
  /** Size in metres. */
  size: number
  color: number
  /** Glows by itself instead of taking the light of the sky. */
  glow: boolean
}

const LOOKS: Record<Weather, WeatherLook> = {
  snow: {
    count: 2600,
    box: 34,
    drift: [0.55, -1.15, 0.3],
    sway: 0.35,
    size: 0.05,
    color: 0xffffff,
    glow: false,
  },
  embers: {
    count: 900,
    box: 40,
    drift: [0.5, 0.75, 0.35],
    sway: 0.7,
    size: 0.045,
    color: 0xff7a26,
    glow: true,
  },
  petals: {
    count: 520,
    box: 34,
    drift: [0.8, -0.42, 0.45],
    sway: 0.8,
    size: 0.075,
    color: 0xffc4d6,
    glow: false,
  },
  // Specks of life adrift in the sea
  motes: {
    count: 1100,
    box: 24,
    drift: [0.09, -0.05, 0.06],
    sway: 0.3,
    size: 0.022,
    color: 0xffffff,
    glow: false,
  },
}

/**
 * Specks in the air. One boxful is wrapped round wherever the camera stands, in the shader, so it
 * never runs out and costs one draw.
 */
export class WeatherField {
  public readonly points: THREE.Points
  private readonly count: number

  constructor(kind: Weather) {
    const look = LOOKS[kind]
    this.count = look.count
    const seeds = new Float32Array(look.count * 4)
    // A low-discrepancy scatter: even, with no clumps
    for (let i = 0; i < look.count; i++) {
      seeds.set(
        [(i * 0.7548776) % 1, (i * 0.5698402) % 1, (i * 0.8191725) % 1, (i * 0.6180339) % 1],
        i * 4
      )
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(look.count * 3), 3)
    )
    geometry.setAttribute('seed', new THREE.BufferAttribute(seeds, 4))
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: look.glow ? THREE.AdditiveBlending : THREE.NormalBlending,
      defines: { [kind.toUpperCase()]: '' },
      uniforms: {
        uTime: worldUniforms.uTime,
        uNight: worldUniforms.uNight,
        uSky: worldUniforms.uSkyColor,
        uColor: { value: new THREE.Color(look.color) },
        uDrift: { value: new THREE.Vector3(...look.drift) },
        uBox: { value: look.box },
        uSway: { value: look.sway },
        uSize: { value: look.size },
        uScreen: { value: 800 },
      },
      vertexShader: /* glsl */ `
        attribute vec4 seed;
        uniform float uTime;
        uniform float uBox;
        uniform float uSway;
        uniform float uSize;
        uniform float uScreen;
        uniform vec3 uDrift;
        varying float vFade;
        varying float vTurn;
        void main() {
          float pace = 0.65 + 0.7 * seed.w;
          vec3 at = seed.xyz * uBox + uDrift * uTime * pace;
          float swing = uTime * (0.7 + seed.w) + seed.x * 40.0;
          at += vec3(sin(swing), 0.3 * sin(swing * 1.7), cos(swing * 0.8)) * uSway;
          at = mod(at - cameraPosition, uBox) - uBox * 0.5 + cameraPosition;
          vec4 view = viewMatrix * vec4(at, 1.0);
          gl_Position = projectionMatrix * view;
          float dist = length(view.xyz);
          vFade = smoothstep(0.5, 0.36, dist / uBox) * smoothstep(0.4, 1.4, dist);
          #ifdef MOTES
            float deep = ${WATER_LEVEL.toFixed(3)} - at.y;
            vFade *= step(0.0, deep) * step(cameraPosition.y, ${WATER_LEVEL.toFixed(3)}) * (0.25 + 0.5 * exp(-deep * 0.05));
          #endif
          vTurn = swing * 1.3;
          gl_PointSize = clamp(uSize * (0.6 + 0.8 * seed.y) * uScreen * projectionMatrix[1][1] * 0.5 / dist, 1.0, 26.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform vec3 uSky;
        uniform float uNight;
        varying float vFade;
        varying float vTurn;
        void main() {
          vec2 p = gl_PointCoord - 0.5;
          #ifdef PETALS
            // A petal seen turning over: an oval that narrows and widens
            p = mat2(cos(vTurn), sin(vTurn), -sin(vTurn), cos(vTurn)) * p;
            p.y /= 0.35 + 0.65 * abs(sin(vTurn * 0.9));
          #endif
          float round = smoothstep(0.5, 0.18, length(p));
          #ifdef EMBERS
            vec3 c = uColor * (0.9 + 0.8 * sin(vTurn * 2.0) * 0.5 + uNight);
          #elif defined(MOTES)
            vec3 c = uSky * 1.7 + 0.05;
          #else
            vec3 c = uColor * mix(vec3(0.95), uSky * 1.3 + 0.12, uNight);
          #endif
          gl_FragColor = vec4(c, round * vFade * 0.9);
          #include <colorspace_fragment>
        }`,
    })
    this.points = new THREE.Points(geometry, material)
    this.points.name = 'Weather'
    this.points.frustumCulled = false
    this.points.renderOrder = 4
    const size = new THREE.Vector2()
    this.points.onBeforeRender = (renderer) => {
      renderer.getDrawingBufferSize(size)
      material.uniforms.uScreen.value = size.y
    }
  }

  /** Draw this share of the specks (slow machines get fewer). */
  public setShare(share: number): void {
    this.points.geometry.setDrawRange(0, Math.round(this.count * Math.min(1, share)))
  }
}
