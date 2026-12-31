import { TAU } from '@core/constants'
import { WATER_LEVEL } from '@systems/terrain/terrain-height'
import * as THREE from 'three'

/**
 * Light under water, for everything at once. Three.js already sends each material a few numbers
 * for fog; in the sea those numbers mean water instead, and the fog's own piece of shader is
 * swapped for one that knows about it. So the ground, plants, buildings and every creature get it
 * without any of them knowing, and no other world's shaders change: only maps in the sea use this
 * kind of fog (`THREE.FogExp2`).
 *
 * Water does two things to light. The deeper a thing lies the less daylight reaches it, red
 * first; and the further it is from the eye the more the water's own colour stands in front of it.
 */

const vec3 = (rgb: readonly number[]) => `vec3(${rgb.map((n) => n.toFixed(4)).join(', ')})`

/** Share of daylight lost for each metre of depth, by colour. */
export const SINK = [0.058, 0.04, 0.029] as const
/** Share of an object's own light lost for each metre to the eye. */
const VEIL = [0.05, 0.027, 0.023] as const
/** Metres at which the air above the sea hides things. */
const AIR_REACH = 300

/** GLSL: the light in the water between the eye and something `dist` metres off along `dir`. */
export const SEA_GLSL = /* glsl */ `
const float SEA_LEVEL = ${WATER_LEVEL.toFixed(3)};
const vec3 SEA_SINK = ${vec3(SINK)};
const vec3 SEA_VEIL = ${vec3(VEIL)};
vec3 seaDaylight(float y) {
  return exp(-max(0.0, SEA_LEVEL - y) * SEA_SINK);
}
// Brighter when looking up through sunlit water, darker when looking down
vec3 seaBetween(vec3 seen, vec3 water, float eyeY, float up, float dist) {
  vec3 a = SEA_VEIL - SEA_SINK * up;
  a = mix(vec3(1e-4), a, step(vec3(1e-4), abs(a)));
  vec3 own = water * seaDaylight(eyeY) * SEA_VEIL * (1.0 - exp(-a * dist)) / a;
  return seen * exp(-SEA_VEIL * dist) + own;
}
`

const PARS_VERTEX = /* glsl */ `
#ifdef USE_FOG
  varying float vFogDepth;
  #ifdef FOG_EXP2
    varying vec3 vSeaWay;
  #endif
#endif
`

const VERTEX = /* glsl */ `
#ifdef USE_FOG
  vFogDepth = -mvPosition.z;
  #ifdef FOG_EXP2
    vSeaWay = mvPosition.xyz;
  #endif
#endif
`

const PARS_FRAGMENT = /* glsl */ `
#ifdef USE_FOG
  uniform vec3 fogColor;
  varying float vFogDepth;
  #ifdef FOG_EXP2
    // In the sea: the clock
    uniform float fogDensity;
    varying vec3 vSeaWay;
    ${SEA_GLSL}
    // The net of light that ripples throw on whatever lies under them
    float seaNet(vec2 at) {
      vec2 p = mod(at, ${TAU.toFixed(5)}) - 250.0;
      vec2 q = p;
      float dark = 0.6;
      for (int i = 0; i < 3; i++) {
        float t = fogDensity * 0.55 * (1.0 - 3.5 / float(i + 2));
        q = p + vec2(cos(t - q.x) + sin(t + q.y), sin(t - q.y) + cos(t + q.x));
        dark += 1.0 / length(vec2(p.x * 0.005 / sin(q.x + t), p.y * 0.005 / cos(q.y + t)));
      }
      return min(pow(abs(1.17 - pow(dark / 3.0, 1.4)), 8.0), 1.6);
    }
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
#endif
`

const OPAQUE = /* glsl */ `
#if defined(USE_FOG) && defined(FOG_EXP2)
{
  float seaDist = length(vSeaWay);
  vec3 seaStep = vSeaWay * mat3(viewMatrix);
  vec3 seaAt = cameraPosition + seaStep;
  vec3 seaLit = seaDaylight(seaAt.y);
  #ifdef STANDARD
    vec3 seaOwn = totalEmissiveRadiance;
    #ifndef WORLD_LOW
      float seaDeep = SEA_LEVEL - seaAt.y;
      float seaFace = smoothstep(-0.15, 0.75, dot(normal, viewMatrix[1].xyz));
      float seaShow = seaFace * smoothstep(0.05, 0.9, seaDeep) * exp(-seaDeep * 0.055)
        * (1.0 - smoothstep(18.0, 46.0, seaDist));
      if (seaShow > 0.01) {
        // Slanting, so walls catch it too
        seaLit *= 1.0 + seaShow * (seaNet((seaAt.xz + seaAt.y * 0.4) * 0.75) * 1.9 - 0.22);
      }
    #endif
    outgoingLight = (outgoingLight - seaOwn) * seaLit + seaOwn;
  #else
    outgoingLight *= seaLit;
  #endif
  if (cameraPosition.y < SEA_LEVEL) {
    outgoingLight = seaBetween(outgoingLight, fogColor, cameraPosition.y, seaStep.y / max(seaDist, 1e-3), seaDist);
  }
}
#endif
`

const FRAGMENT = /* glsl */ `
#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = cameraPosition.y < SEA_LEVEL ? 0.0 : 1.0 - exp(-pow(vFogDepth / ${AIR_REACH.toFixed(1)}, 2.0));
  #else
    float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
  #endif
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
#endif
`

let taught = false

/** Teach Three.js's shaders about water. Shaders of dry worlds come out word for word the same. */
export function teachWater(): void {
  if (taught) return
  taught = true
  const chunk = THREE.ShaderChunk
  chunk.fog_pars_vertex = PARS_VERTEX
  chunk.fog_vertex = VERTEX
  chunk.fog_pars_fragment = PARS_FRAGMENT
  chunk.fog_fragment = FRAGMENT
  chunk.opaque_fragment = OPAQUE + chunk.opaque_fragment
}

/**
 * The fog's colour, which under water is a measurement and not a paint: Three.js converts paints
 * for the screen on the way to the shader, and this one must arrive as it is.
 */
class WaterColor extends THREE.Color {
  public under = false

  public override getRGB(target: THREE.RGB, colorSpace?: string): THREE.RGB {
    if (!this.under) return super.getRGB(target, colorSpace)
    target.r = this.r
    target.g = this.g
    target.b = this.b
    return target
  }
}

/** What the sea's shaders are told each frame. */
export class SeaFog extends THREE.FogExp2 {
  private readonly tone = new WaterColor()

  constructor() {
    super(0xffffff, 0)
    this.color = this.tone
  }

  /** `color` is the light in the water near the surface, or the haze of the air above it. */
  public set(color: THREE.Color, under: boolean, time: number): void {
    this.tone.copy(color)
    this.tone.under = under
    // Long enough that nobody sees it start again, short enough to stay exact in a shader
    this.density = time % 3600
  }
}
