import { GAME_CONFIG, TAU } from '@core/constants'
import { Kit, PAINT } from '@rendering/world/kit'
import type { LampSpot } from '@rendering/world/lamps'
import * as THREE from 'three'
import { GLOBE_SPOTS, type GlobeSpot } from './globe-places'
import { type HologramUniforms, hologramMaterials } from './hologram-material'
import { drawLabel } from './label'
import { buildPlanet, direction } from './planet'

const { RADIUS_M, CENTRE_Y_M, SPIN_RATE, LABEL_RANGE_M, LABEL_NEAR_M } = GAME_CONFIG.MAPS.GLOBE

/** The planet's axis leans this far, toward the foot of its arm. */
const LEAN = 0.36
const ARM = RADIUS_M * 1.14
/** Height the stem rises from on the plaza: the fountain's top bowl. */
const FOUNTAIN_BOWL_Y = 2.36
const MOTES = 90

/** Where a globe stands, and how big it is beside the plaza's (which is drawn full size). */
export interface GlobeSite {
  x: number
  y: number
  z: number
  scale: number
  /** On the plaza it stands on the fountain; elsewhere on a foot of its own. */
  onFountain: boolean
}

export type GlobeState = 'here' | 'open' | 'locked'

interface Pin {
  spot: GlobeSpot
  /** Unit direction on the planet. */
  at: THREE.Vector3
  state: GlobeState
  label: THREE.Sprite
}

const _eye = new THREE.Vector3()
const _at = new THREE.Vector3()
const _matrix = new THREE.Matrix4()
const _quat = new THREE.Quaternion()
const _scale = new THREE.Vector3()
const _color = new THREE.Color()
const UP = new THREE.Vector3(0, 1, 0)

/** Brass arm, stem and collar: a desk globe's stand, grown to the size of a house. */
function buildStand(stemFrom: number): Kit {
  const kit = new Kit()
  const arc: Array<[number, number, number]> = []
  for (let i = 0; i <= 14; i++) {
    // Pole to pole round the side the axis leans to, measured from straight down
    const a = -LEAN - 0.09 + ((Math.PI + 0.18) * i) / 14
    arc.push([Math.sin(a) * ARM, CENTRE_Y_M - Math.cos(a) * ARM, 0])
  }
  kit.bent(arc, 0.13, PAINT.brass, 'metal', 12)
  // Light runs along the inner edge of the arm
  const inner = arc.map(([x, y]): [number, number, number] => [
    x * 0.965,
    CENTRE_Y_M + (y - CENTRE_Y_M) * 0.965,
    0,
  ])
  kit.bent(inner, 0.035, PAINT.labLight, 'lamp', 6)
  for (const end of [arc[0], arc[arc.length - 1]]) {
    kit.shape(new THREE.SphereGeometry(0.26, 18, 14), { at: end }, PAINT.brass, 'metal')
  }
  const foot = CENTRE_Y_M - ARM
  if (stemFrom <= 0) {
    // With no fountain under it, the stem spreads into a broad foot
    kit.turned(
      [
        [2.9, -1],
        [2.8, 0.25],
        [1.3, 0.5],
        [0.6, 1.1],
        [0.3, 1.6],
      ],
      [0, 0, 0],
      PAINT.brass,
      'metal',
      32
    )
  }
  kit.turned(
    [
      [0.5, stemFrom - 0.04],
      [0.52, stemFrom + 0.1],
      [0.3, stemFrom + 0.2],
      [0.17, stemFrom + (foot - stemFrom) * 0.5],
      [0.24, foot - 0.12],
      [0.36, foot + 0.02],
      [0.2, foot + 0.14],
      [0, foot + 0.16],
    ],
    [0, 0, 0],
    PAINT.brass,
    'metal',
    24
  )
  kit.shape(
    new THREE.TorusGeometry(0.44, 0.035, 6, 32),
    { at: [0, stemFrom + 0.12, 0], turn: [Math.PI / 2, 0, 0] },
    PAINT.labLight,
    'lamp'
  )
  kit.light([0, CENTRE_Y_M - RADIUS_M * 0.4, 0], 26, PAINT.labLight, true, 26)
  return kit
}

