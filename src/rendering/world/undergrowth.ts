import { TAU } from '@core/constants'
import * as THREE from 'three'
import { atlasUv } from './leaf-atlas'
import { MeshBuilder, Surface, type V3 } from './mesh-builder'

/** Small plants: ferns, flowers, reeds, mushrooms and lily pads. All share the plant material. */

type Rand = () => number
const PLAIN = atlasUv('solid', 0.5, 0.5)
const UP: V3 = [0, 1, 0]
const between = (rand: Rand, a: number, b: number) => a + rand() * (b - a)

export function buildFern(rand: Rand): THREE.BufferGeometry {
  const mesh = new MeshBuilder()
  const fronds = 7
  const color = new THREE.Color()
  const shade = new THREE.Color(0x33511f)
  const light = new THREE.Color(0x86a548)
  for (let f = 0; f < fronds; f++) {
    const angle = (f / fronds) * TAU + rand() * 0.5
    const length = between(rand, 0.7, 1.05)
    const rise = between(rand, 0.7, 1.05)
    const dx = Math.cos(angle)
    const dz = Math.sin(angle)
    const half = length * 0.24
    const rows: number[][] = []
    for (let s = 0; s <= 4; s++) {
      const t = s / 4
      const along = length * t * (1 - t * 0.12)
      const y = 0.02 + length * (rise * t - 0.95 * t * t)
      color.copy(shade).lerp(light, 0.15 + t * 0.75)
      const lit = new THREE.Vector3(dx * (t - 0.4), 1, dz * (t - 0.4)).normalize()
      rows.push(
        [-1, 1].map((side) =>
          mesh.corner(
            [dx * along - dz * half * side, y - half * 0.25, dz * along + dx * half * side],
            [lit.x, lit.y, lit.z],
            atlasUv('fern', (side + 1) / 2, t),
            color,
            0.1 + t * 0.5
          )
        )
      )
    }
    for (let s = 0; s < 4; s++) {
      mesh.tri(rows[s][0], rows[s][1], rows[s + 1][1])
      mesh.tri(rows[s][0], rows[s + 1][1], rows[s + 1][0])
    }
  }
  return mesh.build()
}

/** A thin stem or blade: a tapering strip that leans. Returns where its top ended up. */
function strip(
  mesh: MeshBuilder,
  x: number,
  z: number,
  height: number,
  width: number,
  lean: [number, number],
  face: number,
  colors: [THREE.Color, THREE.Color],
  sway: number,
  pointed = true
): V3 {
  const dx = Math.cos(face) * width * 0.5
  const dz = Math.sin(face) * width * 0.5
  const segments = 3
  const color = new THREE.Color()
  let before: number[] = []
  let top: V3 = [x, height, z]
  for (let s = 0; s <= segments; s++) {
    const t = s / segments
    const w = pointed ? 1 - t * t * 0.95 : 1 - t * 0.4
    const at: V3 = [x + lean[0] * t * t, height * t, z + lean[1] * t * t]
    top = at
    color.copy(colors[0]).lerp(colors[1], t)
    const row = [-1, 1].map((side) =>
      mesh.corner(
        [at[0] + dx * w * side, at[1], at[2] + dz * w * side],
        UP,
        PLAIN,
        color,
        sway * t * t
      )
    )
    if (s > 0) {
      mesh.tri(before[0], before[1], row[1])
      mesh.tri(before[0], row[1], row[0])
    }
    before = row
  }
  return top
}

/** A rosette of stiff blades that has taken on the colours of the fire it grows beside. */
export function buildEmberleaf(rand: Rand): THREE.BufferGeometry {
  const mesh = new MeshBuilder()
  const root = new THREE.Color(0x2c1318)
  const tips = [new THREE.Color(0xc23a1c), new THREE.Color(0x9c2430), new THREE.Color(0xe0782a)]
  for (let i = 0; i < 30; i++) {
    const angle = i * 2.4 + rand() * 0.4
    const out = i / 30
    const reach = 0.14 + out * 0.62
    const from = 0.04 + rand() * 0.06
    strip(
      mesh,
      Math.cos(angle) * from,
      Math.sin(angle) * from,
      between(rand, 0.5, 0.72) * (1.15 - out * 0.75),
      0.07 + rand() * 0.03,
      [Math.cos(angle) * reach, Math.sin(angle) * reach],
      angle + Math.PI / 2,
      [root, tips[i % 3]],
      0.18
    )
  }
  return mesh.build()
}

export type FlowerKind = 'daisy' | 'poppy' | 'lavender' | 'buttercup'

const FLOWERS: Record<
  FlowerKind,
  { petal: number; eye: number; petals: number; size: number; cup: number }
