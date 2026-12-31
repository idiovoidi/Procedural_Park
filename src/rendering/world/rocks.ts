import { TAU } from '@core/constants'
import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { MeshBuilder, Surface } from './mesh-builder'
import { fbm3 } from './shape-noise'

type Rand = () => number
export type RockShape = 'boulder' | 'slab' | 'spire' | 'cluster'

const STONE = new THREE.Color(0x8b8579)
const DARK_STONE = new THREE.Color(0x6a6480)
const BASALT = new THREE.Color(0x5b5558)

/**
 * A boulder: a ball cut by a few random planes, the way rock splits, then roughened and worn. The
 * shader adds the grain, cracks and moss.
 */
function stoneBody(
  rand: Rand,
  size: [number, number, number],
  detail: number
): THREE.BufferGeometry {
  const ball = new THREE.IcosahedronGeometry(1, detail)
  ball.deleteAttribute('uv')
  ball.deleteAttribute('normal')
  const geometry = mergeVertices(ball)
  ball.dispose()
  const cuts = Array.from({ length: 11 }, () => ({
    n: new THREE.Vector3(rand() - 0.5, rand() - 0.42, rand() - 0.5).normalize(),
    d: 0.62 + rand() * 0.3,
  }))
  const seed = rand() * 100
  const pos = geometry.attributes.position
  const v = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize()
    let r = 1
    for (const cut of cuts) {
      const facing = v.dot(cut.n)
      if (facing > 0.05) r = Math.min(r, cut.d / facing)
    }
    r *= 1 + fbm3(v.x * 1.5 + seed, v.y * 1.5, v.z * 1.5, 3) * 0.2
    pos.setXYZ(i, v.x * r * size[0], Math.max(-0.35, v.y * r) * size[1], v.z * r * size[2])
  }
  geometry.computeBoundingBox()
  geometry.translate(0, -(geometry.boundingBox?.min.y ?? 0), 0)
  geometry.computeVertexNormals()
  return geometry
}

export function buildRock(rand: Rand, shape: RockShape, dark = false): THREE.BufferGeometry {
  const mesh = new MeshBuilder()
  const base = dark ? DARK_STONE : STONE
  const color = new THREE.Color()
  const add = (size: [number, number, number], detail: number, matrix?: THREE.Matrix4) => {
    const tone = 0.82 + rand() * 0.3
    const height = size[1]
    mesh.add(
      stoneBody(rand, size, detail),
      // Darker where it meets the ground
      (_x, y) =>
        color.copy(base).multiplyScalar(tone * (0.6 + 0.4 * Math.min(1, y / (height * 0.5)))),
      Surface.rock,
      matrix
    )
  }
  const around = (min: number, max: number) => min + rand() * (max - min)
  if (shape === 'slab') add([around(1.2, 1.7), around(0.4, 0.6), around(0.9, 1.3)], 5)
  else if (shape === 'spire') add([around(0.5, 0.7), around(1.3, 1.9), around(0.5, 0.7)], 5)
  else if (shape === 'boulder') add([around(0.9, 1.4), around(0.65, 1), around(0.9, 1.4)], 5)
  else {
    add([around(0.9, 1.2), around(0.7, 1), around(0.9, 1.2)], 4)
    for (let i = 0; i < 4; i++) {
      const size = around(0.22, 0.5)
      const angle = (i / 4) * TAU + rand()
      const from = around(0.95, 1.35)
      add(
        [size * 1.25, size, size],
        2,
        new THREE.Matrix4()
          .makeRotationY(rand() * TAU)
          .setPosition(Math.cos(angle) * from, -0.05, Math.sin(angle) * from)
      )
    }
  }
  return mesh.build()
}