/** Two hoops of fine marks that turn about the planet. */
function buildHoops(): THREE.LineSegments {
  const points: number[] = []
  const hoop = (r: number, marks: number, long: number, tilt: number) => {
    const c = Math.cos(tilt)
    const s = Math.sin(tilt)
    const put = (a: number, d: number) => {
      const x = Math.cos(a) * d
      const z = Math.sin(a) * d
      points.push(x * c, x * s, z)
    }
    for (let i = 0; i < marks; i++) {
      const a = (i / marks) * TAU
      put(a, r)
      put(a + TAU / marks, r)
      put(a, r)
      put(a, r + (i % 6 === 0 ? long * 2.2 : long))
    }
  }
  hoop(RADIUS_M * 1.27, 120, 0.1, 0)
  hoop(RADIUS_M * 1.36, 72, 0.06, 0.5)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  const lines = new THREE.LineSegments(
    geometry,
    new THREE.LineBasicMaterial({
      color: 0x7fe9ee,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    })
  )
  lines.name = 'GlobeHoops'
  return lines
}

/** Motes of light drifting up from the fountain into the planet. */
function buildMotes(time: THREE.IUniform): THREE.Points {
  const seeds = new Float32Array(MOTES * 3)
  for (let i = 0; i < seeds.length; i++) seeds[i] = (Math.sin(i * 91.7) * 43758.5) % 1
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(seeds, 3))
  const motes = new THREE.Points(
    geometry,
    new THREE.ShaderMaterial({
      uniforms: { uTime: time },
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying float vShow;
        void main() {
          float t = fract(position.x + uTime * (0.05 + 0.05 * abs(position.y)));
          float a = position.z * 6.283 + uTime * 0.2;
          float r = mix(2.9, ${(RADIUS_M * 1.1).toFixed(2)}, t) * (0.75 + 0.3 * abs(position.y));
          vec4 at = modelViewMatrix * vec4(cos(a) * r, mix(0.7, ${CENTRE_Y_M.toFixed(2)}, t), sin(a) * r, 1.0);
          vShow = sin(t * 3.14159);
          gl_Position = projectionMatrix * at;
          gl_PointSize = clamp(46.0 / -at.z, 1.5, 7.0);
        }`,
      fragmentShader: /* glsl */ `
        varying float vShow;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          gl_FragColor = vec4(vec3(0.45, 0.95, 1.0) * vShow * (1.0 - smoothstep(0.2, 1.0, d)), 0.0);
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    })
  )
  motes.name = 'GlobeMotes'
  motes.frustumCulled = false
  return motes
}

/**
 * The park's holographic globe: a planet of light held in a brass arm over the plaza fountain,
 * with a beacon for every world the park can send you to. It turns by itself; the world picker
 * takes hold of it to show a place, spin it by hand, or see which place was clicked.
 */
export class HoloGlobe {
  public readonly group = new THREE.Group()
  public readonly lamps: LampSpot[]
  /** Turns about the planet's own leaning axis. */
  private readonly planet = new THREE.Group()
  private readonly hoops = buildHoops()
  private readonly uniforms: HologramUniforms
  private readonly pins: Pin[]
  private readonly site: GlobeSite
  private readonly beacons: THREE.InstancedMesh
  private readonly front: THREE.ShaderMaterial
  /** Parts a slow machine does without. */
  private readonly extras: THREE.Object3D[]
  private chosen: Pin | null = null
  private held = false
  private turn = 0
  private last = 0

