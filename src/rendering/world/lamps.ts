import * as THREE from 'three'
import { worldUniforms } from './world-uniforms'

/** Real lights kept alive at once; the rest of the park's lamps glow and light the ground only. */
const REAL_LIGHTS = 4

export interface LampSpot {
  x: number
  y: number
  z: number
  color: number
  /** Metres the light carries. */
  reach: number
  /** Brightness by night. By day lamps are off, except where `always` is set (the lab). */
  strength: number
  always?: boolean
}

interface Lamp extends LampSpot {
  tint: THREE.Color
}

/**
 * Every lamp in the park. A handful of real lights move to whichever lamps are nearest, fading as
 * they hand over, so a park with dozens of lamps costs the same as one with four. All lamps have
 * a halo, and their pools of light on the ground are painted into the ground map.
 */
export class LampField {
  public readonly group = new THREE.Group()
  private readonly lamps: Lamp[] = []
  /** Lamps on something that travels, after the fixed ones: whoever carries them moves the spots. */
  private carried: readonly LampSpot[] = []
  private readonly lights: THREE.PointLight[]
  private halos: THREE.Points | null = null
  private readonly eye = new THREE.Vector3()

  constructor() {
    this.group.name = 'Lamps'
    this.lights = Array.from({ length: REAL_LIGHTS }, () => new THREE.PointLight(0xffffff, 0, 1))
    this.group.add(...this.lights)
  }

  public list(): readonly LampSpot[] {
    return this.lamps
  }

  public set(spots: readonly LampSpot[], carried: readonly LampSpot[] = []): void {
    this.lamps.length = 0
    this.carried = carried
    for (const spot of [...spots, ...carried])
      this.lamps.push({ ...spot, tint: new THREE.Color(spot.color) })
    this.buildHalos()
  }

  private buildHalos(): void {
    if (this.halos) {
      this.halos.removeFromParent()
      this.halos.geometry.dispose()
      ;(this.halos.material as THREE.Material).dispose()
      this.halos = null
    }
    if (this.lamps.length === 0) return
    const geometry = new THREE.BufferGeometry()
    const at = (pick: (l: Lamp) => number[], size: number) =>
      new THREE.Float32BufferAttribute(this.lamps.flatMap(pick), size)
    geometry.setAttribute(
      'position',
      at((l) => [l.x, l.y, l.z], 3)
    )
    geometry.setAttribute(
      'color',
      at((l) => [l.tint.r, l.tint.g, l.tint.b], 3)
    )
    geometry.setAttribute(
      'extra',
      at((l) => [l.always ? 1 : 0], 1)
    )
    const material = new THREE.ShaderMaterial({
      uniforms: { uNight: worldUniforms.uNight, uScale: { value: 500 } },
      vertexShader: /* glsl */ `
        attribute vec3 color;
        attribute float extra;
        uniform float uNight;
        uniform float uScale;
        varying vec3 vGlow;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float on = max(uNight, extra * 0.35);
          vGlow = color * on * (1.0 - smoothstep(60.0, 150.0, -mv.z) * 0.6);
          // Drawn a little nearer than the lamp, so its own glass doesn't cut the glow in half
          mv.z += 0.5;
          gl_Position = projectionMatrix * mv;
          gl_PointSize = on < 0.01 ? 0.0 : clamp(projectionMatrix[1][1] * uScale * 2.6 / -mv.z, 3.0, 420.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vGlow;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float glow = pow(max(0.0, 1.0 - d), 3.0) * 0.55 + smoothstep(0.16, 0.0, d) * 0.4;
          gl_FragColor = vec4(vGlow * glow, 1.0);
          #include <colorspace_fragment>
        }`,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      fog: false,
    })
    this.halos = new THREE.Points(geometry, material)
    this.halos.name = 'LampHalos'
    this.halos.frustumCulled = false
    this.halos.renderOrder = 5
    this.group.add(this.halos)
  }

  /** Bring the carried lamps to where their spots are now. Returns whether any had moved. */
  private carry(): boolean {
    const first = this.lamps.length - this.carried.length
    const at = this.halos?.geometry.attributes.position
    let moved = false
    this.carried.forEach(({ x, y, z }, i) => {
      const lamp = this.lamps[first + i]
      if (lamp.x === x && lamp.y === y && lamp.z === z) return
      moved = true
      Object.assign(lamp, { x, y, z })
      at?.setXYZ(first + i, x, y, z)
    })
    if (moved && at) at.needsUpdate = true
    return moved
  }

  /** Real lights, or only the glow and the painted pools (for slow machines). */
  public setReal(on: boolean): void {
    for (const light of this.lights) light.visible = on
  }

  /** Move the real lights to the lamps nearest the camera. */
  public follow(eye: THREE.Vector3, viewportHeight: number): void {
    const night = worldUniforms.uNight.value
    const moved = this.carry()
    if (this.halos) {
      ;(this.halos.material as THREE.ShaderMaterial).uniforms.uScale.value = viewportHeight / 2
    }
    if (
      (moved && night > 0) ||
      this.eye.distanceToSquared(eye) > 0.04 ||
      this.lights.some((l) => l.userData.night !== night)
    ) {
      this.eye.copy(eye)
      const near = this.lamps
        .filter((l) => l.always || night > 0)
        .map((lamp) => ({ lamp, d: Math.hypot(lamp.x - eye.x, lamp.y - eye.y, lamp.z - eye.z) }))
        .sort((a, b) => a.d - b.d)
        .slice(0, REAL_LIGHTS + 1)
      // Each light fades out as it nears the distance of the first lamp that has none
      const limit = near.length > REAL_LIGHTS ? near[REAL_LIGHTS].d : Number.POSITIVE_INFINITY
      this.lights.forEach((light, i) => {
        light.userData.night = night
        const found = near[i]
        if (!found || i >= REAL_LIGHTS) {
          light.intensity = 0
          return
        }
        const { lamp, d } = found
        light.position.set(lamp.x, lamp.y, lamp.z)
        light.color.copy(lamp.tint)
        light.distance = lamp.reach
        const share = Number.isFinite(limit) ? Math.min(1, (limit - d) / (limit * 0.2 + 0.01)) : 1
        light.intensity = lamp.strength * share * (lamp.always ? 0.5 + 0.5 * night : night)
      })
    }
  }

  public dispose(): void {
    this.set([])
  }
}
