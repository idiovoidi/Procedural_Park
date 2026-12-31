import { TAU } from '@core/constants'
import { createSeededRandom, hashSeed } from '@systems/creatures/genome/random'
import type { RegionId } from '@systems/evolution/layout'
import type { CraftId, Style } from '@systems/nests'
import { noise2D } from '@systems/terrain/noise-utils'
import * as THREE from 'three'
import type { Kit, SurfaceKind } from '../kit'
import type { V3 } from '../mesh-builder'

/** One thing somebody made: what it is, where it stands and whose colours it wears. */
export interface NestLook {
  craft: CraftId
  style: Style
  region: RegionId
  /** The builders' own colour, sRGB. */
  color: number
  seed: number
  /** Hung in a living tree: how high the branch is above the ground there. */
  branch?: number
}

export type Rand = () => number

/**
 * A stick, a stone, a course of mud: one thing a builder brings and puts in place. A structure is
 * a list of them in the order they are added, so growing is drawing more of the list and
 * wearing out is losing some of it.
 */
export interface Piece {
  /** `far` asks for the same with fewer corners, if it has any to spare. */
  draw: (kit: Kit, rand: Rand, far?: boolean) => void
  /** Where it goes, so a builder knows where to stand. */
  at: V3
  /** 0 hardly ever falls, 1 goes first. */
  loose: number
  /** Rests on the one before it, so it can't outlast it: these come down strictly from the top. */
  stacked?: boolean
  /** Hidden for good once the home is finished. */
  under?: boolean
  /** Too small to miss from far off. */
  fine?: boolean
  /** What is left of it on the ground once it has come down. */
  rubble?: (kit: Kit, rand: Rand) => void
}

/** A finished design. `home` makes it a home; `more` is what is added while they do well. */
export interface Design {
  home: Piece[]
  more: Piece[]
  /** Stands in for the `fine` pieces from far off. */
  far?: Piece[]
  /** Everything within this far of the middle is solid. */
  radius: number
  height: number
}

export const pieceRand = (seed: number, index: number, salt = 0) =>
  createSeededRandom(hashSeed(seed, index, salt))

/** Choices a whole family makes alike: how many sides, which kind of roof. */
export const clanRand = (look: NestLook) =>
  pieceRand(Math.floor(look.style.clan * 0xffffffff), 0, 0x636c)

/** Room for the builder: about in step with its size, and more for giants. */
export const roomFor = ({ scale }: Style) => scale + Math.max(0, scale - 0.5) * 2

const _color = new THREE.Color()

/** A slightly lighter or darker make of a colour. A few steps only, so tins of paint are shared. */
export function tone(hex: number, rand: Rand, spread = 0.16): number {
  const step = Math.floor(rand() * 5) - 2
  return shade(hex, 1 + (step / 2) * spread)
}

export function shade(hex: number, by: number): number {
  _color.setHex(hex, THREE.LinearSRGBColorSpace).multiplyScalar(by)
  return _color
    .setRGB(Math.min(1, _color.r), Math.min(1, _color.g), Math.min(1, _color.b))
    .getHex(THREE.LinearSRGBColorSpace)
}

const UP = new THREE.Vector3(0, 1, 0)
const _a = new THREE.Vector3()
const _b = new THREE.Vector3()
const _c = new THREE.Vector3()
const _q = new THREE.Quaternion()

/** A straight stick from one point to another, cut pale at its far end. */
export function stick(
  kit: Kit,
  from: V3,
  to: V3,
  radius: number,
  hex: number,
  options: { surface?: SurfaceKind; sides?: number; thin?: number; cut?: number } = {}
): void {
  const { surface = 'bark', sides = 5, thin = 0.7, cut } = options
  _a.set(...from)
  _b.set(...to).sub(_a)
  const long = _b.length()
  _q.setFromUnitVectors(UP, _b.normalize())
  const place = (geometry: THREE.BufferGeometry, along: number) => {
    geometry.translate(0, along, 0)
    geometry.applyQuaternion(_q)
    geometry.translate(...from)
    return geometry
  }
  const wood = new THREE.CylinderGeometry(radius * thin, radius, long, sides, 1, true)
  kit.shape(place(wood, long / 2), { at: [0, 0, 0] }, hex, surface, [radius * 6.28, long])
  if (cut === undefined) return
  for (const end of [0, 1]) {
    const r = radius * (end ? thin : 1)
    const face = new THREE.CircleGeometry(r, sides)
    face.rotateX(end ? -Math.PI / 2 : Math.PI / 2)
    face.rotateY(Math.PI / 2 + Math.PI / sides)
    kit.shape(place(face, end * long), { at: [0, 0, 0] }, cut, 'paint')
  }
}

/** A limp strand laid through points: grass, reed or a thin twig. */
export function strand(
  kit: Kit,
  points: V3[],
  radius: number,
  hex: number,
  surface: SurfaceKind = 'bark',
  steps = points.length * 2
): void {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)))
  kit.shape(
    new THREE.TubeGeometry(curve, steps, radius, 3, false),
    { at: [0, 0, 0] },
    hex,
    surface,
    [curve.getLength(), radius * 6.28]
  )
}

