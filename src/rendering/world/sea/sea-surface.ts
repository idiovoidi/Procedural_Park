import { WATER_LEVEL } from '@systems/terrain/terrain-height'
import * as THREE from 'three'
import { BUMP_GLSL, patchMaterial, worldUniforms } from '../world-uniforms'
import { SEA_GLSL } from './sea-light'
import { seaUniforms } from './sea-uniforms'
import { buildSunShafts } from './sun-shafts'

/** Slope of the ripples at a spot, from the shared noise: two trains of them crossing. */
const RIPPLES = /* glsl */ `
vec2 seaSlope(vec2 p, float t) {
  const float e = 0.35;
  vec2 a = p * 0.055 + vec2(t * 0.011, t * 0.006);
  vec2 b = p * 0.125 - vec2(t * 0.013, -t * 0.016);
  float here = texture2D(uNoise, a).g * 1.6 + texture2D(uNoise, b).r * 0.7;
  float east = texture2D(uNoise, a + vec2(e * 0.055, 0.0)).g * 1.6 + texture2D(uNoise, b + vec2(e * 0.125, 0.0)).r * 0.7;
  float south = texture2D(uNoise, a + vec2(0.0, e * 0.055)).g * 1.6 + texture2D(uNoise, b + vec2(0.0, e * 0.125)).r * 0.7;
  return vec2(east - here, south - here) / e;
}
`

const TOP = /* glsl */ `
{
  vec2 p = vWorld.xz;
  vec2 at = p / uMapSize + 0.5;
  bool inside = all(greaterThan(at, vec2(0.0))) && all(lessThan(at, vec2(1.0)));
  float deep = inside ? SEA_TOP - texture2D(uGroundHeight, at).r : 60.0;
  float a = texture2D(uNoise, p * 0.09 + vec2(uTime * 0.008, uTime * 0.005)).g;
  float b = texture2D(uNoise, p * 0.17 - vec2(uTime * 0.007, -uTime * 0.01)).r;
  float c = texture2D(uNoise, p * 0.021 + uTime * 0.002).r;
  float dist = length(vViewPosition);
  wRipple = (a * 0.06 + b * 0.055) * (0.5 + c) * (1.0 - smoothstep(30.0, 180.0, dist));
  // Pale over sand, turquoise over the reef, dark blue past its edge
  vec3 shoal = diffuseColor.rgb * vec3(2.1, 2.0, 1.5);
  vec3 blue = diffuseColor.rgb * vec3(0.18, 0.34, 0.62);
  diffuseColor.rgb = mix(shoal, diffuseColor.rgb, smoothstep(0.4, 3.2, deep));
  diffuseColor.rgb = mix(diffuseColor.rgb, blue, smoothstep(6.0, 22.0, deep));
  diffuseColor.a = smoothstep(-0.02, 0.3, deep) * mix(0.3, 0.94, max(smoothstep(0.2, 11.0, deep), smoothstep(14.0, 110.0, dist)));
  float lap = deep + (b - 0.5) * 0.22 + sin(uTime * 0.7 + c * 14.0) * 0.06;
  float foam = smoothstep(0.24, 0.1, lap) * smoothstep(-0.02, 0.05, lap) * smoothstep(0.3, 0.55, a);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.85, 0.9, 0.9), foam * 0.8);
  diffuseColor.a = max(diffuseColor.a, foam * 0.8);
}
`

