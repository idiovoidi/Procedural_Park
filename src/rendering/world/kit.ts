import * as THREE from 'three'
import type { LampSpot } from './lamps'
import { MeshBuilder, Surface, type V3 } from './mesh-builder'
import { surfaceMaterial } from './surface-material'

export type SurfaceKind = keyof typeof Surface

/** Where a piece goes: position of its centre, then turns about X, Y and Z. */
export interface Place {
  at: V3
  turn?: V3
}

const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _p = new THREE.Vector3()
const _n = new THREE.Vector3()
const ONE = new THREE.Vector3(1, 1, 1)

/** The park's paint tins and timber yard: every structure picks from the same few colours. */
export const PAINT = {
  oak: 0x9a7450,
  darkOak: 0x5f452f,
  paleOak: 0xb8936a,
  stone: 0xa39c8d,
  darkStone: 0x77726a,
  slate: 0x5b6066,
  shingle: 0x7c5f49,
  redShingle: 0x91503c,
  plaster: 0xe2d3b0,
  cream: 0xeee3c8,
  green: 0x35573d,
  red: 0xa8483a,
  iron: 0x3a3d40,
  steel: 0xaab0b6,
  brass: 0xc79b4b,
  glass: 0x88a0aa,
  lamp: 0xffcf8a,
  labLight: 0x57e3e8,
} as const

const colors = new Map<number, THREE.Color>()
const paint = (hex: number): THREE.Color => {
  let color = colors.get(hex)
  if (!color) {
    color = new THREE.Color(hex)
    colors.set(hex, color)
  }
  return color
}

/**
 * A joinery kit. Structures are put together from boards, posts, walls and roofs, and come out as
 * one mesh: however much detail a building has, it is a single draw.
 */
export class Kit {
  private readonly mesh = new MeshBuilder()
  /** Lamps hung on the structure, in its own space. */
  public readonly lamps: LampSpot[] = []
  private readonly frames: THREE.Matrix4[] = [new THREE.Matrix4()]

  private get frame(): THREE.Matrix4 {
    return this.frames[this.frames.length - 1]
  }

  /** Build a part in its own space, set down at `place`. */
  public group(place: Place, build: () => void): this {
    this.frames.push(this.frame.clone().multiply(Kit.matrix(place)))
    build()
    this.frames.pop()
    return this
  }

  private static matrix({ at, turn }: Place): THREE.Matrix4 {
    _q.setFromEuler(_e.set(turn?.[0] ?? 0, turn?.[1] ?? 0, turn?.[2] ?? 0, 'YXZ'))
    return new THREE.Matrix4().compose(_p.set(...at), _q, ONE)
  }

  private put(m: THREE.Matrix4, p: V3, n: V3, uv: [number, number], c: THREE.Color, kind: number) {
    _p.set(...p).applyMatrix4(m)
    _n.set(...n).transformDirection(m)
    return this.mesh.corner([_p.x, _p.y, _p.z], [_n.x, _n.y, _n.z], uv, c, kind)
  }