/** A ball of 42 corners, shared between its faces, that every stone starts from. */
const PEBBLE = (() => {
  const ball = new THREE.IcosahedronGeometry(0.5, 1).attributes.position
  const corners: V3[] = []
  const faces: number[] = []
  for (let i = 0; i < ball.count; i++) {
    const at: V3 = [ball.getX(i), ball.getY(i), ball.getZ(i)]
    let k = corners.findIndex((c) => Math.hypot(c[0] - at[0], c[1] - at[1], c[2] - at[2]) < 1e-4)
    if (k < 0) k = corners.push(at) - 1
    faces.push(k)
  }
  return { corners, faces }
})()

/** A rough stone. */
export function stone(
  kit: Kit,
  size: V3,
  at: V3,
  turn: V3,
  hex: number,
  rand: Rand,
  options: {
    surface?: SurfaceKind /** Its back is against the wall behind: leave it off. */
    backed?: boolean
  } = {}
): void {
  const { surface = 'rock', backed = false } = options
  const { corners, faces } = PEBBLE
  const [px, py] = [rand() * 50, rand() * 50]
  const spots = new Float32Array(corners.length * 3)
  corners.forEach(([x, y, z], i) => {
    // Toward a box, so stones sit on one another, with a dent here and there
    const box = 0.5 / Math.max(Math.abs(x), Math.abs(y), Math.abs(z))
    const push = 1 + (box - 1) * 0.55 + noise2D(x * 3 + px, z * 3 + y * 2 + py) * 0.16
    spots.set([x * push * size[0], y * push * size[1], z * push * size[2]], i * 3)
  })
  const index: number[] = []
  for (let i = 0; i < faces.length; i += 3) {
    const [a, b, c] = [faces[i], faces[i + 1], faces[i + 2]]
    if (backed && corners[a][2] + corners[b][2] + corners[c][2] < -0.35) continue
    index.push(a, b, c)
  }
  const lump = new THREE.BufferGeometry()
  lump.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3))
  lump.setIndex(index)
  lump.computeVertexNormals()
  kit.shape(lump, { at, turn }, hex, surface)
}

export type Shape = (u: number, a: number) => V3

/**
 * A skin over a round body: `shape(u, a)` is the point a share `u` up it at angle `a` (0 toward
 * +z). `cut` leaves a way in open at the front.
 */
