import * as THREE from 'three'
import { worldUniforms } from './world-uniforms'

const VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 at = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0);
  gl_Position = at.xyww;
}
`

const FRAGMENT = /* glsl */ `
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uSun;
uniform vec3 uSunFrom;
uniform vec3 uCloud;
uniform float uClouds;
uniform float uStars;
uniform float uDusk;
uniform float uAurora;
uniform float uTime;
uniform sampler2D uNoise;
varying vec3 vDir;

float hash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}

void main() {
  vec3 d = normalize(vDir);
  float up = max(d.y, 0.0);
  float toSun = max(dot(d, uSunFrom), 0.0);
  vec3 sky = mix(uHorizon, uZenith, 1.0 - pow(1.0 - up, 2.6));
  // Air glows round the sun, more so near the horizon
  sky += uSun * (pow(toSun, 6.0) * 0.10 + pow(toSun, 48.0) * 0.16) * (1.0 - up * 0.5);
  sky = mix(sky, vec3(0.95, 0.42, 0.18), uDusk * pow(1.0 - up, 5.0) * (0.35 + 0.65 * toSun));

  float day = 1.0 - uStars;
  if (uStars > 0.01 && d.y > 0.0) {
    vec3 cell = floor(d * 170.0);
    float star = hash(cell);
    float near = 1.0 - smoothstep(0.1, 0.5, length(fract(d * 170.0) - 0.5));
    float twinkle = 0.75 + 0.25 * sin(uTime * 2.0 + star * 900.0);
    sky += vec3(0.8, 0.88, 1.0) * step(0.9955, star) * near * twinkle * smoothstep(0.03, 0.35, up) * uStars * 1.3;
  }
  if (uAurora > 0.01 && d.y > 0.02) {
    // Curtains of light: a folded band, combed into upright rays
    vec2 at = d.xz / (d.y + 0.3);
    float fold = texture2D(uNoise, at * 0.05 + uTime * 0.0016).r;
    float band = texture2D(uNoise, vec2(at.x * 0.05 + fold * 0.42, at.y * 0.02 + uTime * 0.0022)).g;
    float ray = smoothstep(0.25, 0.8, texture2D(uNoise, vec2(at.x * 0.55 + fold * 3.0, at.y * 0.035 + uTime * 0.004)).r);
    // Brightest along the lower hem, fading upward
    float hem = smoothstep(0.5, 0.56, band) * (1.0 - smoothstep(0.56, 0.78, band));
    float glow = hem * (0.28 + 0.72 * ray) * smoothstep(0.02, 0.3, d.y);
    vec3 tint = mix(vec3(0.08, 0.95, 0.5), vec3(0.42, 0.25, 0.95), smoothstep(0.5, 0.85, fold + up * 0.35));
    sky += tint * glow * uAurora;
  }
  // Sun by day, a soft moon by night
  float size = mix(0.99955, 0.99925, uStars);
  float disc = smoothstep(size, size + 0.00025, dot(d, uSunFrom));
  sky = mix(sky, uSun * mix(1.0, 1.5, day), disc);

  if (d.y > 0.0 && uClouds > 0.0) {
    vec2 at = d.xz / (d.y + 0.16);
    vec2 drift = vec2(uTime * 0.0012, uTime * 0.0005);
    float shape = texture2D(uNoise, at * 0.085 + drift).r * 0.62
      + texture2D(uNoise, at * 0.23 - drift * 0.6).r * 0.26
      + texture2D(uNoise, at * 0.11 + drift).g * 0.12;
    float cover = smoothstep(1.0 - uClouds, 1.28 - uClouds, shape);
    float thick = smoothstep(1.05 - uClouds, 1.5 - uClouds, shape);
    vec3 cloud = uCloud * mix(1.0, 0.74, thick) + uSun * pow(toSun, 8.0) * 0.12;
    cloud = mix(cloud, vec3(1.0, 0.55, 0.36), uDusk * 0.6);
    sky = mix(sky, mix(cloud, uHorizon, 0.25), cover * smoothstep(0.02, 0.3, d.y) * 0.9);
  }
  // Ground side, only ever seen in reflections
  sky = mix(sky, uHorizon * 0.55, smoothstep(0.0, -0.25, d.y));
  gl_FragColor = vec4(sky, 1.0);
  #include <colorspace_fragment>
}
`

export interface SkyUniforms {
  uZenith: { value: THREE.Color }
  uHorizon: { value: THREE.Color }
  uSun: { value: THREE.Color }
  uSunFrom: { value: THREE.Vector3 }
  uCloud: { value: THREE.Color }
  uClouds: { value: number }
  uStars: { value: number }
  uDusk: { value: number }
  uAurora: { value: number }
}

/** The sky: a dome that always surrounds the camera, with sun or moon, stars and drifting cloud. */
export function buildSky(): { mesh: THREE.Mesh; uniforms: SkyUniforms } {
  const uniforms: SkyUniforms = {
    uZenith: { value: new THREE.Color() },
    uHorizon: { value: new THREE.Color() },
    uSun: { value: new THREE.Color() },
    uSunFrom: { value: new THREE.Vector3(0, 1, 0) },
    uCloud: { value: new THREE.Color() },
    uClouds: { value: 0 },
    uStars: { value: 0 },
    uDusk: { value: 0 },
    uAurora: { value: 0 },
  }
  const mesh = new THREE.Mesh(
    new THREE.IcosahedronGeometry(100, 3),
    new THREE.ShaderMaterial({
      uniforms: { ...uniforms, uTime: worldUniforms.uTime, uNoise: worldUniforms.uNoise },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    })
  )
  mesh.name = 'Sky'
  mesh.frustumCulled = false
  // Last, so only the sky that shows is worked out
  mesh.renderOrder = 10
  return { mesh, uniforms }
}
