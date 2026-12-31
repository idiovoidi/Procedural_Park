import { Kit, PAINT } from '@rendering/world/kit'
import { movingSurfaceMaterial } from '@rendering/world/surface-material'
import * as THREE from 'three'
import { glove } from './glove'

/**
 * The weapons, made of the park's own oak, brass, iron and lab glass. Everything points along -z
 * with its grip at the origin, in metres.
 */

const ALONG = Math.PI / 2
const CORD = 0xd9c8a0
const FLETCH = 0xe8693a

/** One mesh whose wear moves with it. */
function made(kit: Kit, name: string): THREE.Mesh {
  const mesh = new THREE.Mesh(kit.geometry(), movingSurfaceMaterial())
  mesh.name = name
  return mesh
}

/** Timber grain follows the first texture direction: turn it to run up a cylinder. */
function grainAlong(tube: THREE.BufferGeometry): void {
  const { uv } = tube.attributes
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i))
}

/** A round piece along z from `from` to `to`. */
function rod(
  kit: Kit,
  [r0, r1]: [number, number],
  [from, to]: [number, number],
  hex: number,
  surface: Parameters<Kit['shape']>[3] = 'paint',
  at: [number, number] = [0, 0],
  sides = 16
): void {
  const length = Math.abs(to - from)
  const tube = new THREE.CylinderGeometry(r1, r0, length, sides)
  const place = { at: [at[0], at[1], (from + to) / 2] as [number, number, number] }
  grainAlong(tube)
  kit.shape(tube, { ...place, turn: [-ALONG, 0, 0] }, hex, surface, [length, 0.19])
}

/** A lathe-turned piece along -z: (radius, distance forward) steps. */
function turned(
  kit: Kit,
  profile: ReadonlyArray<readonly [number, number]>,
  hex: number,
  surface: Parameters<Kit['shape']>[3] = 'metal',
  sides = 24
): void {
  const shape = new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(Math.max(r, 1e-4), y)),
    sides
  )
  kit.shape(shape, { at: [0, 0, 0], turn: [-ALONG, 0, 0] }, hex, surface)
}

/** One place along a stock: how far forward, and how low and how high it reaches there. */
type Station = readonly [forward: number, low: number, high: number]

/** A stock shaped from one piece of timber: flat sides, rounded over at the top and the bottom. */
function stock(kit: Kit, stations: readonly Station[], thick: number, hex: number): void {
  const [steps, sides] = [stations.length * 5, 20]
  const line = (pick: 1 | 2) =>
    new THREE.CatmullRomCurve3(stations.map((s) => new THREE.Vector3(s[0], s[pick], 0)))
  const [low, high] = [line(1), line(2)]
  const at: number[] = []
  const uv: number[] = []
  const index: number[] = []
  const row = (t: number, size: number) => {
    const [a, b] = [low.getPoint(t), high.getPoint(t)]
    const [middle, half] = [(a.y + b.y) / 2, ((b.y - a.y) / 2) * size]
    for (let k = 0; k <= sides; k++) {
      const turn = (k / sides) * Math.PI * 2
      const [c, d] = [Math.cos(turn), Math.sin(turn)]
      const x = Math.sign(c) * Math.abs(c) ** 0.55 * (thick / 2) * size
      at.push(x, middle + Math.sign(d) * Math.abs(d) ** 0.8 * half, -a.x)
      uv.push(a.x, middle + d * half + x * 0.4)
    }
  }
  // Closed at both ends
  row(0, 0.001)
  for (let i = 0; i <= steps; i++) row(i / steps, 1)
  row(1, 0.001)
  for (let i = 0; i < steps + 2; i++)
    for (let k = 0; k < sides; k++) {
      const n = i * (sides + 1) + k
      index.push(n, n + 1, n + sides + 1, n + 1, n + sides + 2, n + sides + 1)
    }
  const solid = new THREE.BufferGeometry()
  solid.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  solid.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  solid.setIndex(index)
  solid.computeVertexNormals()
  kit.shape(solid, { at: [0, 0, 0] }, hex, 'planks')
}

function wrapping(kit: Kit, r: number, from: number, to: number, hex: number = CORD): void {
  const turns = Math.round(Math.abs(to - from) / 0.0115)
  for (let i = 0; i < turns; i++) {
    const z = from + ((i + 0.5) / turns) * (to - from)
    kit.shape(new THREE.TorusGeometry(r, 0.0062, 6, 16), { at: [0, 0, z] }, hex)
  }
}

// ---- The spear --------------------------------------------------------------------------------