export function skin(
  kit: Kit,
  shape: Shape,
  options: {
    from?: number
    to?: number
    rows: number
    sides: number
    hex: number
    surface: SurfaceKind
    /** Seen from within. */
    inside?: boolean
    metres?: [number, number]
    /** Grain running round it instead of up it. */
    wound?: boolean
    cut?: Cut | null
  }
): void {
  const { from = 0, to = 1, rows, sides, hex, surface, inside = false } = options
  const { metres = [6, 1], wound = false, cut } = options
  const steps = Array.from({ length: rows + 1 }, (_, r) => from + ((to - from) * r) / rows)
  const height = (u: number) => shape(u, 0)[1]
  if (cut) {
    // More rows across the opening, so its edge is round
    for (const share of [0, 0.35, 0.65, 0.88, 1]) {
      const y = cut.middle + cut.high * share
      for (const level of cut.round ? [y, cut.middle * 2 - y] : [y]) {
        const r = steps.findIndex(
          (u, k) => k > 0 && height(steps[k - 1]) < level && height(u) >= level
        )
        if (r < 0) continue
        let [low, high] = [steps[r - 1], steps[r]]
        for (let k = 0; k < 14; k++) {
          const middle = (low + high) / 2
          if (height(middle) < level) low = middle
          else high = middle
        }
        if (high - steps[r - 1] > 1e-3 && steps[r] - high > 1e-3) steps.splice(r, 0, high)
      }
    }
  }
  const spots: number[] = []
  const normals: number[] = []
  const uvs: number[] = []
  const index: number[] = []
  const face = inside ? -1 : 1
  for (let r = 0; r < steps.length - 1; r++) {
    const start = spots.length / 3
    for (const u of [steps[r], steps[r + 1]]) {
      let half = 0
      if (cut) {
        const [, y, z] = shape(u, 0)
        const wide = widthAt(cut, y)
        half = wide > 0 ? Math.asin(Math.min(0.92, wide / Math.max(0.01, z))) : 0
      }
      for (let s = 0; s <= sides; s++) {
        const turn = half === 0 && s === sides ? 0 : s / sides
        const a = half + turn * (TAU - half * 2)
        const at = shape(u, a)
        // The way it faces, from how it runs on either side
        const v = Math.min(1 - 1e-3, Math.max(1e-3, u))
        _a.fromArray(shape(v, a + 0.02)).sub(_b.fromArray(shape(v, a - 0.02)))
        _b.fromArray(shape(v + 1e-3, a)).sub(_c.fromArray(shape(v - 1e-3, a)))
        _a.cross(_b)
        if (_a.lengthSq() < 1e-16) _a.set(0, 1, 0)
        _a.normalize().multiplyScalar(face)
        spots.push(...at)
        normals.push(_a.x, _a.y, _a.z)
        const [round, up] = [(s / sides) * metres[0], ((u - from) / (to - from)) * metres[1]]
        uvs.push(wound ? up : round, wound ? round : up)
      }
    }
    for (let s = 0; s < sides; s++) {
      const [a, b] = [start + s, start + s + 1]
      const [d, c] = [a + sides + 1, b + sides + 1]
      if (inside) index.push(a, c, b, a, d, c)
      else index.push(a, b, c, a, c, d)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(index)
  kit.shape(geometry, { at: [0, 0, 0] }, hex, surface)
}

/** An opening in the front of a skin: round-topped, and square to the ground unless `round`. */
export type Cut = { half: number; middle: number; high: number; round?: boolean }

/** The opening for a way in of this size, its sill at `y`. */
export const wayIn = (r: number, y = 0, round = false): Cut => ({
  half: r * 1.06,
  middle: y + r * 0.75,
  high: r * 1.17,
  round,
})

/** Half the width of an opening at a height. */
function widthAt({ half, middle, high, round }: Cut, y: number): number {
  const off = (y - middle) / high
  if (off <= 0 && !round) return half
  return off * off < 1 ? half * Math.sqrt(1 - off * off) : 0
}

/**
 * A way in facing `turn`, its sill at `at`: a passage running back into the dark, with somewhere
 * soft to lie at the end of it. What frames it is the builder's own business.
 */
export function mouth(
  kit: Kit,
  at: V3,
  turn: number,
  r: number,
  look: { wall: number; bed: number; deep: number; tilt?: number }
): void {
  const { wall, bed, deep, tilt = 0 } = look
  kit.group({ at, turn: [tilt, turn, 0] }, () => {
    const passage: Shape = (u, a) => [
      Math.sin(a) * r * 1.03,
      r * 0.75 + Math.cos(a) * r * 1.13,
      0.06 - u * deep,
    ]
    // Darker the further in it goes
    for (const [i, dim] of [0.85, 0.55, 0.32].entries()) {
      const [from, to] = [i / 3, (i + 1) / 3]
      skin(kit, passage, {
        from,
        to,
        rows: 1,
        sides: 14,
        hex: shade(wall, dim),
        surface: 'plaster',
        inside: true,
      })
    }
    const back = new THREE.CircleGeometry(r * 1.03, 14)
    back.scale(1, 1.1, 1)
    kit.shape(back, { at: [0, r * 0.75, 0.07 - deep] }, shade(wall, 0.16), 'plaster')
    const nest = new THREE.SphereGeometry(r * 0.82, 10, 5, 0, TAU, 0, Math.PI / 2)
    nest.scale(1, 0.42, 0.62)
    kit.shape(nest, { at: [0, 0, 0.12 + r * 0.45 - deep] }, shade(bed, 0.72), 'shingles', [3, 1])
  })
}

/** What the land offers a builder. */
export const STUFF: Readonly<
  Record<
    RegionId,
    {
      twig: readonly number[]
      wood: number
      cut: number
      earth: number
      /** What grows or lies on top of a heap. */
      turf: number
      turfSurface: SurfaceKind
      stone: number
      thatch: number
      gem: number
    }
  >
> = {
  crossing: {
    twig: [0xb09a58, 0x8f7a45, 0xa88c50],
    wood: 0x8a6a48,
    cut: 0xd9bd8c,
    earth: 0x7d5f42,
    turf: 0x76843c,
    turfSurface: 'gravel',
    stone: 0xa29c8e,
    thatch: 0xb39c58,
    gem: 0x9fd46a,
  },
  frost: {
    twig: [0xa79c8c, 0x857868, 0xc4bcae],
    wood: 0x7d6f62,
    cut: 0xdccdb0,
    earth: 0x8c8782,
    turf: 0xeaf1f7,
    turfSurface: 'plaster',
    stone: 0x8d99a5,
    thatch: 0x9d9486,
    gem: 0x9fd8f2,
  },
  plain: {
    twig: [0xd6b062, 0xb58a45, 0xe0c27c],
    wood: 0xa07a4c,
    cut: 0xe6cb95,
    earth: 0xb06f42,
    turf: 0xc98c50,
    turfSurface: 'gravel',
    stone: 0xc29a6b,
    thatch: 0xd2a857,
    gem: 0xf0b050,
  },
  fen: {
    twig: [0x8d9550, 0x6d7840, 0xa5a566],
    wood: 0x5f523d,
    cut: 0xc7b483,
    earth: 0x55493a,
    turf: 0x5d6b3a,
    turfSurface: 'gravel',
    stone: 0x76817a,
    thatch: 0x8d9550,
    gem: 0x5fd6b4,
  },
  wood: {
    twig: [0x6b5138, 0x553f2b, 0x846848],
    wood: 0x5f452f,
    cut: 0xc9a573,
    earth: 0x5d4936,
    turf: 0x55642f,
    turfSurface: 'gravel',
    stone: 0x77766b,
    thatch: 0x6f6238,
    gem: 0xb58af0,
  },
}