  /**
   * A box with slightly eased edges, so corners catch the light. `grain` runs boards along the
   * box's own x, y or z; left out, they run along its longest side.
   */
  public box(
    size: V3,
    place: Place,
    hex: number,
    surface: SurfaceKind = 'paint',
    options: { grain?: 'x' | 'y' | 'z'; ease?: number } = {}
  ): this {
    const m = _m.copy(this.frame).multiply(Kit.matrix(place)).clone()
    const color = paint(hex)
    const kind = Surface[surface]
    const half = size.map((s) => s / 2) as V3
    const ease = Math.min(options.ease ?? 0.035, Math.min(...half) * 0.6)
    const long = options.grain ? 'xyz'.indexOf(options.grain) : size.indexOf(Math.max(...size))
    for (let axis = 0; axis < 3; axis++) {
      const [u, v] = [(axis + 1) % 3, (axis + 2) % 3]
      for (const side of [-1, 1]) {
        const n: V3 = [0, 0, 0]
        n[axis] = side
        // The flat face, then one sloping strip along two of its edges
        const corner = (su: number, sv: number, inset: number, normal: V3) => {
          const p: V3 = [0, 0, 0]
          p[axis] = side * (half[axis] - inset)
          p[u] = su * (half[u] - (inset ? 0 : ease))
          p[v] = sv * (half[v] - (inset ? 0 : ease))
          const along = long === axis ? (size[u] > size[v] ? u : v) : long
          const across = along === u ? v : u
          return this.put(
            m,
            p,
            normal,
            [p[along] + half[along], p[across] + half[across]],
            color,
            kind
          )
        }
        const q = [
          corner(-1, -1, 0, n),
          corner(1, -1, 0, n),
          corner(1, 1, 0, n),
          corner(-1, 1, 0, n),
        ]
        if (side > 0) {
          this.mesh.tri(q[0], q[1], q[2])
          this.mesh.tri(q[0], q[2], q[3])
        } else {
          this.mesh.tri(q[0], q[2], q[1])
          this.mesh.tri(q[0], q[3], q[2])
        }
      }
    }
    // Eased edges: twelve narrow strips joining neighbouring faces
    for (let axis = 0; axis < 3; axis++) {
      const [u, v] = [(axis + 1) % 3, (axis + 2) % 3]
      for (const su of [-1, 1]) {
        for (const sv of [-1, 1]) {
          const n: V3 = [0, 0, 0]
          n[u] = su * Math.SQRT1_2
          n[v] = sv * Math.SQRT1_2
          const corner = (end: number, onU: boolean) => {
            const p: V3 = [0, 0, 0]
            p[axis] = end * (half[axis] - ease)
            p[u] = su * (half[u] - (onU ? 0 : ease))
            p[v] = sv * (half[v] - (onU ? ease : 0))
            return this.put(m, p, n, [p[axis] + half[axis], onU ? 0.09 : 0.1], color, kind)
          }
          const a = corner(-1, true)
          const b = corner(1, true)
          const c = corner(1, false)
          const d = corner(-1, false)
          if (su * sv > 0) {
            this.mesh.tri(a, c, b)
            this.mesh.tri(a, d, c)
          } else {
            this.mesh.tri(a, b, c)
            this.mesh.tri(a, c, d)
          }
        }
      }
    }
    return this
  }

  /** Any ready-made Three.js shape. Its uvs are stretched to `metres` so textures keep their size. */
  public shape(
    geometry: THREE.BufferGeometry,
    place: Place,
    hex: number,
    surface: SurfaceKind = 'paint',
    metres: [number, number] = [1, 1]
  ): this {
    const uv = geometry.attributes.uv
    for (let i = 0; i < (uv?.count ?? 0); i++) {
      uv.setXY(i, uv.getX(i) * metres[0], uv.getY(i) * metres[1])
    }
    const m = this.frame.clone().multiply(Kit.matrix(place))
    this.mesh.add(geometry, () => paint(hex), Surface[surface], m)
    return this
  }

  /** A round post or drum standing on `at`. */
  public post(
    radius: number | [bottom: number, top: number],
    height: number,
    at: V3,
    hex: number,
    surface: SurfaceKind = 'planks',
    sides = 10
  ): this {
    const [bottom, top] = typeof radius === 'number' ? [radius, radius] : radius
    const geometry = new THREE.CylinderGeometry(top, bottom, height, sides)
    return this.shape(geometry, { at: [at[0], at[1] + height / 2, at[2]] }, hex, surface, [
      bottom * 6.28,
      height,
    ])
  }

  /** A lathe-turned shape from (radius, height) steps. */
  public turned(
    profile: ReadonlyArray<readonly [r: number, y: number]>,
    at: V3,
    hex: number,
    surface: SurfaceKind = 'masonry',
    sides = 28
  ): this {
    const widest = Math.max(...profile.map(([r]) => r))
    const tall = profile[profile.length - 1][1] - profile[0][1]
    return this.shape(
      new THREE.LatheGeometry(
        profile.map(([r, y]) => new THREE.Vector2(r, y)),
        sides
      ),
      { at },
      hex,
      surface,
      [widest * 6.28, Math.max(tall, 0.3)]
    )
  }