/** The spear alone, as it flies and stands in the ground. Its point is at z = -1.62. */
function spearInto(kit: Kit): void {
  rod(kit, [0.017, 0.0185], [0.72, -1.2], PAINT.oak, 'planks')
  rod(kit, [0.012, 0.02], [0.8, 0.7], PAINT.brass, 'metal')
  wrapping(kit, 0.0195, 0.13, -0.13, PAINT.green)
  wrapping(kit, 0.0205, -1.06, -1.17)
  // Two feathers tied on below the head
  for (const side of [-1, 1]) {
    const feather = new THREE.SphereGeometry(1, 10, 8).scale(0.004, 0.016, 0.075)
    const place = [side * 0.026, -0.052, -1.015] as [number, number, number]
    kit.shape(feather, { at: place, turn: [-0.62, side * 0.22, 0] }, FLETCH)
  }
  turned(
    kit,
    [
      [0.0195, 1.16],
      [0.026, 1.18],
      [0.026, 1.2],
      [0.02, 1.22],
      [0.014, 1.28],
    ],
    PAINT.brass
  )
  // A leaf-shaped head with a ridge down the middle
  const leaf = new THREE.LatheGeometry(
    [
      [0.014, 0],
      [0.042, 0.05],
      [0.064, 0.12],
      [0.058, 0.21],
      [0.032, 0.33],
      [0.0001, 0.43],
    ].map(([r, y]) => new THREE.Vector2(r, y)),
    4
  )
  const flat = leaf.scale(1, 1, 0.24).toNonIndexed()
  flat.computeVertexNormals()
  kit.shape(flat, { at: [0, 0, -1.26], turn: [-ALONG, 0, 0] }, 0xd3dade, 'metal')
}

export function buildSpear(): THREE.Object3D {
  const kit = new Kit()
  spearInto(kit)
  return made(kit, 'Spear')
}

export function buildSpearInHand(): { group: THREE.Group; spear: THREE.Object3D } {
  const group = new THREE.Group()
  const spear = buildSpear()
  const hands = new Kit()
  glove(hands, [0, 0, 0.03], { side: 1, thick: 0.024, under: 0.35, arm: [0.24, -0.34, 0.5] })
  glove(hands, [0, 0, -0.3], { side: -1, thick: 0.0185, under: 1.1, arm: [-0.12, -0.5, 0.12] })
  group.add(spear, made(hands, 'Hands'))
  return { group, spear }
}

// ---- The bow ----------------------------------------------------------------------------------

/** An arrow with its point at z = 0 and its nock at z = 0.72. */
export function buildArrow(): THREE.Mesh {
  const kit = new Kit()
  rod(kit, [0.0052, 0.0052], [0.72, 0.05], PAINT.paleOak, 'planks', [0, 0], 8)
  const point = new THREE.ConeGeometry(0.011, 0.07, 4)
  kit.shape(point, { at: [0, 0, 0.035], turn: [-ALONG, 0, 0] }, PAINT.steel, 'metal')
  for (let i = 0; i < 3; i++) {
    const turn = (i / 3) * Math.PI * 2 + Math.PI / 2
    const vane = new THREE.BoxGeometry(0.03, 0.0022, 0.12)
    const at = [Math.cos(turn) * 0.018, Math.sin(turn) * 0.018, 0.62] as [number, number, number]
    kit.shape(vane, { at, turn: [0, 0, turn] }, i === 0 ? PAINT.cream : FLETCH)
  }
  return made(kit, 'Arrow')
}

const LIMB_PARTS = 7
const LIMB_PART_M = 0.093
/** How far each part leans to the archer at rest and on top of that at full draw, root to tip. */
const LIMB_REST = [0.16, 0.13, 0.1, 0.06, -0.1, -0.24, -0.26]
const LIMB_BEND = [0.05, 0.09, 0.12, 0.13, 0.12, 0.07, 0.03]
/** The string hand moves back this far. */
export const DRAW_M = 0.4

/** A recurve bow, upright, its grip at the origin; it bends as it is drawn. */
export class BowModel {
  public readonly group = new THREE.Group()
  private readonly limbs: THREE.Object3D[][] = []
  private readonly tips: THREE.Object3D[] = []
  private readonly strings: THREE.Mesh[] = []
  private readonly arrow = buildArrow()
  private readonly pull: THREE.Object3D
  private readonly nock = new THREE.Vector3()

