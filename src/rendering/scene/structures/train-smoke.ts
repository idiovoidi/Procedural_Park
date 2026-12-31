import { worldUniforms } from '@rendering/world/world-uniforms'
import * as THREE from 'three'

const PUFFS = 26
/** Seconds a puff lasts, and how often one leaves the chimney standing still and at full steam. */
const LIFE = 2.6
const IDLE_GAP = 0.75
const BUSY_GAP = 0.13

/**
 * Soft white puffs from the engine's chimney: a slow breath at a halt, a steady trail on the move.
 * One draw; each puff hangs in the air where it was let go and drifts up as the train leaves it.
 */
export class Smoke {
  public readonly points: THREE.Points
  private readonly place = new Float32Array(PUFFS * 3)
  /** Age as a share of its life (1 is gone) and a number that makes each one different. */
  private readonly state = new Float32Array(PUFFS * 2).fill(1)
  private readonly geometry = new THREE.BufferGeometry()
  private readonly material: THREE.ShaderMaterial
  private wait = 0
  private next = 0

  constructor() {
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.place, 3))
    this.geometry.setAttribute('puff', new THREE.BufferAttribute(this.state, 2))
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uNight: worldUniforms.uNight,
        uSkyColor: worldUniforms.uSkyColor,
        uScreen: { value: 500 },
      },
      vertexShader: /* glsl */ `
        uniform float uScreen;
        attribute vec2 puff;
        varying float vFade;
        varying float vSeed;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float age = puff.x;
          vSeed = puff.y;
          float across = 0.35 + 1.5 * sqrt(age);
          // Thin close to the eye, so a rider never looks into a white wall
          vFade = smoothstep(0.0, 0.08, age) * pow(1.0 - age, 1.4) * smoothstep(1.6, 5.0, -mv.z);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = age >= 1.0 ? 0.0 : min(420.0, uScreen * projectionMatrix[1][1] * across / -mv.z);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uNight;
        uniform vec3 uSkyColor;
        varying float vFade;
        varying float vSeed;
        void main() {
          vec2 p = gl_PointCoord - 0.5;
          float a = atan(p.y, p.x);
          float edge = 0.4 + 0.05 * sin(a * 3.0 + vSeed * 40.0) + 0.03 * sin(a * 5.0 - vSeed * 23.0);
          float body = 1.0 - smoothstep(edge * 0.35, edge, length(p));
          float light = 0.86 - p.y * 0.35;
          vec3 c = mix(vec3(0.93, 0.92, 0.9) * light, uSkyColor * 1.6 + 0.03, uNight * 0.85);
          gl_FragColor = vec4(c, body * vFade * mix(0.5, 0.3, uNight));
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
    })
    this.points = new THREE.Points(this.geometry, this.material)
    this.points.name = 'TrainSmoke'
    this.points.frustumCulled = false
    this.points.renderOrder = 4
    this.points.onBeforeRender = (renderer) => {
      this.material.uniforms.uScreen.value = renderer.domElement.height / 2
    }
  }

  public update(dt: number, chimney: THREE.Vector3, speed: number): void {
    for (let i = 0; i < PUFFS; i++) {
      const age = this.state[i * 2]
      if (age >= 1) continue
      this.state[i * 2] = Math.min(1, age + dt / LIFE)
      this.place[i * 3] += dt * 0.25
      this.place[i * 3 + 1] += dt * (1.5 - age)
    }
    this.wait -= dt
    if (this.wait <= 0) {
      const busy = Math.min(1, speed / 4)
      this.wait = IDLE_GAP + (BUSY_GAP - IDLE_GAP) * busy
      const i = this.next
      this.next = (i + 1) % PUFFS
      this.place.set([chimney.x, chimney.y, chimney.z], i * 3)
      this.state[i * 2] = 0
      this.state[i * 2 + 1] = Math.random()
    }
    this.geometry.attributes.position.needsUpdate = true
    this.geometry.attributes.puff.needsUpdate = true
  }

  public dispose(): void {
    this.geometry.dispose()
    this.material.dispose()
  }
}