/** Six-sided crystals bursting from a rocky foot. */
export function buildCrystals(
  rand: Rand,
  hue: number,
  saturation = 0.62,
  lightness = 0.5
): THREE.BufferGeometry {
  const mesh = new MeshBuilder()
  const count = 7 + Math.floor(rand() * 4)
  const spin = new THREE.Quaternion()
  const up = new THREE.Vector3(0, 1, 0)
  for (let i = 0; i < count; i++) {
    const main = i === 0
    const angle = i * 2.4 + rand()
    const tilt = main ? 0.08 : 0.25 + rand() * 0.75
    const lean = new THREE.Vector3(
      Math.cos(angle) * Math.sin(tilt),
      Math.cos(tilt),
      Math.sin(angle) * Math.sin(tilt)
    )
    const height = (main ? 2.6 : 0.8 + rand() * 1.3) * (0.85 + rand() * 0.3)
    const radius = height * (0.09 + rand() * 0.05)
    const from = main ? 0 : 0.12 + rand() * 0.28
    spin.setFromUnitVectors(up, lean)
    const place = (x: number, y: number, z: number): [number, number, number] => {
      const p = new THREE.Vector3(x, y, z).applyQuaternion(spin)
      return [p.x + Math.cos(angle) * from, p.y - 0.12, p.z + Math.sin(angle) * from]
    }
    const color = new THREE.Color().setHSL(
      hue + (rand() - 0.5) * 0.05,
      saturation,
      lightness + rand() * 0.14,
      THREE.SRGBColorSpace
    )
    const root = color.clone().multiplyScalar(0.45)
    const twist = rand()
    const tipAt = place((rand() - 0.5) * radius, height, (rand() - 0.5) * radius)
    for (let s = 0; s < 6; s++) {
      const at = (k: number, y: number, r: number) =>
        place(Math.cos(twist + (k / 6) * TAU) * r, y, Math.sin(twist + (k / 6) * TAU) * r)
      const shoulder = height * (0.72 + (s % 2) * 0.05)
      const next = height * (0.72 + ((s + 1) % 2) * 0.05)
      const low = [at(s, 0, radius * 0.8), at(s + 1, 0, radius * 0.8)]
      const high = [at(s, shoulder, radius), at(s + 1, next, radius)]
      // Sides fade from a dark root to clear crystal
      const n = new THREE.Vector3(
        Math.cos(twist + ((s + 0.5) / 6) * TAU),
        0,
        Math.sin(twist + ((s + 0.5) / 6) * TAU)
      ).applyQuaternion(spin)
      const normal: [number, number, number] = [n.x, n.y, n.z]
      const a = mesh.corner(low[1], normal, [0, 0], root, Surface.crystal)
      const b = mesh.corner(low[0], normal, [0, 0], root, Surface.crystal)
      const c = mesh.corner(high[0], normal, [0, 0], color, Surface.crystal)
      const d = mesh.corner(high[1], normal, [0, 0], color, Surface.crystal)
      mesh.tri(a, b, c)
      mesh.tri(a, c, d)
      mesh.face(
        [high[1], high[0], tipAt],
        [
          [0, 0],
          [0, 0],
          [0, 0],
        ],
        color,
        Surface.crystal
      )
    }
  }
  return mesh.build()
}

/** Basalt: a huddle of six-sided columns, broken off at different heights. */
export function buildBasalt(rand: Rand): THREE.BufferGeometry {
  const mesh = new MeshBuilder()
  const size = 0.2
  const peak = 1.5 + rand() * 1.3
  const color = new THREE.Color()
  const ring = (cx: number, cz: number, y: number, k: number): [number, number, number] => [
    cx + Math.cos((k / 6) * TAU) * size * 0.98,
    y,
    cz + Math.sin((k / 6) * TAU) * size * 0.98,
  ]
  for (let q = -5; q <= 5; q++) {
    for (let r = -6; r <= 6; r++) {
      // Six-sided cells pack together with no gaps
      const cx = size * 1.5 * q
      const cz = size * Math.sqrt(3) * (r + q / 2)
      const from = Math.hypot(cx, cz)
      if (from > 1.5 || rand() < from * 0.16) continue
      const top = Math.max(0.12, peak * (1 - (from / 1.7) ** 1.4) + (rand() - 0.5) * 0.85)
      const tone = 0.62 + rand() * 0.3
      const skirt = (y: number) => color.copy(BASALT).multiplyScalar(tone * (0.5 + 0.5 * y))
      const foot = skirt(0).clone()
      const head = skirt(1).clone()
      for (let k = 0; k < 6; k++) {
        const a = ((k + 0.5) / 6) * TAU
        const n: [number, number, number] = [Math.cos(a), 0, Math.sin(a)]
        const low1 = mesh.corner(ring(cx, cz, -0.4, k + 1), n, [0, 0], foot, Surface.rock)
        const low0 = mesh.corner(ring(cx, cz, -0.4, k), n, [0, 0], foot, Surface.rock)
        const up0 = mesh.corner(ring(cx, cz, top, k), n, [0, 0], head, Surface.rock)
        const up1 = mesh.corner(ring(cx, cz, top, k + 1), n, [0, 0], head, Surface.rock)
        mesh.tri(low1, low0, up0)
        mesh.tri(low1, up0, up1)
      }
      const lid = [5, 4, 3, 2, 1, 0].map((k) => ring(cx, cz, top, k))
      mesh.face(
        lid,
        lid.map(() => [0, 0]),
        head,
        Surface.rock
      )
    }
  }
  return mesh.build()
}