  constructor() {
    const riser = new Kit()
    // Grip and sight window
    riser.bent(
      [
        [0, -0.17, 0.0],
        [0, -0.07, -0.012],
        [0, 0.0, 0.004],
        [0, 0.09, -0.014],
        [0, 0.17, 0.0],
      ],
      0.0185,
      PAINT.darkOak,
      'planks',
      12
    )
    for (const y of [-0.16, 0.16])
      riser.shape(
        new THREE.TorusGeometry(0.0195, 0.006, 8, 18),
        { at: [0, y, -0.002], turn: [ALONG, 0, 0] },
        PAINT.brass,
        'metal'
      )
    for (let i = 0; i < 9; i++)
      riser.shape(
        new THREE.TorusGeometry(0.0205, 0.0058, 6, 16),
        { at: [0, -0.052 + i * 0.0115, -0.001], turn: [ALONG, 0, 0] },
        PAINT.green
      )
    const hand = new Kit()
    hand.group({ at: [0, 0, 0], turn: [ALONG, 0, 0] }, () =>
      glove(hand, [0, 0, 0.0], { side: -1, thick: 0.0265, under: 0.5, arm: [-0.16, 0.5, 0.24] })
    )
    this.group.add(made(riser, 'Riser'), made(hand, 'BowHand'))

    for (const side of [1, -1]) {
      let on: THREE.Object3D = new THREE.Object3D()
      on.position.set(0, side * 0.165, 0)
      if (side < 0) on.rotation.z = Math.PI
      this.group.add(on)
      const parts: THREE.Object3D[] = []
      for (let i = 0; i < LIMB_PARTS; i++) {
        const kit = new Kit()
        const [w0, w1] = [i, i + 1].map((k) => 0.021 - 0.0105 * (k / LIMB_PARTS))
        const [t0, t1] = [i, i + 1].map((k) => 0.0105 - 0.0045 * (k / LIMB_PARTS))
        const piece = new THREE.CylinderGeometry(1, 1, LIMB_PART_M * 1.06, 14)
        const { position } = piece.attributes
        for (let v = 0; v < position.count; v++) {
          const up = position.getY(v) > 0
          position.setX(v, position.getX(v) * (up ? w1 : w0))
          position.setZ(v, position.getZ(v) * (up ? t1 : t0))
        }
        piece.computeVertexNormals()
        grainAlong(piece)
        const horn = i >= LIMB_PARTS - 1
        const at = { at: [0, LIMB_PART_M / 2, 0] as [number, number, number] }
        kit.shape(piece, at, horn ? PAINT.cream : PAINT.oak, horn ? 'paint' : 'planks', [0.09, 0.1])
        if (i === 1 || i === 4) {
          const band = new THREE.TorusGeometry(1, 0.22, 6, 18)
            .rotateX(ALONG)
            .scale(w0 * 1.02, 0.02, t0 * 1.12)
          kit.shape(band, { at: [0, 0.01, 0] }, CORD)
        }
        const part = made(kit, 'Limb')
        part.position.y = i === 0 ? 0 : LIMB_PART_M
        on.add(part)
        parts.push(part)
        on = part
      }
      const tip = new THREE.Object3D()
      tip.position.set(0, LIMB_PART_M * 0.72, 0.004)
      on.add(tip)
      this.tips.push(tip)
      this.limbs.push(parts)
      const kit = new Kit()
      kit.shape(new THREE.CylinderGeometry(0.0026, 0.0026, 1, 6), { at: [0, 0.5, 0] }, PAINT.cream)
      const string = made(kit, 'String')
      this.strings.push(string)
      this.group.add(string)
    }
    // The other hand, on the string
    const pull = new Kit()
    glove(pull, [0.004, 0, 0.012], { side: 1, thick: 0.009, under: 0.1, arm: [0.2, -0.16, 0.5] })
    this.pull = made(pull, 'StringHand')
    this.group.add(this.arrow, this.pull)
    this.pose(0, true)
  }

  /** `draw` 0..1; `nocked` shows the arrow and the hand on the string. */
  public pose(draw: number, nocked: boolean): void {
    for (const parts of this.limbs)
      parts.forEach((part, i) => {
        part.rotation.x = LIMB_REST[i] + LIMB_BEND[i] * draw
      })
    this.group.updateWorldMatrix(true, true)
    const inverse = this.group.matrixWorld.clone().invert()
    const [a, b] = this.tips.map((tip) =>
      new THREE.Vector3().setFromMatrixPosition(tip.matrixWorld).applyMatrix4(inverse)
    )
    this.nock.set(0, 0.035, (a.z + b.z) / 2 + 0.006 + draw * DRAW_M)
    for (const [i, tip] of [a, b].entries()) {
      const way = tip.clone().sub(this.nock)
      const string = this.strings[i]
      string.position.copy(this.nock)
      string.scale.set(1, way.length(), 1)
      string.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize())
    }
    this.arrow.visible = nocked
    this.arrow.position.set(0.012, this.nock.y, this.nock.z - 0.715)
    this.pull.visible = nocked
    this.pull.position.copy(this.nock)
  }
}