  constructor(time: THREE.IUniform, site: GlobeSite) {
    this.site = site
    this.group.name = 'HoloGlobe'
    this.group.position.set(site.x, site.y, site.z)
    this.group.scale.setScalar(site.scale)
    const stand = buildStand(site.onFountain ? FOUNTAIN_BOWL_Y : 0)
    this.lamps = stand.lamps.map((l) => ({
      ...l,
      x: l.x * site.scale + site.x,
      y: l.y * site.scale + site.y,
      z: l.z * site.scale + site.z,
      // A small globe lights a small ring of ground
      reach: l.reach * Math.sqrt(site.scale),
      strength: l.strength * site.scale,
    }))

    const { map, geometry } = buildPlanet(GLOBE_SPOTS)
    const { front, back, uniforms } = hologramMaterials(map)
    this.front = front
    this.uniforms = uniforms
    const far = new THREE.Mesh(geometry, back)
    const near = new THREE.Mesh(geometry, front)
    far.renderOrder = 3
    near.renderOrder = 4
    near.name = 'Hologram'
    far.scale.setScalar(RADIUS_M)
    near.scale.setScalar(RADIUS_M)
    this.planet.add(far, near)

    this.beacons = this.buildBeacons()
    this.pins = GLOBE_SPOTS.map((spot) => {
      const at = direction(spot.lat, spot.lon)
      const label = new THREE.Sprite(
        new THREE.SpriteMaterial({ transparent: true, depthWrite: false, fog: false })
      )
      label.position.copy(at).multiplyScalar(RADIUS_M * 1.2)
      // Above its beacon on the screen, whichever way the planet is turned
      label.center.set(0.5, -0.75)
      label.renderOrder = 7
      label.visible = false
      this.planet.add(label)
      return { spot, at, state: 'locked', label }
    })
    this.planet.add(this.beacons)

    const axis = new THREE.Group()
    axis.position.y = CENTRE_Y_M
    axis.rotation.z = -LEAN
    axis.add(this.planet)
    this.hoops.position.y = CENTRE_Y_M
    this.hoops.renderOrder = 5
    const motes = buildMotes(time)
    motes.renderOrder = 5
    motes.visible = site.onFountain
    this.extras = site.onFountain ? [far, this.hoops, motes] : [far, this.hoops]
    this.group.add(stand.build('GlobeStand'), axis, this.hoops, motes)
    this.setPlaces([])
  }

  /** One mast and jewel, drawn once for every place. */
  private buildBeacons(): THREE.InstancedMesh {
    const kit = new Kit()
    kit.post(0.028, RADIUS_M * 0.17, [0, 0, 0], 0xffffff, 'paint', 6)
    kit.shape(new THREE.OctahedronGeometry(0.17), { at: [0, RADIUS_M * 0.17, 0] }, 0xffffff)
    kit.shape(
      new THREE.TorusGeometry(0.24, 0.026, 6, 24),
      { at: [0, 0.03, 0], turn: [Math.PI / 2, 0, 0] },
      0xffffff
    )
    const beacons = new THREE.InstancedMesh(
      kit.geometry(),
      new THREE.MeshBasicMaterial({ fog: false }),
      GLOBE_SPOTS.length
    )
    beacons.name = 'GlobeBeacons'
    beacons.frustumCulled = false
    beacons.renderOrder = 6
    return beacons
  }

  /** Which places are open. Places left out are locked. */
  public setPlaces(states: ReadonlyArray<{ id: string; state: GlobeState }>): void {
    for (const pin of this.pins) {
      pin.state = states.find((s) => s.id === pin.spot.id)?.state ?? 'locked'
      drawLabel(pin.label, pin.spot, pin.state)
    }
    this.dressBeacons()
  }

  private dressBeacons(): void {
    this.pins.forEach((pin, i) => {
      const big = pin === this.chosen ? 1.2 : pin.state === 'locked' ? 0.75 : 1
      _quat.setFromUnitVectors(UP, pin.at)
      _at.copy(pin.at).multiplyScalar(RADIUS_M * 1.02)
      this.beacons.setMatrixAt(i, _matrix.compose(_at, _quat, _scale.setScalar(big)))
      _color.set(pin.spot.color)
      if (pin.state === 'locked' && pin !== this.chosen) _color.lerp(new THREE.Color(0x4d6a72), 0.6)
      this.beacons.setColorAt(i, _color)
    })
    this.beacons.instanceMatrix.needsUpdate = true
    if (this.beacons.instanceColor) this.beacons.instanceColor.needsUpdate = true
  }

  /** Pick a place out and turn it toward the viewer, or let go of it with null. */
  public choose(id: string | null): void {
    this.chosen = this.pins.find((p) => p.spot.id === id) ?? null
    this.held = false
    if (this.chosen) {
      this.uniforms.uChosen.value.copy(this.chosen.at)
      this.uniforms.uChosenColor.value.set(this.chosen.spot.color)
    }
    this.dressBeacons()
  }