/** A little cone of cinders with fire down its throat. */
export function buildVent(rand: Rand): THREE.BufferGeometry {
  const mesh = new MeshBuilder()
  const seed = rand() * 60
  const height = 0.55 + rand() * 0.35
  const sides = 18
  // Out from the rim to the skirt, then a second sheet down into the throat
  const wall: Array<[r: number, y: number]> = [
    [1.25, -0.15],
    [0.85, 0.16],
    [0.55, 0.55],
    [0.36, 0.92],
    [0.27, 1],
  ]
  const color = new THREE.Color()
  const bumpy = (r: number, y: number, a: number): [number, number, number] => {
    const n = 1 + fbm3(Math.cos(a) * 1.6 + seed, y * 2, Math.sin(a) * 1.6, 3) * 0.32
    return [Math.cos(a) * r * n, y * height * (0.9 + 0.2 * n), Math.sin(a) * r * n]
  }
  for (let i = 0; i < wall.length - 1; i++) {
    for (let s = 0; s < sides; s++) {
      const [a0, a1] = [(s / sides) * TAU, ((s + 1) / sides) * TAU]
      const [[r0, y0], [r1, y1]] = [wall[i], wall[i + 1]]
      const quad = [bumpy(r0, y0, a1), bumpy(r0, y0, a0), bumpy(r1, y1, a0), bumpy(r1, y1, a1)]
      color.copy(BASALT).multiplyScalar(0.55 + 0.35 * y1 + (rand() - 0.5) * 0.12)
      mesh.face(
        quad,
        quad.map(() => [0, 0]),
        color,
        Surface.rock
      )
    }
  }
  const fire = new THREE.Color(3.2, 0.62, 0.08)
  const pit = new THREE.Color(5, 1.6, 0.25)
  for (let s = 0; s < sides; s++) {
    const [a0, a1] = [(s / sides) * TAU, ((s + 1) / sides) * TAU]
    const lip0 = bumpy(0.27, 1, a0)
    const lip1 = bumpy(0.27, 1, a1)
    const up: [number, number, number] = [0, 1, 0]
    const a = mesh.corner(lip0, up, [0, 0], fire, Surface.crystal)
    const b = mesh.corner(lip1, up, [0, 0], fire, Surface.crystal)
    const c = mesh.corner([0, height * 0.72, 0], up, [0, 0], pit, Surface.crystal)
    mesh.tri(b, a, c)
  }
  return mesh.build()
}

/** A natural arch: one arm of rock worn through, thick at its feet. */
export function buildStoneArch(rand: Rand): THREE.BufferGeometry {
  const mesh = new MeshBuilder()
  const half = 2.9 + rand() * 0.6
  const high = 4.6 + rand() * 0.8
  const seed = rand() * 50
  const points: THREE.Vector3[] = []
  const radii: number[] = []
  const steps = 26
  for (let i = 0; i <= steps; i++) {
    const a = Math.PI * (i / steps)
    const wobble = fbm3(i * 0.23 + seed, 1, 2, 2)
    points.push(
      new THREE.Vector3(-Math.cos(a) * half * 1.08, Math.sin(a) ** 0.8 * high - 0.6, wobble * 0.9)
    )
    radii.push(0.75 + 0.75 * Math.abs(Math.cos(a)) ** 2.5 + wobble * 0.35)
  }
  const color = STONE.clone()
  const tube = new MeshBuilder()
  tube.tube(points, radii, 14, () => ({ uv: [0, 0], color, extra: Surface.rock }))
  const raw = tube.build()
  const pos = raw.attributes.position
  const nor = raw.attributes.normal
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const push = fbm3(x * 0.7 + seed, y * 0.7, z * 0.7, 3) * 0.55
    pos.setXYZ(i, x + nor.getX(i) * push, y + nor.getY(i) * push, z + nor.getZ(i) * push)
  }
  const merged = mergeVertices(raw.deleteAttribute('normal').deleteAttribute('uv'), 1e-3)
  merged.computeVertexNormals()
  mesh.add(
    merged,
    (_x, y) => color.copy(STONE).multiplyScalar(0.72 + 0.28 * Math.min(1, y / 2)),
    Surface.rock
  )
  return mesh.build()
}

/** An island of rock hanging in the air: a grassy cap over a ragged root. */
export function buildFloatingIsland(rand: Rand, turf = 0x7d9a48): THREE.BufferGeometry {
  const mesh = new MeshBuilder()
  const radius = 3.4 + rand() * 1.8
  const seed = rand() * 80
  const ball = new THREE.IcosahedronGeometry(1, 14)
  ball.deleteAttribute('uv')
  ball.deleteAttribute('normal')
  const geometry = mergeVertices(ball)
  ball.dispose()
  const pos = geometry.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const flat = Math.hypot(x, z)
    const n = fbm3(x * 1.7 + seed, y * 1.2, z * 1.7, 4)
    const edge = 1 + n * 0.4
    if (y >= 0) {
      pos.setXYZ(i, x * radius * edge, (y * 0.22 + n * 0.1) * radius * 0.7, z * radius * edge)
      continue
    }
    // Below, rock hangs in tapering teeth
    const teeth = Math.max(0, fbm3(x * 3 + seed, 0, z * 3, 3)) * 1.5
    const drop = -y * (0.95 + teeth * 0.55 * (1.2 - flat)) * radius
    const taper = 1 - 0.35 * -y
    pos.setXYZ(i, x * radius * edge * taper, -drop, z * radius * edge * taper)
  }
  geometry.computeVertexNormals()
  const grass = new THREE.Color(turf)
  const color = new THREE.Color()
  mesh.add(
    geometry,
    (_x, y, _z, ny) =>
      ny > 0.55 && y > -0.2
        ? grass
        : color.copy(STONE).multiplyScalar(0.62 + Math.min(0.3, 0.1 * -y)),
    Surface.rock
  )
  return mesh.build()
}
