import * as THREE from 'three'

/** Most specks in the air at once; the oldest make room. */
const MAX = 260

const VERTEX = /* glsl */ `
attribute float size;
attribute vec4 tint;
varying vec4 vTint;
varying float vKind;
attribute float kind;
void main() {
  vTint = tint;
  vKind = kind;
  vec4 at = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * at;
  gl_PointSize = size * projectionMatrix[1][1] * 420.0 / -at.z;
}
`
const FRAGMENT = /* glsl */ `
varying vec4 vTint;
varying float vKind;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float a;
  if (vKind < 0.5) {
    // Dust: a soft, lumpy puff
    float r = length(p) + 0.12 * sin(p.x * 7.0) * cos(p.y * 6.0);
    a = smoothstep(1.0, 0.25, r) * 0.75;
  } else {
    // A four-pointed spark
    vec2 q = abs(p);
    a = smoothstep(0.32, 0.12, q.x * q.y * 6.0 + max(q.x, q.y) * 0.32);
  }
  if (a < 0.01) discard;
  gl_FragColor = vec4(vTint.rgb, vTint.a * a);
  #include <colorspace_fragment>
}
`

interface Speck {
  at: THREE.Vector3
  velocity: THREE.Vector3
  gravity: number
  drag: number
  life: number
  age: number
  size: number
  grow: number
  color: THREE.Color
  opacity: number
  kind: 0 | 1
}

const DUST = new THREE.Color(0xb9a27c)
const SPARK = new THREE.Color(0xf6c945)
const HIT = new THREE.Color(0xfff1c4)

/** Dust and sparks for throws, landings, hits and getaways. One draw however many there are. */
export class EncounterEffects {
  private readonly points: THREE.Points
  private readonly geometry = new THREE.BufferGeometry()
  private specks: Speck[] = []

  constructor(scene: THREE.Scene) {
    const attribute = (items: number) =>
      new THREE.BufferAttribute(new Float32Array(MAX * items), items).setUsage(
        THREE.DynamicDrawUsage
      )
    this.geometry.setAttribute('position', attribute(3))
    this.geometry.setAttribute('tint', attribute(4))
    this.geometry.setAttribute('size', attribute(1))
    this.geometry.setAttribute('kind', attribute(1))
    this.geometry.setDrawRange(0, 0)
    this.points = new THREE.Points(
      this.geometry,
      new THREE.ShaderMaterial({
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        transparent: true,
        depthWrite: false,
      })
    )
    this.points.name = 'EncounterEffects'
    this.points.frustumCulled = false
    this.points.visible = false
    scene.add(this.points)
  }

  /** Dust kicked up along the ground, in a ring `radius` wide. */
  public dust(at: THREE.Vector3, radius: number, count = 14): void {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.5
      const out = 0.6 + Math.random() * 1.4
      this.add({
        at: new THREE.Vector3(at.x + Math.sin(a) * radius, at.y + 0.1, at.z + Math.cos(a) * radius),
        velocity: new THREE.Vector3(Math.sin(a) * out, 0.4 + Math.random(), Math.cos(a) * out),
        gravity: 0.3,
        drag: 2.2,
        life: 0.7 + Math.random() * 0.7,
        size: 0.3 + Math.random() * 0.35,
        grow: 1.1,
        color: DUST,
        opacity: 0.5,
        kind: 0,
      })
    }
  }

  /** Bright sparks flying out from a point: a hit, or a latch dropping. */
  public sparks(at: THREE.Vector3, strength = 1, gold = false): void {
    const count = Math.round(8 + 14 * strength)
    for (let i = 0; i < count; i++) {
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.25, Math.random() - 0.5)
      this.add({
        at: at.clone(),
        velocity: v.normalize().multiplyScalar(2.5 + Math.random() * 3.5 * strength),
        gravity: 7,
        drag: 1.4,
        life: 0.35 + Math.random() * 0.45,
        size: 0.13 + Math.random() * 0.13,
        grow: -0.6,
        color: gold ? SPARK : HIT,
        opacity: 1,
        kind: 1,
      })
    }
  }

  /** A cloud thrown out along `way` (a unit vector): powder smoke, steam, motes of light. */
  public puff(
    at: THREE.Vector3,
    way: THREE.Vector3,
    look: { color: THREE.Color; count: number; speed: number; size: number; life: number } & {
      /** How far it scatters, how much it rises, and whether it shines like a spark. */
      scatter?: number
      rise?: number
      bright?: boolean
      opacity?: number
    }
  ): void {
    const { scatter = 0.4, rise = 0.4, bright = false } = look
    for (let i = 0; i < look.count; i++) {
      const off = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5)
      this.add({
        at: at.clone().addScaledVector(off, bright ? scatter : 0.05),
        velocity: way
          .clone()
          .multiplyScalar(look.speed * (0.25 + Math.random()))
          .addScaledVector(off, look.speed * scatter),
        gravity: -rise,
        drag: bright ? 0.8 : 3.2,
        life: look.life * (0.6 + Math.random() * 0.7),
        size: look.size * (0.6 + Math.random() * 0.8),
        grow: bright ? -0.5 : 2.2,
        color: look.color,
        opacity: look.opacity ?? (bright ? 1 : 0.55),
        kind: bright ? 1 : 0,
      })
    }
  }

  private add(speck: Omit<Speck, 'age'>): void {
    if (this.specks.length >= MAX) this.specks.shift()
    this.specks.push({ ...speck, age: 0 })
  }

  public update(dt: number): void {
    if (this.specks.length === 0) {
      this.points.visible = false
      return
    }
    this.specks = this.specks.filter((s) => {
      s.age += dt
      s.velocity.multiplyScalar(Math.max(0, 1 - s.drag * dt))
      s.velocity.y -= s.gravity * dt
      s.at.addScaledVector(s.velocity, dt)
      return s.age < s.life
    })
    const { position, tint, size, kind } = this.geometry.attributes
    this.specks.forEach((s, i) => {
      const t = s.age / s.life
      position.setXYZ(i, s.at.x, s.at.y, s.at.z)
      tint.setXYZW(i, s.color.r, s.color.g, s.color.b, s.opacity * (1 - t) * Math.min(1, t * 12))
      size.setX(i, s.size * Math.max(0.1, 1 + s.grow * t))
      kind.setX(i, s.kind)
    })
    for (const a of [position, tint, size, kind]) a.needsUpdate = true
    this.geometry.setDrawRange(0, this.specks.length)
    this.points.visible = true
  }

  public clear(): void {
    this.specks = []
    this.points.visible = false
  }
}
