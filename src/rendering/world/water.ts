import { WATER_LEVEL } from '@systems/terrain/terrain-height'
import * as THREE from 'three'
import { BUMP_GLSL, patchMaterial } from './world-uniforms'

const HEAD = /* glsl */ `
uniform sampler2D uNoise;
uniform sampler2D uGroundHeight;
uniform float uMapSize;
uniform float uTime;
uniform vec3 uSkyColor;
varying vec3 vWorld;
float wRipple;
${BUMP_GLSL}
`

const COLOR = /* glsl */ `
{
  vec2 p = vWorld.xz;
  vec2 at = p / uMapSize + 0.5;
  bool inside = all(greaterThan(at, vec2(0.0))) && all(lessThan(at, vec2(1.0)));
  float deep = inside ? ${WATER_LEVEL.toFixed(3)} - texture2D(uGroundHeight, at).r : 4.0;
  float a = texture2D(uNoise, p * 0.09 + vec2(uTime * 0.008, uTime * 0.005)).g;
  float b = texture2D(uNoise, p * 0.17 - vec2(uTime * 0.007, -uTime * 0.01)).r;
  float c = texture2D(uNoise, p * 0.021 + uTime * 0.002).r;
  float dist = length(vViewPosition);
  wRipple = (a * 0.045 + b * 0.05) * (0.5 + c) * (1.0 - smoothstep(30.0, 160.0, dist));
  float depth = smoothstep(0.0, 1.5, deep);
  diffuseColor.rgb = mix(diffuseColor.rgb * vec3(1.5, 1.55, 1.25), diffuseColor.rgb * 0.5, depth);
  float facing = clamp(normalize(vViewPosition).y, 0.0, 1.0);
  diffuseColor.a = smoothstep(-0.02, 0.35, deep) * mix(0.62, 0.95, max(depth, smoothstep(10.0, 90.0, dist)));
  // A thin broken line of foam that breathes along the shore
  float lap = deep + (b - 0.5) * 0.22 + sin(uTime * 0.7 + c * 14.0) * 0.035;
  float foam = smoothstep(0.17, 0.09, lap) * smoothstep(-0.02, 0.05, lap) * smoothstep(0.35, 0.6, a);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75, 0.8, 0.8), foam * 0.6);
  diffuseColor.a = max(diffuseColor.a, foam * 0.6);
}
`

/** A sheet of water: clear in the shallows, dark and mirror-like over depth, foam at the shore. */
export function buildWater(size: number, color: number): THREE.Mesh {
  const geometry = new THREE.PlaneGeometry(size, size)
  geometry.rotateX(-Math.PI / 2)
  geometry.translate(0, WATER_LEVEL, 0)
  const material = patchMaterial(
    new THREE.MeshStandardMaterial({
      color,
      transparent: true,
      roughness: 0.07,
      metalness: 0,
      envMapIntensity: 1.6,
      depthWrite: false,
    }),
    'water',
    {
      vertexHead: 'varying vec3 vWorld;',
      vertex: { begin_vertex: 'vWorld = position;' },
      fragmentHead: HEAD,
      fragment: {
        color_fragment: COLOR,
        normal_fragment_maps:
          'normal = worldBump(normal, -vViewPosition, wRipple, 0.35, faceDirection);',
        // Water turns to mirror at a glance: add the sky where it is seen edge-on
        emissivemap_fragment: `{
          float edge = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 4.0);
          totalEmissiveRadiance += uSkyColor * edge * 0.55;
        }`,
      },
    }
  )
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'Water'
  mesh.receiveShadow = true
  mesh.renderOrder = 1
  return mesh
}

/** Lively water for a small basin, such as the plaza fountain. */
export function createPoolMaterial(color: number): THREE.MeshStandardMaterial {
  return patchMaterial(
    new THREE.MeshStandardMaterial({ color, roughness: 0.06, envMapIntensity: 1.6 }),
    'pool',
    {
      vertexHead: 'varying vec3 vWorld;',
      vertex: { begin_vertex: 'vWorld = (modelMatrix * vec4(position, 1.0)).xyz;' },
      fragmentHead: `uniform sampler2D uNoise;\nuniform float uTime;\nuniform vec3 uSkyColor;\nvarying vec3 vWorld;\n${BUMP_GLSL}`,
      fragment: {
        color_fragment: `float wRipple = texture2D(uNoise, vWorld.xz * 0.3 + uTime * 0.05).r * 0.05
          + texture2D(uNoise, vWorld.xz * 0.5 - uTime * 0.07).g * 0.04;
          diffuseColor.rgb *= 0.8 + wRipple * 5.0;`,
        normal_fragment_maps:
          'normal = worldBump(normal, -vViewPosition, wRipple, 0.5, faceDirection);',
        emissivemap_fragment: `totalEmissiveRadiance += uSkyColor * 0.3
          * pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0);`,
      },
    }
  )
}

