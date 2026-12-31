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
  /** The big one a whole village builds together. */
  great?: boolean
}

export type Rand = () => number

/**
 * A stick, a stone, a course of mud: one thing a builder brings and puts in place. A structure is
 * a list of them in the order they are added, so growing is drawing more of the list and
 * wearing out is losing some of it.
 */
export interface Piece {
  draw: (kit: Kit, rand: Rand) => void
  /** Where it goes, so a builder knows where to stand. */
  at: V3
  /** 0 hardly ever falls, 1 goes first. */
  loose: number
  /** Rests on the one before it, so it can't outlast it: these come down strictly from the top. */
  stacked?: boolean
  /** What is left of it on the ground once it has come down. */
  rubble?: (kit: Kit, rand: Rand) => void
}

/** A finished design. `home` makes it a home; `more` is what is added while they do well. */
export interface Design {
  home: Piece[]
  more: Piece[]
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
export const roomFor = ({ scale }: Style) => scale + Math.max(0, scale - 0.66) * 1.3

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
  const lump = new THREE.IcosahedronGeometry(0.5, 1)
  if (backed) shed(lump)
  const { position } = lump.attributes
  const [px, py] = [rand() * 50, rand() * 50]
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)]
    // Toward a box, so stones sit on one another, with a dent here and there
    const box = 0.5 / Math.max(Math.abs(x), Math.abs(y), Math.abs(z))
    const push = 1 + (box - 1) * 0.55 + noise2D(x * 3 + px, z * 3 + y * 2 + py) * 0.12
    position.setXYZ(i, x * push * size[0], y * push * size[1], z * push * size[2])
  }
  lump.computeVertexNormals()
  kit.shape(lump, { at, turn }, hex, surface)
}

/** Drop the faces that look toward -z. */
function shed(geometry: THREE.BufferGeometry): void {
  const { array, count } = geometry.attributes.position
  const kept: number[] = []
  for (let i = 0; i < count; i += 3) {
    if (array[i * 3 + 2] + array[i * 3 + 5] + array[i * 3 + 8] < -0.35) continue
    kept.push(i, i + 1, i + 2)
  }
  geometry.setIndex(kept)
}

/**
 * A skin over a round body: `shape(u, a)` is the point a share `u` up it at angle `a` (0 toward
 * +z). A gap in front can be left for a door, `[half its width as an angle, bottom u, top u]`.
 */
export function skin(
  kit: Kit,
  shape: (u: number, a: number) => V3,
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
  }
): void {
  const {
    from = 0,
    to = 1,
    rows,
    sides,
    hex,
    surface,
    inside = false,
    metres = [6, 1],
    wound = false,
  } = options
  const spots: number[] = []
  const uvs: number[] = []
  const index: number[] = []
  for (let r = 0; r <= rows; r++) {
    const u = from + ((to - from) * r) / rows
    for (let s = 0; s <= sides; s++) {
      spots.push(...shape(u, ((s % sides) / sides) * TAU))
      const [round, up] = [(s / sides) * metres[0], (r / rows) * metres[1]]
      uvs.push(wound ? up : round, wound ? round : up)
    }
  }
  const row = sides + 1
  for (let r = 0; r < rows; r++) {
    for (let s = 0; s < sides; s++) {
      const [a, b, c, d] = [r * row + s, r * row + s + 1, (r + 1) * row + s + 1, (r + 1) * row + s]
      if (inside) index.push(a, c, b, a, d, c)
      else index.push(a, b, c, a, c, d)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  // Join the first and last column, or a crease shows down the front
  const { normal } = geometry.attributes
  for (let r = 0; r <= rows; r++) {
    const [p, q] = [r * row, r * row + sides]
    _a.fromBufferAttribute(normal, p).add(_b.fromBufferAttribute(normal, q)).normalize()
    normal.setXYZ(p, _a.x, _a.y, _a.z)
    normal.setXYZ(q, _a.x, _a.y, _a.z)
  }
  kit.shape(geometry, { at: [0, 0, 0] }, hex, surface)
}

const DARK = 0x15100c

/**
 * A dark way in facing `turn`, its sill at `at`: the hole and a short passage. What frames it is
 * the builder's own business.
 */
export function mouth(kit: Kit, at: V3, turn: number, r: number, wall: number, tilt = 0): void {
  kit.group({ at, turn: [tilt, turn, 0] }, () => {
    const hole = new THREE.CircleGeometry(r, 14)
    hole.scale(1, 1.12, 1)
    kit.shape(hole, { at: [0, r * 0.75, 0] }, DARK, 'paint')
    const passage = new THREE.CylinderGeometry(r * 1.02, r * 1.02, 0.7, 12, 1, true)
    passage.rotateX(Math.PI / 2)
    passage.scale(1, 1.12, 1)
    kit.shape(passage, { at: [0, r * 0.75, -0.36] }, wall, 'plaster')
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