// ---- The thumper ------------------------------------------------------------------------------

/** A brass-mouthed blunderbuss that fires a handful of hardwood shot. The muzzle is at z = -0.72. */
export function buildThumper(): THREE.Group {
  const kit = new Kit()
  kit.group({ at: [0, 0.045, 0] }, () => {
    turned(
      kit,
      [
        [0.0001, 0.03],
        [0.03, 0.03],
        [0.034, 0.05],
        [0.034, 0.1],
        [0.03, 0.12],
        [0.027, 0.3],
        [0.026, 0.42],
      ],
      PAINT.iron
    )
    // The bell
    turned(
      kit,
      [
        [0.03, 0.4],
        [0.033, 0.415],
        [0.03, 0.43],
        [0.031, 0.5],
        [0.036, 0.57],
        [0.048, 0.65],
        [0.066, 0.71],
        [0.071, 0.72],
        [0.0705, 0.728],
        [0.064, 0.724],
        [0.046, 0.66],
        [0.03, 0.58],
        [0.022, 0.46],
        [0.0001, 0.45],
      ],
      PAINT.brass,
      'metal',
      32
    )
    for (const z of [0.17, 0.33]) {
      const band = new THREE.TorusGeometry(0.0305, 0.006, 8, 24)
      kit.shape(band, { at: [0, 0, -z] }, PAINT.brass, 'metal')
    }
    // Bead to aim by
    kit.shape(
      new THREE.SphereGeometry(0.006, 10, 8),
      { at: [0, 0.052, -0.64] },
      PAINT.brass,
      'metal'
    )
  })
  // Butt, wrist and the fore-end under the barrel, all from one plank
  stock(
    kit,
    [
      [-0.4, -0.132, 0.002],
      [-0.3, -0.108, 0.008],
      [-0.2, -0.062, 0.01],
      [-0.12, -0.036, 0.012],
      [-0.05, -0.022, 0.034],
      [0.04, -0.008, 0.05],
      [0.2, 0.004, 0.048],
      [0.36, 0.013, 0.044],
      [0.42, 0.022, 0.04],
    ],
    0.05,
    PAINT.darkOak
  )
  kit.box(
    [0.046, 0.128, 0.012],
    { at: [0, -0.066, 0.41], turn: [-0.05, 0, 0] },
    PAINT.brass,
    'metal'
  )
  // Lock plate, hammer and pan on the right, trigger and guard below
  kit.box([0.008, 0.034, 0.12], { at: [0.027, 0.026, -0.03] }, PAINT.brass, 'metal', {
    ease: 0.004,
  })
  kit.bent(
    [
      [0.035, 0.03, 0.006],
      [0.035, 0.05, 0.014],
      [0.034, 0.066, 0.002],
      [0.031, 0.066, -0.018],
    ],
    0.0048,
    PAINT.iron
  )
  kit.box([0.02, 0.012, 0.024], { at: [0.033, 0.056, -0.052] }, PAINT.iron, 'metal', {
    ease: 0.003,
  })
  const guard = new THREE.TorusGeometry(0.03, 0.0042, 8, 20, Math.PI)
  kit.shape(guard, { at: [0, -0.016, -0.01], turn: [0, ALONG, Math.PI] }, PAINT.brass, 'metal')
  kit.bent(
    [
      [0, -0.012, -0.012],
      [0, -0.026, -0.008],
      [0, -0.036, -0.016],
    ],
    0.0032,
    PAINT.iron
  )
  glove(kit, [0, -0.028, 0.115], { side: 1, thick: 0.028, under: 0.3, arm: [0.2, -0.32, 0.52] })
  glove(kit, [0, 0.018, -0.3], { side: -1, thick: 0.034, under: 0.85, arm: [-0.34, -0.36, 0.2] })
  const group = new THREE.Group()
  group.add(made(kit, 'Thumper'))
  return group
}

// ---- The spark rifle --------------------------------------------------------------------------

const COILS = [0.2, 0.285, 0.37]

/** The lab's idea of a rifle: glass coils round a steel barrel. The muzzle is at z = -0.98. */
export class RifleModel {
  public readonly group = new THREE.Group()
  private readonly glow = new THREE.MeshStandardMaterial({
    color: 0x10484c,
    emissive: 0x57e3e8,
    roughness: 0.15,
  })
  private readonly cold = new THREE.Color(0x57e3e8)
  private readonly hot = new THREE.Color(0xff7a2e)

