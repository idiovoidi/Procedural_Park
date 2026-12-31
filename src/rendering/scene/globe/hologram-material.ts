import { worldUniforms } from '@rendering/world/world-uniforms'
import * as THREE from 'three'

const VERTEX = /* glsl */ `
varying vec2 vMap;
varying vec3 vDir;
varying vec3 vFacing;
varying vec3 vView;
varying float vUp;
void main() {
  vMap = uv;
  vDir = normalize(position);
  vFacing = normalize(normalMatrix * vDir);
  vec4 at = modelViewMatrix * vec4(position, 1.0);
  vView = -at.xyz;
  vUp = (modelMatrix * vec4(position, 1.0)).y;
  gl_Position = projectionMatrix * at;
}
`

/**
 * Light, not paint: the colour written is what the hologram gives off, and alpha is how much of
 * the world behind it hides, so it reads against a bright sky and glows against a dark one.
 */
const FRAGMENT = /* glsl */ `
uniform sampler2D uMap;
uniform float uTime;
uniform float uNight;
uniform vec3 uChosen;
uniform vec3 uChosenColor;
uniform float uChosenOn;
uniform float uFlare;
varying vec2 vMap;
varying vec3 vDir;
varying vec3 vFacing;
varying vec3 vView;
varying float vUp;

// A line every whole number of x, about a pixel and a half wide, fading where they crowd
float rule(float x, float width) {
  float w = fwidth(x);
  float d = abs(fract(x - 0.5) - 0.5);
  return (1.0 - smoothstep(w * width, w * (width + 1.0), d)) * (1.0 - smoothstep(0.12, 0.4, w));
}

void main() {
  vec4 spot = texture2D(uMap, vMap);
  float height = spot.a;
  float step1 = max(fwidth(height), 0.0015);
  float land = smoothstep(0.5 - step1, 0.5 + step1, height);
  float coast = 1.0 - smoothstep(step1 * 1.2, step1 * 2.6, abs(height - 0.5));
  vec3 country = spot.rgb * spot.rgb;
  float edge = pow(1.0 - clamp(dot(normalize(vFacing), normalize(vView)), 0.0, 1.0), 2.4);

  // Graticule: a line every fifteen degrees
  float grid = max(rule(vMap.x * 24.0, 0.4) * smoothstep(0.02, 0.2, 1.0 - abs(vDir.y)), rule(vMap.y * 12.0, 0.4));
  vec3 beam = vec3(0.16, 0.78, 0.86);
#ifdef BACK
  gl_FragColor = vec4((beam * (grid * 0.22 + coast * 0.45) + country * land * 0.1), 0.0);
#else
  vec3 glow = beam * (0.05 + grid * 0.16);
  // Contours climb the land
  float rise = (height - 0.5) * 22.0;
  float contour = land * rule(rise, 0.5);
  float dots = 0.6;
  #ifndef PLAIN
    // Land is laid down in small dots, closer than they can be counted from afar
    float row = vMap.y * 150.0;
    float around = floor(cos((floor(row) + 0.5 - 75.0) / 150.0 * 3.14159) * 300.0);
    vec2 cell = fract(vec2(vMap.x * around, row)) - 0.5;
    float fine = fwidth(row);
    dots = mix(1.0 - smoothstep(0.26, 0.26 + fine * 1.4, length(cell)), 0.42, smoothstep(0.25, 0.7, fine));
  #endif
  glow += country * land * (0.24 + dots * 0.62 + contour * 0.35 + clamp(rise * 0.03, 0.0, 0.3));
  glow += mix(beam, country, 0.6) * coast * 1.05;
  glow += beam * edge * 0.85;

  // The chosen place: its country lights up and rings run out from it
  float away = acos(clamp(dot(normalize(vDir), uChosen), -1.0, 1.0));
  float near = exp(-away * away * 9.0) * uChosenOn;
  float ring = smoothstep(0.03, 0.0, abs(away - fract(uTime * 0.35) * 0.55)) * (1.0 - fract(uTime * 0.35));
  glow += uChosenColor * near * land * 0.45 + uChosenColor * ring * uChosenOn * 0.8;

  // Scan lines hold still in the air while the planet turns through them, and one bright sweep
  float lines = 0.9 + 0.1 * sin(vUp * 46.0 - uTime * 2.0);
  float sweep = smoothstep(0.22, 0.0, abs(fract(vUp * 0.09 - uTime * 0.07) - 0.5) * 11.0) * 0.3;
  glow *= lines + sweep;
  glow *= 0.97 + 0.03 * sin(uTime * 23.0) * sin(uTime * 7.3);
  glow *= mix(1.0, 1.15, uNight);
  glow += mix(beam, uChosenColor, uChosenOn) * uFlare * (0.6 + 1.6 * edge);

  float body = mix(0.8, 0.62, uNight) + land * 0.1 + edge * 0.1;
  vec3 deep = vec3(0.006, 0.035, 0.055) * body;
  gl_FragColor = vec4(deep + glow, body);
#endif
  #include <colorspace_fragment>
}
`

export interface HologramUniforms {
  uChosen: { value: THREE.Vector3 }
  uChosenColor: { value: THREE.Color }
  /** 0 with nothing chosen, 1 with a place picked out. */
  uChosenOn: { value: number }
  /** 0 at rest, 1 as a journey starts. */
  uFlare: { value: number }
}

/** The planet's near and far side. They share their uniforms, so one change reaches both. */
export function hologramMaterials(map: THREE.Texture): {
  front: THREE.ShaderMaterial
  back: THREE.ShaderMaterial
  uniforms: HologramUniforms
} {
  const uniforms: HologramUniforms = {
    uChosen: { value: new THREE.Vector3(0, 0, 1) },
    uChosenColor: { value: new THREE.Color(0x57e3e8) },
    uChosenOn: { value: 0 },
    uFlare: { value: 0 },
  }
  const make = (side: THREE.Side, defines: Record<string, string>) =>
    new THREE.ShaderMaterial({
      uniforms: {
        ...uniforms,
        uMap: { value: map },
        uTime: worldUniforms.uTime,
        uNight: worldUniforms.uNight,
      },
      defines,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      side,
      transparent: true,
      depthWrite: false,
      // Light adds; alpha hides what is behind
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    })
  return { front: make(THREE.FrontSide, {}), back: make(THREE.BackSide, { BACK: '' }), uniforms }
}