> = {
  daisy: { petal: 0xf3efe2, eye: 0xe2ab2c, petals: 9, size: 0.062, cup: 0.12 },
  poppy: { petal: 0xd9482f, eye: 0x2c1c22, petals: 5, size: 0.075, cup: 0.6 },
  buttercup: { petal: 0xf0c52e, eye: 0xc98f1c, petals: 5, size: 0.048, cup: 0.5 },
  lavender: { petal: 0x8a72c9, eye: 0x6b55a8, petals: 0, size: 0, cup: 0 },
}

export function buildFlowers(rand: Rand, kind: FlowerKind): THREE.BufferGeometry {
  const mesh = new MeshBuilder()
  const look = FLOWERS[kind]
  const petal = new THREE.Color(look.petal)
  const eye = new THREE.Color(look.eye)
  const stem: [THREE.Color, THREE.Color] = [new THREE.Color(0x3f5a26), new THREE.Color(0x7c9a45)]
  const count = 7
  for (let i = 0; i < count; i++) {
    const angle = rand() * TAU
    const from = Math.sqrt(rand()) * 0.42
    const x = Math.cos(angle) * from
    const z = Math.sin(angle) * from
    const height = between(rand, 0.24, 0.46)
    const lean: [number, number] = [(rand() - 0.5) * 0.16, (rand() - 0.5) * 0.16]
    const sway = height
    const [tx, ty, tz] = strip(mesh, x, z, height, 0.012, lean, rand() * TAU, stem, sway, false)
    for (let k = 0; k < 2; k++) {
      const out = rand() * TAU
      const spread: [number, number] = [Math.cos(out) * 0.1, Math.sin(out) * 0.1]
      strip(mesh, x, z, height * 0.55, 0.026, spread, out + 1.57, stem, sway * 0.5)
    }
    if (kind === 'lavender') {
      // A spike of small florets
      for (let k = 0; k < 6; k++) {
        const y = ty - 0.02 + k * 0.026
        const w = 0.022 * (1 - k * 0.11)
        const turn = k * 1.1
        const tone = petal.clone().lerp(eye, k % 2 ? 0.4 : 0)
        const ring = [0, 1, 2].map((s) =>
          mesh.corner(
            [tx + Math.cos(turn + s * 2.09) * w, y, tz + Math.sin(turn + s * 2.09) * w],
            UP,
            PLAIN,
            tone,
            sway
          )
        )
        const tip = mesh.corner([tx, y + 0.045, tz], UP, PLAIN, petal, sway)
        for (let s = 0; s < 3; s++) mesh.tri(ring[s], ring[(s + 1) % 3], tip)
      }
      continue
    }
    const size = look.size * between(rand, 0.85, 1.2)
    const tilt: V3 = [lean[0] * 1.6, 1, lean[1] * 1.6]
    const middle = mesh.corner([tx, ty, tz], tilt, PLAIN, eye, sway)
    const button = mesh.corner([tx, ty + size * 0.3, tz], tilt, PLAIN, eye, sway)
    const turn = rand() * TAU
    const wedge = (TAU / look.petals) * 0.5
    for (let k = 0; k < look.petals; k++) {
      const a = turn + (k / look.petals) * TAU
      const tone = petal.clone().multiplyScalar(between(rand, 0.86, 1.06))
      const edge = (at: number, r: number, up: number) =>
        mesh.corner(
          [tx + Math.cos(at) * size * r, ty + size * up, tz + Math.sin(at) * size * r],
          tilt,
          PLAIN,
          tone,
          sway
        )
      const left = edge(a - wedge, 0.72, look.cup * 0.6)
      const tip = edge(a, 1, look.cup)
      const right = edge(a + wedge, 0.72, look.cup * 0.6)
      mesh.tri(middle, left, tip)
      mesh.tri(middle, tip, right)
      const inA = mesh.corner(
        [
          tx + Math.cos(a - wedge) * size * 0.28,
          ty + size * 0.14,
          tz + Math.sin(a - wedge) * size * 0.28,
        ],
        tilt,
        PLAIN,
        eye,
        sway
      )
      const inB = mesh.corner(
        [
          tx + Math.cos(a + wedge) * size * 0.28,
          ty + size * 0.14,
          tz + Math.sin(a + wedge) * size * 0.28,
        ],
        tilt,
        PLAIN,
        eye,
        sway
      )
      mesh.tri(button, inA, inB)
    }
  }
  return mesh.build()
}