/** The sea from above. */
function buildTop(size: number, color: number): THREE.Mesh {
  const geometry = new THREE.PlaneGeometry(size, size)
  geometry.rotateX(-Math.PI / 2)
  geometry.translate(0, WATER_LEVEL, 0)
  const material = patchMaterial(
    new THREE.MeshStandardMaterial({
      color,
      transparent: true,
      roughness: 0.07,
      metalness: 0,
      envMapIntensity: 1.5,
      depthWrite: false,
    }),
    'sea-top',
    {
      vertexHead: 'varying vec3 vWorld;',
      vertex: { begin_vertex: 'vWorld = position;' },
      fragmentHead: `
        #define SEA_TOP ${WATER_LEVEL.toFixed(3)}
        uniform sampler2D uNoise;
        uniform sampler2D uGroundHeight;
        uniform float uMapSize;
        uniform float uTime;
        uniform vec3 uSkyColor;
        varying vec3 vWorld;
        float wRipple;
        ${BUMP_GLSL}`,
      fragment: {
        color_fragment: TOP,
        normal_fragment_maps:
          'normal = worldBump(normal, -vViewPosition, wRipple, 0.35, faceDirection);',
        emissivemap_fragment: `{
          float edge = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 4.0);
          totalEmissiveRadiance += uSkyColor * edge * 0.5;
        }`,
      },
    }
  )
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'SeaTop'
  mesh.receiveShadow = true
  mesh.renderOrder = 1
  return mesh
}

/**
 * The sea from below: a bright round window on the sky overhead, where light can get in, and past
 * its edge a mirror of the water underneath.
 */
function buildUnderside(size: number): THREE.Mesh {
  const geometry = new THREE.PlaneGeometry(size, size)
  geometry.rotateX(-Math.PI / 2)
  geometry.translate(0, WATER_LEVEL, 0)
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    fog: false,
    uniforms: { ...seaUniforms, uTime: worldUniforms.uTime, uNoise: worldUniforms.uNoise },
    vertexShader: /* glsl */ `
      varying vec3 vAt;
      void main() {
        vAt = position;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uWater;
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uSun;
      uniform vec3 uSunFrom;
      uniform float uTime;
      uniform sampler2D uNoise;
      varying vec3 vAt;
      ${SEA_GLSL}
      ${RIPPLES}
      void main() {
        vec3 way = vAt - cameraPosition;
        float dist = length(way);
        way /= dist;
        vec2 slope = seaSlope(vAt.xz, uTime) * (1.0 - smoothstep(30.0, 120.0, dist) * 0.7);
        vec3 up = normalize(vec3(-slope.x, 1.0, -slope.y));
        float face = clamp(dot(way, up), 0.0, 1.0);
        // Light bends as it leaves: past a slant of about 49 degrees none does
        vec3 out1 = refract(way, -up, 1.33);
        float open = smoothstep(0.655, 0.72, face);
        vec3 sky = mix(uHorizon, uZenith, clamp(out1.y, 0.0, 1.0)) * 1.05;
        float toSun = max(dot(out1, uSunFrom), 0.0);
        sky += uSun * (pow(toSun, 420.0) * 9.0 + pow(toSun, 24.0) * 0.32 + pow(toSun, 5.0) * 0.06);
        // The mirror shows deep water, broken up by the ripples
        float glint = smoothstep(0.02, 0.2, length(slope)) ;
        vec3 mirror = uWater * mix(0.62, 1.5, glint * smoothstep(0.1, 0.65, face));
        vec3 c = mix(mirror, sky, open);
        c = seaBetween(c, uWater, cameraPosition.y, way.y, dist);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'SeaUnderside'
  mesh.renderOrder = 3
  return mesh
}

/** Open water in every direction, behind everything else: what is left when nothing is near. */
function buildDeep(): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: seaUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWay;
      ${SEA_GLSL}
      void main() {
        vWay = position;
        vec4 at = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
        gl_Position = cameraPosition.y < SEA_LEVEL ? at.xyww : vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uWater;
      varying vec3 vWay;
      ${SEA_GLSL}
      void main() {
        float up = min(normalize(vWay).y, 0.0);
        gl_FragColor = vec4(seaBetween(vec3(0.0), uWater, cameraPosition.y, up, 400.0), 1.0);
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(50, 3), material)
  mesh.name = 'SeaDeep'
  mesh.frustumCulled = false
  mesh.renderOrder = 10
  return mesh
}

/** The sheet of water over the whole map, both sides of it, and the water below. */
export function buildSeaSurface(size: number, color: number): THREE.Group {
  const group = new THREE.Group()
  group.name = 'SeaSurface'
  group.add(buildTop(size, color), buildUnderside(size * 1.6), buildDeep(), buildSunShafts())
  return group
}