  /** Turn the planet by hand, in radians. It stays where it is left until a place is chosen. */
  public spin(radians: number): void {
    this.held = true
    this.turn += radians
  }

  /** 0 to 1: the burst of light as a journey starts. */
  public setFlare(share: number): void {
    this.uniforms.uFlare.value = share
  }

  /** The middle of the planet and its radius, in the world. */
  public getBall(): { x: number; y: number; z: number; r: number } {
    const { x, y, z, scale } = this.site
    return { x, y: y + CENTRE_Y_M * scale, z, r: RADIUS_M * scale }
  }

  /** The place under a ray, if it hits a beacon on the near side. */
  public pick(ray: THREE.Ray): string | null {
    let best: string | null = null
    let bestMiss = RADIUS_M * 0.2 * this.site.scale
    for (const pin of this.pins) {
      this.planet.localToWorld(_at.copy(pin.at).multiplyScalar(RADIUS_M * 1.12))
      if (!this.facing(pin, ray.origin)) continue
      const miss = ray.distanceToPoint(_at)
      if (miss < bestMiss) {
        bestMiss = miss
        best = pin.spot.id
      }
    }
    return best
  }

  /** Whether a ray (the crosshair) meets the planet at all. */
  public isHit(ray: THREE.Ray): boolean {
    const ball = this.getBall()
    return ray.distanceToPoint(_at.set(ball.x, ball.y, ball.z)) < ball.r * 1.15
  }

  private facing(pin: Pin, eye: THREE.Vector3): boolean {
    this.planet.worldToLocal(_eye.copy(eye))
    return pin.at.dot(_eye) > RADIUS_M * 0.9
  }

  /** Flat drawing for slow machines. */
  public setPlain(plain: boolean): void {
    for (const part of this.extras) part.visible = !plain
    if (plain === 'PLAIN' in this.front.defines) return
    if (plain) this.front.defines.PLAIN = ''
    else delete this.front.defines.PLAIN
    this.front.needsUpdate = true
  }

  public update(time: number, eye: THREE.Vector3): void {
    const dt = Math.min(0.1, Math.max(0, time - this.last))
    this.last = time
    const chosen = this.uniforms.uChosenOn
    chosen.value += ((this.chosen ? 1 : 0) - chosen.value) * Math.min(1, dt * 5)
    if (this.chosen && !this.held) {
      // Bring the place round to face the viewer, the short way
      this.planet.parent?.worldToLocal(_eye.copy(eye))
      const goal = Math.atan2(_eye.x, _eye.z) - Math.atan2(this.chosen.at.x, this.chosen.at.z)
      const off = ((((goal - this.turn + Math.PI) % TAU) + TAU) % TAU) - Math.PI
      this.turn += off * Math.min(1, dt * 3.2)
    } else if (!this.held) this.turn += dt * SPIN_RATE
    this.planet.rotation.y = this.turn
    this.hoops.rotation.y = -time * 0.05
    this.planet.updateMatrixWorld()

    this.group.getWorldPosition(_at)
    const close = _at.distanceTo(eye) < LABEL_RANGE_M * Math.sqrt(this.site.scale)
    for (const pin of this.pins) {
      // A small globe has no room for every name, only for the way home
      const named = this.site.onFountain || pin.spot.id === 'hub' || this.chosen !== null
      pin.label.visible = close && named && this.facing(pin, eye)
      if (!pin.label.visible) continue
      // Names grow no bigger on the screen as the viewer comes closer than this
      const { width = 1, height = 1 } = pin.label.userData
      const near =
        Math.min(1, pin.label.getWorldPosition(_at).distanceTo(eye) / LABEL_NEAR_M) ** 0.75
      const size = near / this.site.scale ** (near < 1 ? 1 : 0)
      pin.label.scale.set(width * size, height * size, 1)
    }
  }

  public dispose(): void {
    this.uniforms.uFlare.value = 0
    for (const { label } of this.pins) label.material.map?.dispose()
  }
}