  /** A pipe or beam bent through points. */
  public bent(
    points: V3[],
    radius: number,
    hex: number,
    surface: SurfaceKind = 'metal',
    sides = 8
  ) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)))
    const segments = points.length * 5
    return this.shape(
      new THREE.TubeGeometry(curve, segments, radius, sides, false),
      { at: [0, 0, 0] },
      hex,
      surface,
      [curve.getLength(), radius * 6.28]
    )
  }

  /**
   * A pitched roof with its ridge along x, sitting on walls `width` by `depth` whose tops are at
   * `y`. The gable ends are filled with boards.
   */
  public gable(
    width: number,
    depth: number,
    y: number,
    rise: number,
    hex: number,
    options: { eaves?: number; verge?: number; ends?: number | null; at?: [number, number] } = {}
  ): this {
    const { eaves = 0.7, verge = 0.6, ends = PAINT.oak, at = [0, 0] } = options
    const pitch = Math.atan2(rise, depth / 2)
    const slope = Math.hypot(rise, depth / 2) + eaves
    const long = width + verge * 2
    this.group({ at: [at[0], y, at[1]] }, () => {
      for (const side of [-1, 1]) {
        // Each slope hangs from the ridge, shingle rows counted up from the eaves
        this.group({ at: [0, rise, 0], turn: [side * pitch, 0, 0] }, () => {
          const middle = (side * slope) / 2
          this.box([long, 0.14, slope], { at: [0, 0.05, middle] }, PAINT.darkOak, 'planks')
          const m = this.frame.clone()
          const color = paint(hex)
          const corner = (x: number, z: number) =>
            this.put(
              m,
              [x, 0.13, z * side],
              [0, 1, 0],
              [x + long / 2, slope - z],
              color,
              Surface.shingles
            )
          const a = corner(-long / 2, 0)
          const b = corner(long / 2, 0)
          const c = corner(long / 2, slope)
          const d = corner(-long / 2, slope)
          if (side > 0) {
            this.mesh.tri(a, c, b)
            this.mesh.tri(a, d, c)
          } else {
            this.mesh.tri(a, b, c)
            this.mesh.tri(a, c, d)
          }
          for (const end of [-1, 1]) {
            this.box(
              [0.1, 0.26, slope + 0.05],
              { at: [(end * long) / 2, 0.02, middle] },
              PAINT.paleOak,
              'planks'
            )
          }
        })
      }
      this.box([long + 0.1, 0.16, 0.34], { at: [0, rise + 0.15, 0] }, hex, 'planks')
      if (ends === null) return
      for (const end of [-1, 1]) {
        const x = (end * width) / 2
        const m = this.frame.clone()
        const color = paint(ends)
        const at = (z: number, h: number) =>
          this.put(m, [x, h, z], [end, 0, 0], [z + depth / 2, h], color, Surface.planks)
        const a = at(-depth / 2, 0)
        const b = at(depth / 2, 0)
        const c = at(0, rise)
        if (end > 0) this.mesh.tri(a, c, b)
        else this.mesh.tri(a, b, c)
      }
    })
    return this
  }

  /** A framed window with glazing bars and a sill, lit from inside at night. */
  public window(width: number, height: number, place: Place, frame: number = PAINT.cream): this {
    return this.group(place, () => {
      this.box([width, height, 0.06], { at: [0, 0, 0] }, PAINT.glass, 'window', { ease: 0.001 })
      const t = 0.12
      for (const side of [-1, 1]) {
        this.box([t, height + t, 0.16], { at: [(side * width) / 2, 0, 0.03] }, frame)
        this.box([width + t, t, 0.16], { at: [0, (side * height) / 2, 0.03] }, frame)
      }
      this.box([0.05, height, 0.1], { at: [0, 0, 0.03] }, frame)
      if (height > 0.8) this.box([width, 0.05, 0.1], { at: [0, height * 0.12, 0.03] }, frame)
      this.box([width + 0.36, 0.09, 0.3], { at: [0, -height / 2 - 0.09, 0.08] }, frame)
    })
  }

  public door(width: number, height: number, place: Place, hex: number): this {
    return this.group(place, () => {
      this.box([width, height, 0.12], { at: [0, height / 2, 0] }, hex, 'planks', { grain: 'y' })
      for (const y of [0.22, 0.8]) {
        this.box([width * 0.94, 0.14, 0.05], { at: [0, height * y, 0.08] }, hex, 'planks')
      }
      for (const side of [-1, 1]) {
        this.box(
          [0.16, height + 0.16, 0.22],
          { at: [(side * (width + 0.14)) / 2, height / 2, 0] },
          PAINT.cream
        )
      }
      this.box([width + 0.46, 0.18, 0.26], { at: [0, height + 0.09, 0] }, PAINT.cream)
      this.shape(
        new THREE.SphereGeometry(0.055, 10, 8),
        { at: [width * 0.38, height * 0.47, 0.11] },
        PAINT.brass,
        'metal'
      )
    })
  }

  /** A caged lantern hanging or standing at a point, with its light. */
  public lantern(at: V3, size = 1, reach = 12, hex: number = PAINT.lamp, always = false): this {
    this.group({ at }, () => {
      this.turned(
        [
          [0.02, 0.24 * size],
          [0.2 * size, 0.13 * size],
          [0.17 * size, 0.11 * size],
        ],
        [0, 0, 0],
        PAINT.iron,
        'metal',
        8
      )
      this.shape(
        new THREE.CylinderGeometry(0.12 * size, 0.09 * size, 0.24 * size, 8),
        { at: [0, 0, 0] },
        hex,
        'lamp'
      )
      this.turned(
        [
          [0.02, -0.19 * size],
          [0.11 * size, -0.15 * size],
          [0.1 * size, -0.11 * size],
        ],
        [0, 0, 0],
        PAINT.iron,
        'metal',
        8
      )
    })
    return this.light(at, reach, hex, always)
  }

  /** Light with no lantern of its own. */
  public light(
    at: V3,
    reach: number,
    hex: number = PAINT.lamp,
    always = false,
    strength = 9
  ): this {
    _p.set(...at).applyMatrix4(this.frame)
    this.lamps.push({ x: _p.x, y: _p.y, z: _p.z, color: hex, reach, strength, always })
    return this
  }

  public bench(place: Place, hex: number = PAINT.oak): this {
    return this.group(place, () => {
      for (const z of [-0.17, 0, 0.17]) {
        this.box([2, 0.06, 0.15], { at: [0, 0.47, z] }, hex, 'planks')
      }
      for (const y of [0.68, 0.87]) {
        this.box(
          [2, 0.14, 0.05],
          { at: [0, y, -0.31 - (y - 0.68) * 0.25], turn: [-0.2, 0, 0] },
          hex,
          'planks'
        )
      }
      for (const x of [-0.82, 0.82]) {
        this.box([0.07, 0.07, 0.62], { at: [x, 0.41, -0.02] }, PAINT.iron, 'metal')
        this.box([0.07, 0.44, 0.07], { at: [x, 0.21, 0.2] }, PAINT.iron, 'metal')
        this.box(
          [0.07, 0.98, 0.07],
          { at: [x, 0.48, -0.3], turn: [-0.12, 0, 0] },
          PAINT.iron,
          'metal'
        )
        this.box([0.07, 0.05, 0.5], { at: [x, 0.68, -0.04] }, hex, 'planks')
      }
    })
  }

  public barrel(at: V3, hex: number = PAINT.oak): this {
    this.turned(
      [
        [0.26, 0],
        [0.33, 0.25],
        [0.34, 0.45],
        [0.33, 0.62],
        [0.27, 0.88],
        [0.23, 0.88],
        [0.23, 0.82],
        [0, 0.82],
      ],
      at,
      hex,
      'planks',
      14
    )
    for (const y of [0.17, 0.7]) {
      this.shape(
        new THREE.TorusGeometry(0.317, 0.018, 5, 18),
        { at: [at[0], at[1] + y, at[2]], turn: [Math.PI / 2, 0, 0] },
        PAINT.iron,
        'metal'
      )
    }
    return this
  }

  /** An open slatted crate, heaped with round fruit if `fruit` colours are given. */
  public crate(place: Place, fruit: number[] = [], hex: number = PAINT.paleOak): this {
    return this.group(place, () => {
      for (const y of [0.09, 0.26, 0.43]) {
        for (const side of [-1, 1]) {
          this.box([0.86, 0.13, 0.035], { at: [0, y, side * 0.31] }, hex, 'planks')
          this.box([0.035, 0.13, 0.62], { at: [side * 0.42, y, 0] }, hex, 'planks')
        }
      }
      this.box([0.82, 0.05, 0.6], { at: [0, 0.32, 0] }, PAINT.darkOak, 'planks')
      fruit.forEach((color, i) => {
        const x = ((i % 4) - 1.5) * 0.18
        const z = (Math.floor(i / 4) - 1) * 0.17
        this.shape(
          new THREE.SphereGeometry(0.105, 9, 7),
          { at: [x, 0.44 + (i % 3) * 0.025, z] },
          color
        )
      })
    })
  }

  public get corners(): number {
    return this.mesh.corners
  }

  /** Where the next part starts in the finished mesh, for showing only the first so many. */
  public get drawn(): number {
    return this.mesh.drawn
  }

  public build(name: string): THREE.Mesh {
    const mesh = new THREE.Mesh(this.mesh.build(), surfaceMaterial())
    mesh.name = name
    mesh.castShadow = true
    mesh.receiveShadow = true
    return mesh
  }

  /** The finished shape alone, for things drawn many times over. */
  public geometry(): THREE.BufferGeometry {
    return this.mesh.build()
  }
}