  constructor() {
    const kit = new Kit()
    kit.group({ at: [0, 0.052, 0] }, () => {
      turned(
        kit,
        [
          [0.0001, -0.06],
          [0.022, -0.06],
          [0.025, -0.045],
          [0.025, 0.12],
          [0.02, 0.135],
          [0.0125, 0.16],
          [0.0115, 0.9],
          [0.018, 0.905],
          [0.021, 0.93],
          [0.021, 0.965],
          [0.016, 0.98],
          [0.008, 0.978],
          [0.0001, 0.94],
        ],
        PAINT.steel
      )
      for (const z of [0.157, 0.243, 0.328, 0.413, 0.62]) {
        const cap = new THREE.CylinderGeometry(0.025, 0.025, 0.012, 24)
        kit.shape(cap, { at: [0, 0, -z], turn: [ALONG, 0, 0] }, PAINT.brass, 'metal')
      }
      // Peep sight and post
      kit.shape(
        new THREE.TorusGeometry(0.0125, 0.0028, 8, 20),
        { at: [0, 0.05, 0.03] },
        PAINT.iron,
        'metal'
      )
      kit.box([0.004, 0.026, 0.006], { at: [0, 0.03, 0.03] }, PAINT.iron, 'metal', { ease: 0.001 })
      kit.box([0.0035, 0.032, 0.006], { at: [0, 0.034, -0.93] }, PAINT.brass, 'metal', {
        ease: 0.001,
      })
      // Copper pipe from the flask to the coils
      kit.bent(
        [
          [0.02, 0.0, 0.03],
          [0.036, 0.004, -0.02],
          [0.036, 0.004, -0.3],
          [0.026, 0.004, -0.41],
        ],
        0.0038,
        0xb8703f
      )
      const flask = new THREE.CylinderGeometry(0.011, 0.011, 0.012, 14)
      kit.shape(flask, { at: [0, 0.031, -0.02], turn: [ALONG, 0, 0] }, PAINT.brass, 'metal')
      kit.shape(
        flask.clone(),
        { at: [0, 0.031, -0.105], turn: [ALONG, 0, 0] },
        PAINT.brass,
        'metal'
      )
    })
    stock(
      kit,
      [
        [-0.36, -0.114, 0.022],
        [-0.28, -0.094, 0.026],
        [-0.18, -0.05, 0.028],
        [-0.1, -0.024, 0.03],
        [-0.02, -0.01, 0.048],
        [0.12, 0.0, 0.048],
        [0.34, 0.012, 0.045],
        [0.52, 0.024, 0.044],
        [0.58, 0.032, 0.042],
      ],
      0.043,
      PAINT.oak
    )
    // A grip of its own under the lock
    kit.bent(
      [
        [0, -0.004, 0.055],
        [0, -0.05, 0.082],
        [0, -0.1, 0.1],
      ],
      0.018,
      PAINT.oak,
      'planks',
      12
    )
    kit.box([0.04, 0.13, 0.012], { at: [0, -0.047, 0.372] }, PAINT.iron, 'metal')
    const guard = new THREE.TorusGeometry(0.026, 0.0038, 8, 20, Math.PI)
    kit.shape(guard, { at: [0, -0.01, -0.0], turn: [0, ALONG, Math.PI] }, PAINT.brass, 'metal')
    glove(kit, [0, -0.046, 0.085], { side: 1, thick: 0.026, under: 0.2, arm: [0.2, -0.32, 0.5] })
    glove(kit, [0, 0.02, -0.46], { side: -1, thick: 0.029, under: 0.85, arm: [-0.36, -0.36, 0.1] })
    this.group.add(made(kit, 'SparkRifle'))

    const glass: THREE.BufferGeometry[] = COILS.flatMap((z) =>
      [0, 1, 2].map((i) =>
        new THREE.TorusGeometry(0.0185, 0.0062, 10, 24).translate(0, 0.052, -z + (i - 1) * 0.021)
      )
    )
    glass.push(
      new THREE.CylinderGeometry(0.0085, 0.0085, 0.074, 14)
        .rotateX(ALONG)
        .translate(0, 0.083, -0.062)
    )
    for (const shape of glass) this.group.add(new THREE.Mesh(shape, this.glow))
  }

  /** `heat` 0 cold .. 1 glowing; `charge` brightens it for a shot. */
  public pose(heat: number, charge: number): void {
    this.glow.emissive.lerpColors(this.cold, this.hot, heat ** 1.5)
    this.glow.emissiveIntensity = 0.75 + heat * 1.4 + charge * 3
  }
}