export function buildReeds(rand: Rand, cattails: boolean): THREE.BufferGeometry {
  const mesh = new MeshBuilder()
  const blade: [THREE.Color, THREE.Color] = [new THREE.Color(0x4c5f2c), new THREE.Color(0xa7a556)]
  const count = cattails ? 9 : 15
  for (let i = 0; i < count; i++) {
    const angle = rand() * TAU
    const from = Math.sqrt(rand()) * 0.34
    const height = between(rand, 0.9, 1.75)
    const lean: [number, number] = [
      Math.cos(angle) * between(rand, 0.05, 0.4),
      Math.sin(angle) * between(rand, 0.05, 0.4),
    ]
    const x = Math.cos(angle) * from
    const z = Math.sin(angle) * from
    strip(mesh, x, z, height, 0.042, lean, rand() * TAU, blade, height * 0.7)
  }
  if (cattails) {
    const brown = new THREE.Color(0x5b3a20)
    for (let i = 0; i < 4; i++) {
      const x = (rand() - 0.5) * 0.45
      const z = (rand() - 0.5) * 0.45
      const height = between(rand, 1.35, 1.95)
      const [tx, ty, tz] = strip(
        mesh,
        x,
        z,
        height,
        0.016,
        [(rand() - 0.5) * 0.2, (rand() - 0.5) * 0.2],
        rand() * TAU,
        blade,
        height * 0.7,
        false
      )
      mesh.tube(
        [0, 0.03, 0.2, 0.24].map((y) => new THREE.Vector3(tx, ty - 0.12 + y, tz)),
        [0.008, 0.032, 0.032, 0.006],
        6,
        () => ({ uv: PLAIN, color: brown, extra: height * 0.7 })
      )
    }
  }
  return mesh.build()
}

export function buildMushrooms(rand: Rand, cap: number, glow = false): THREE.BufferGeometry {
  const mesh = new MeshBuilder()
  const pale = new THREE.Color(glow ? 0xbfe6e0 : 0xe6dcc6)
  const top = new THREE.Color(cap)
  const under = top.clone().lerp(pale, 0.6)
  for (let i = 0; i < 5; i++) {
    const size = between(rand, 0.55, 1.35) * (i === 0 ? 1.25 : 0.8)
    const angle = rand() * TAU
    const from = i === 0 ? 0 : between(rand, 0.1, 0.27)
    const x = Math.cos(angle) * from
    const z = Math.sin(angle) * from
    const lean = (rand() - 0.5) * 0.05
    const h = 0.15 * size
    const at = (y: number) => new THREE.Vector3(x + lean * (y / h), y, z + lean * (y / h) * 0.6)
    mesh.tube(
      [at(-0.03), at(h * 0.5), at(h)],
      [0.03 * size, 0.021 * size, 0.024 * size],
      6,
      () => ({
        uv: PLAIN,
        color: pale,
        extra: 0,
      })
    )
    // Cap: gills, rim, shoulder, crown
    mesh.tube(
      [at(h), at(h * 0.94), at(h * 1.18), at(h * 1.48), at(h * 1.6)],
      [0.02, 0.1, 0.096, 0.055, 0.004].map((r) => r * size),
      9,
      (along) => ({
        uv: PLAIN,
        color: along < 0.2 ? under : top,
        // Glowing caps are drawn with the building material, which knows how to shine
        extra: glow ? Surface.lamp : 0,
      })
    )
  }
  return mesh.build()
}

export function buildLilyPads(rand: Rand, flower: boolean): THREE.BufferGeometry {
  const mesh = new MeshBuilder()
  const count = 3
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * TAU + rand()
    const from = i === 0 ? 0 : between(rand, 0.55, 0.85)
    const x = Math.cos(angle) * from
    const z = Math.sin(angle) * from
    const radius = between(rand, 0.24, 0.42)
    const turn = rand() * TAU
    const inner = new THREE.Color(0x6d8c3e)
    const rim = new THREE.Color(0x3e6530)
    const middle = mesh.corner([x, 0.012, z], UP, PLAIN, inner, 0)
    const points = 11
    const ring = Array.from({ length: points }, (_, k) => {
      const a = turn + 0.22 + (k / (points - 1)) * (TAU - 0.44)
      const r = radius * (1 + Math.sin(k * 2.1) * 0.03)
      return mesh.corner([x + Math.cos(a) * r, 0.02, z + Math.sin(a) * r], UP, PLAIN, rim, 0)
    })
    for (let k = 0; k < points - 1; k++) mesh.tri(middle, ring[k + 1], ring[k])
    if (!flower || i > 0) continue
    const pink = new THREE.Color(0xf2c6d6)
    const white = new THREE.Color(0xfdf3ee)
    for (let layer = 0; layer < 2; layer++) {
      const petals = 7 - layer * 2
      for (let k = 0; k < petals; k++) {
        const a = (k / petals) * TAU + layer * 0.4
        const r = 0.12 - layer * 0.045
        const y = 0.05 + layer * 0.05
        const root = mesh.corner([x, 0.03, z], UP, PLAIN, pink, 0)
        const side = (s: number) =>
          mesh.corner(
            [x + Math.cos(a + s) * r * 0.65, y, z + Math.sin(a + s) * r * 0.65],
            UP,
            PLAIN,
            white,
            0
          )
        const l = side(-0.35)
        const m = side(0.35)
        const tip = mesh.corner(
          [x + Math.cos(a) * r, y + 0.045, z + Math.sin(a) * r],
          UP,
          PLAIN,
          pink,
          0
        )
        mesh.tri(root, l, m)
        mesh.tri(l, tip, m)
      }
    }
  }
  return mesh.build()
}
