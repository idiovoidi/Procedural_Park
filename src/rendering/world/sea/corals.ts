import { TAU } from '@core/constants'
import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { atlasUv } from '../leaf-atlas'
import { MeshBuilder, Surface, type V3 } from '../mesh-builder'
import { fbm3 } from '../shape-noise'

/**
 * What grows on the sea floor: corals, sponges, weed, and the lights of the deep. The kinds a reef
 * has thousands of can also be grown `far`: the same plant with a fraction of the corners, drawn
 * where the water hides the difference.
 */

type Rand = () => number
const PLAIN = atlasUv('solid', 0.5, 0.5)
const UP: V3 = [0, 1, 0]
const between = (rand: Rand, a: number, b: number) => a + rand() * (b - a)
const pick = <T>(list: readonly T[], i: number): T => list[i % list.length]
const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

const solid = (color: THREE.Color, extra: number) => ({ uv: PLAIN, color, extra })

/** Limb colour that pales toward its growing tip. */
function tipped(base: THREE.Color, tip: THREE.Color, extra: number) {
  const color = new THREE.Color()
  return (along: number) =>
    solid(
      color
        .copy(base)
        .lerp(tip, along ** 2.4)
        .clone(),
      extra
    )
}

/** A rounded head, folded all over like a brain or knobbed like a cauliflower. */
export function buildBrainCoral(rand: Rand, variant: number, far = false): THREE.BufferGeometry {
  const mesh = new MeshBuilder()
  const base = new THREE.Color(pick([0xb98a4a, 0x8f9a56, 0xb0705f], variant))
  const pale = base.clone().lerp(new THREE.Color(0xf4e3b4), 0.45)
  const seed = rand() * 80
  const lobes = variant === 2 ? 5 : 1
  const color = new THREE.Color()
  for (let l = 0; l < lobes; l++) {
    const ball = new THREE.IcosahedronGeometry(1, far ? (lobes > 1 ? 1 : 3) : lobes > 1 ? 4 : 8)
    ball.deleteAttribute('uv')
    ball.deleteAttribute('normal')
    const geometry = mergeVertices(ball)
    ball.dispose()
    const angle = l * 2.4 + rand()
    const from = l === 0 ? 0 : between(rand, 0.5, 0.85)
    const size = l === 0 ? 1 : between(rand, 0.4, 0.7)
    const pos = geometry.attributes.position
    const folds: number[] = []
    for (let i = 0; i < pos.count; i++) {
      const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)]
      const wander = fbm3(x * 1.8 + seed, y * 1.8, z * 1.8, 3)
      // Winding ridges: a wave bent by slow noise
      const fold = Math.sin((wander * 5 + x * 1.3 + z * 0.9 + y) * 6.5) * 0.5 + 0.5
      folds.push(fold)
      const r = size * (1 + wander * 0.22 + fold * 0.045)
      pos.setXYZ(
        i,
        Math.cos(angle) * from + x * r,
        Math.max(-0.25, y) * r * 0.72 - 0.05,
        Math.sin(angle) * from + z * r
      )
    }
    geometry.computeVertexNormals()
    let i = 0
    mesh.add(
      geometry,
      (_x, y) =>
        color
          .copy(base)
          .lerp(pale, folds[i++])
          .multiplyScalar(0.55 + 0.5 * Math.min(1, Math.max(0, y) / 0.5)),
      Surface.coral
    )
  }
  return mesh.build()
}

/** A thicket of antlers: every branch forks again until it runs out of reach. */
export function buildStaghorn(rand: Rand, variant: number, far = false): THREE.BufferGeometry {
  const mesh = new MeshBuilder()
  const base = new THREE.Color(pick([0xb8773c, 0x7d6bb5, 0xc4626c], variant))
  const tip = base.clone().lerp(new THREE.Color(0xfdf2dc), 0.75)
  const grow = (
    from: THREE.Vector3,
    way: THREE.Vector3,
    length: number,
    r: number,
    left: number
  ) => {
    const bend = at((rand() - 0.5) * 0.5, 0.28, (rand() - 0.5) * 0.5)
    const mid = from.clone().addScaledVector(way, length * 0.55)
    const end = mid.clone().addScaledVector(way.clone().add(bend).normalize(), length * 0.5)
    const last = left === 0 || (far && left === 1)
    if (far || last)
      mesh.tube(
        [from, end],
        [r * (far ? 1.2 : 1), r * (far ? 0.8 : 0.5)],
        far ? 3 : 4,
        last ? tipped(base, tip, Surface.coral) : () => solid(base, Surface.coral),
        last
      )
    else
      mesh.tube([from, mid, end], [r, r * 0.86, r * 0.74], left > 1 ? 5 : 4, () =>
        solid(base, Surface.coral)
      )
    if (last) return
    const forks = left === 3 || rand() < 0.2 ? 3 : 2
    for (let f = 0; f < forks; f++) {
      const turn = (f / forks) * TAU + rand() * 2
      const next = way
        .clone()
        .add(at(Math.cos(turn) * 0.75, between(rand, 0.1, 0.5), Math.sin(turn) * 0.75))
        .normalize()
      grow(end, next, length * between(rand, 0.66, 0.86), r * 0.74, left - 1)
    }
  }
  const trunks = 5
  for (let t = 0; t < trunks; t++) {
    const a = (t / trunks) * TAU + rand() * 0.7
    const out = between(rand, 0.35, 1)
    grow(
      at(Math.cos(a) * 0.14, -0.08, Math.sin(a) * 0.14),
      at(Math.cos(a) * out, 1, Math.sin(a) * out).normalize(),
      between(rand, 0.32, 0.46),
      0.058,
      3
    )
  }
  return mesh.build()
}

/** Flat plates on a short foot, spread to the light, one above another. */
export function buildTableCoral(rand: Rand, variant: number, far = false): THREE.BufferGeometry {
  const mesh = new MeshBuilder()
  const base = new THREE.Color(pick([0x8b9a5a, 0xa9764f, 0x6f7fa8], variant))
  const rim = base.clone().lerp(new THREE.Color(0xf6ecd0), 0.6)
  const under = base.clone().multiplyScalar(0.4)
  const color = new THREE.Color()
  for (let p = 0; p < 3; p++) {
    const radius = [1.25, 0.85, 0.6][p] * between(rand, 0.85, 1.15)
    const y = 0.42 + p * 0.3
    const cx = p === 0 ? 0 : between(rand, -0.55, 0.55)
    const cz = p === 0 ? 0 : between(rand, -0.55, 0.55)
    const seed = rand() * 60
    mesh.tube(
      [at(cx * 0.4, -0.1, cz * 0.4), at(cx * 0.8, y * 0.6, cz * 0.8), at(cx, y, cz)],
      [0.17, 0.1, 0.22],
      far ? 4 : 8,
      () => solid(under, Surface.coral)
    )
    const spokes = far ? 11 : 26
    const rings = far ? 2 : 4
    const sheet = (top: boolean) => {
      const rows: number[][] = []
      for (let r = 0; r <= rings; r++) {
        const t = r / rings
        const row: number[] = []
        for (let s = 0; s <= spokes; s++) {
          const a = (s / spokes) * TAU
          const ragged = 1 + fbm3(Math.cos(a) * 2 + seed, Math.sin(a) * 2, 1, 3) * 0.42
          const d = radius * t * (1 + (ragged - 1) * t)
          const bump = top ? fbm3(Math.cos(a) * d * 9, seed, Math.sin(a) * d * 9, 2) * 0.05 : 0
          const h = y + 0.12 * t * t + bump - (top ? 0 : 0.055 * (1 - t * 0.7))
          color.copy(top ? base : under).lerp(rim, top ? t ** 5 * 0.9 : 0)
          row.push(
            mesh.corner(
              [cx + Math.cos(a) * d, h, cz + Math.sin(a) * d],
              top ? [-Math.cos(a) * t * 0.2, 1, -Math.sin(a) * t * 0.2] : [0, -1, 0],
              PLAIN,
              color,
              Surface.coral
            )
          )
        }
        rows.push(row)
      }
      for (let r = 0; r < rings; r++) {
        for (let s = 0; s < spokes; s++) {
          const [a, b, c, d] = [rows[r][s], rows[r][s + 1], rows[r + 1][s], rows[r + 1][s + 1]]
          if (top) {
            mesh.tri(a, b, c)
            mesh.tri(b, d, c)
          } else {
            mesh.tri(a, c, b)
            mesh.tri(b, c, d)
          }
        }
      }
    }
    sheet(true)
    sheet(false)
  }
  return mesh.build()
}

/** Tall soft pipes, open at the top. */
export function buildTubeSponge(rand: Rand, variant: number, far = false): THREE.BufferGeometry {
  const mesh = new MeshBuilder()
  const base = new THREE.Color(pick([0xd9a02f, 0x8d5fa8, 0xc75f3a], variant))
  const dark = base.clone().multiplyScalar(0.32)
  const lip = base.clone().lerp(new THREE.Color(0xfff0cc), 0.35)
  const count = 6
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU + rand()
    const from = i === 0 ? 0 : between(rand, 0.18, 0.34)
    const lean = between(rand, 0.06, 0.3)
    const height = between(rand, 0.6, 1.25) * (i === 0 ? 1.2 : 1)
    const r = between(rand, 0.085, 0.13)
    const spot = (t: number) =>
      at(
        Math.cos(a) * (from + lean * t * t),
        height * t - 0.06,
        Math.sin(a) * (from + lean * t * t)
      )
    const wall = [0, 0.3, 0.62, 0.9, 1].map(spot)
    if (far) {
      mesh.tube(
        [wall[0], wall[2], wall[4]],
        [r * 0.7, r * 1.12, r * 1.1],
        5,
        () => solid(base, Surface.coral),
        true
      )
      continue
    }
    mesh.tube(wall, [r * 0.7, r * 0.95, r * 1.12, r * 1.2, r * 1.06], 11, (along) =>
      solid(along > 0.95 ? lip : base, Surface.coral)
    )
    // The inside, seen over the lip
    mesh.tube(
      [spot(1), spot(0.96), spot(0.72)],
      [r * 1.06, r * 0.74, r * 0.5],
      11,
      (along) => solid(along < 0.05 ? lip : dark, Surface.coral),
      true
    )
  }
  return mesh.build()
}

/** A thin strip that sways, both sides seen. Returns where its tip is. */
function ribbon(
  mesh: MeshBuilder,
  points: THREE.Vector3[],
  widths: number[],
  across: THREE.Vector3,
  paint: (t: number) => THREE.Color,
  sway: (p: THREE.Vector3, t: number) => number
): void {
  let before: number[] = []
  points.forEach((p, i) => {
    const t = i / (points.length - 1)
    const color = paint(t)
    const row = [-1, 1].map((side) =>
      mesh.corner(
        [
          p.x + across.x * widths[i] * side,
          p.y + across.y * widths[i] * side,
          p.z + across.z * widths[i] * side,
        ],
        UP,
        PLAIN,
        color,
        sway(p, t)
      )
    )
    if (i > 0) {
      mesh.tri(before[0], before[1], row[1])
      mesh.tri(before[0], row[1], row[0])
    }
    before = row
  })
}

/** A net of fine branches, all in one plane, standing across the current. */
export function buildSeaFan(rand: Rand, variant: number, far = false): THREE.BufferGeometry {
  const mesh = new MeshBuilder()
  const base = new THREE.Color(pick([0x8d3f8f, 0xc4572e, 0xd8a53c], variant))
  const tip = base.clone().lerp(new THREE.Color(0xffd9e2), 0.4)
  const color = new THREE.Color()
  const grow = (x: number, y: number, a: number, length: number, w: number, left: number) => {
    const bend = a + (rand() - 0.5) * 0.3
    const mx = x + Math.sin(a) * length * 0.5
    const my = y + Math.cos(a) * length * 0.5
    const ex = mx + Math.sin(bend) * length * 0.5
    const ey = my + Math.cos(bend) * length * 0.5
    const tone = (v: number) =>
      color
        .copy(base)
        .lerp(tip, Math.min(1, v / 1.5))
        .clone()
    mesh.tube(
      far
        ? [at(x, y, 0), at(ex, ey, 0)]
        : [at(x, y, 0), at(mx, my, fbm3(mx, my, 4, 2) * 0.05), at(ex, ey, 0)],
      far ? [w * 1.6, w * 1.6] : [w, w * 0.88, w * 0.74],
      left > 3 && !far ? 5 : 3,
      () => ({ uv: PLAIN, color: tone(ey), extra: ey * 0.8 })
    )
    if (left === (far ? 3 : 0)) return
    for (const side of [-1, 1]) {
      const next = Math.max(-1.45, Math.min(1.45, a + side * between(rand, 0.2, 0.52)))
      grow(ex, ey, next, length * between(rand, 0.76, 0.95), w * 0.74, left - 1)
    }
  }
  grow(0, -0.08, 0, 0.34, 0.034, 6)
  return mesh.build()
}

/** A ring of soft fingers round a mouth. */
export function buildAnemone(rand: Rand, variant: number): THREE.BufferGeometry {
  const mesh = new MeshBuilder()
  const body = new THREE.Color(pick([0x9c4a5a, 0x5b6f4a], variant))
  const finger = new THREE.Color(pick([0xd8b98a, 0x9fbf86], variant))
  const tip = new THREE.Color(pick([0xe58fb8, 0xb98fe0], variant))
  mesh.tube([at(0, -0.06, 0), at(0, 0.12, 0), at(0, 0.2, 0)], [0.2, 0.17, 0.24], 12, () =>
    solid(body, 0)
  )
  for (let i = 0; i < 52; i++) {
    const t = i / 52
    const a = i * 2.39996
    const from = 0.04 + Math.sqrt(t) * 0.22
    const lean = 0.25 + t * 1.1
    const length = between(rand, 0.24, 0.36)
    const [cx, cz] = [Math.cos(a), Math.sin(a)]
    const p = (u: number) =>
      at(
        cx * (from + Math.sin(lean) * length * u),
        0.19 + Math.cos(lean * (0.6 + 0.5 * u)) * length * u,
        cz * (from + Math.sin(lean) * length * u)
      )
    mesh.tube([p(0), p(0.5), p(0.88), p(1)], [0.02, 0.018, 0.021, 0.008], 4, (along) => ({
      uv: PLAIN,
      color: along > 0.75 ? tip : finger,
      extra: 0.15 + along * 1.1,
    }))
  }
  return mesh.build()
}

/** A clump of long green blades. */
export function buildSeagrass(rand: Rand, variant: number): THREE.BufferGeometry {
  const mesh = new MeshBuilder()
  const root = new THREE.Color(0x2f4a24)
  const top = new THREE.Color(pick([0x86a648, 0x9aa152], variant))
  const color = new THREE.Color()
  for (let i = 0; i < 26; i++) {
    const a = rand() * TAU
    const from = Math.sqrt(rand()) * 0.42
    const height = between(rand, 0.7, 1.5)
    const lean = between(rand, 0.1, 0.5)
    const turn = rand() * TAU
    const across = at(Math.cos(turn), 0, Math.sin(turn))
    const points = [0, 0.3, 0.6, 0.85, 1].map((t) =>
      at(
        Math.cos(a) * (from + lean * t * t),
        height * t - 0.04,
        Math.sin(a) * (from + lean * t * t)
      )
    )
    ribbon(
      mesh,
      points,
      [0.02, 0.026, 0.024, 0.016, 0.003],
      across,
      (t) => color.copy(root).lerp(top, t).clone(),
      (p) => p.y * p.y * 1.4
    )
  }
  return mesh.build()
}

/**
 * One blade of kelp: narrow at the root, folded along its rib, its edges ruffled, and turning over
 * as it hangs, so no two catch the light alike.
 */
function frond(
  mesh: MeshBuilder,
  along: (u: number) => THREE.Vector3,
  across: THREE.Vector3,
  move: number,
  phase: number,
  paint: (u: number, edge: number) => THREE.Color
): void {
  const steps = [0, 0.1, 0.26, 0.42, 0.58, 0.74, 0.88, 1]
  const twist = Math.sin(phase) * 0.9
  const rows: THREE.Vector3[][] = steps.map((u, i) => {
    const centre = along(u)
    const next = along(Math.min(1, u + 0.05))
    const way = next.sub(along(Math.min(1, u + 0.05) - 0.05)).normalize()
    const side = across.clone().applyAxisAngle(way, twist * u + phase * 0.12)
    const face = new THREE.Vector3().crossVectors(way, side).normalize()
    const half = 0.012 + 0.098 * Math.sin(Math.min(1, u * 1.12 + 0.02) * Math.PI) ** 0.75
    const ruffle = (s: number) => Math.sin(i * 2.3 * s + phase * 3) * half * 0.42
    return [
      centre
        .clone()
        .addScaledVector(side, -half)
        .addScaledVector(face, half * 0.4 + ruffle(-1)),
      centre,
      centre
        .clone()
        .addScaledVector(side, half)
        .addScaledVector(face, half * 0.4 + ruffle(1)),
    ]
  })
  const normal = new THREE.Vector3()
  const [e1, e2] = [new THREE.Vector3(), new THREE.Vector3()]
  const ids = rows.map((row, i) =>
    row.map((p, k) => {
      const [a, b] = [rows[Math.max(0, i - 1)][k], rows[Math.min(rows.length - 1, i + 1)][k]]
      e1.subVectors(b, a)
      e2.subVectors(row[Math.min(2, k + 1)], row[Math.max(0, k - 1)])
      normal.crossVectors(e1, e2).normalize()
      // Always lit from the side the sun is on
      if (normal.y < 0) normal.negate()
      const u = steps[i]
      return mesh.corner(
        [p.x, p.y, p.z],
        [normal.x, normal.y + 0.25, normal.z],
        PLAIN,
        paint(u, k === 1 ? 0 : 1).clone(),
        move + u * 1.6 + (k === 1 ? 0 : 0.25 * u)
      )
    })
  )
  for (let i = 0; i < ids.length - 1; i++) {
    for (let k = 0; k < 2; k++) {
      mesh.tri(ids[i][k], ids[i][k + 1], ids[i + 1][k])
      mesh.tri(ids[i][k + 1], ids[i + 1][k + 1], ids[i + 1][k])
    }
  }
}

/** How tall a kelp plant is grown; the forest stretches it to reach for the surface. */
export const KELP_HEIGHT = 11

/** Giant kelp: ropes from the sea floor toward the light, hung with blades and little floats. */
export function buildKelp(rand: Rand, variant: number, far = false): THREE.BufferGeometry {
  const mesh = new MeshBuilder()
  const rope = new THREE.Color(0x6a6226)
  const blade = [new THREE.Color(0x4a5a22), new THREE.Color(0xa99a3e)] as const
  const float = new THREE.Color(0xb99c3e)
  const color = new THREE.Color()
  // Sway grows with height, gently at first; the shader moves a corner about 7 cm for each 1
  const sway = (y: number) => 14 * Math.max(0, y / KELP_HEIGHT) ** 1.6
  const ropes = 3 + (variant % 2)
  for (let k = 0; k < ropes; k++) {
    const a = (k / ropes) * TAU + rand()
    const height = KELP_HEIGHT * between(rand, 0.72, 1)
    const curl = rand() * TAU
    const drift = between(rand, 0.4, 1)
    const spine = (t: number) =>
      at(
        Math.cos(a) * (0.12 + 0.5 * t) + Math.sin(curl + t * 5) * drift * t,
        height * t - 0.1,
        Math.sin(a) * (0.12 + 0.5 * t) + Math.cos(curl + t * 4.2) * drift * t
      )
    const steps = far ? 5 : 11
    mesh.tube(
      Array.from({ length: steps + 1 }, (_, i) => spine(i / steps)),
      Array.from({ length: steps + 1 }, (_, i) => 0.036 * (1 - (i / steps) * 0.55)),
      far ? 3 : 4,
      (along) => ({ uv: PLAIN, color: rope, extra: Math.max(0.002, sway(height * along)) })
    )
    const blades = Math.round(height * (far ? 1.7 : 3.3))
    for (let b = 0; b < blades; b++) {
      const t = 0.1 + 0.9 * ((b + rand() * 0.7) / blades)
      const root = spine(Math.min(1, t))
      const out = b * 2.4 + rand()
      const length = between(rand, 0.95, 1.55) * (1.15 - 0.45 * t)
      const way = at(Math.cos(out), between(rand, 0.15, 0.6), Math.sin(out)).normalize()
      const across = at(-Math.sin(out), 0.25, Math.cos(out)).normalize()
      const move = sway(root.y)
      const p = (u: number) =>
        root
          .clone()
          .addScaledVector(way, length * u)
          .add(at(0, -0.42 * length * u * u, 0))
      if (far) {
        ribbon(
          mesh,
          [0, 0.45, 1].map(p),
          [0.02, 0.17, 0.01],
          across,
          (u) =>
            color
              .copy(blade[0])
              .lerp(blade[1], 0.25 + 0.6 * u * t + 0.15 * t)
              .clone(),
          (_p, u) => move + u * 1.6
        )
        continue
      }
      frond(mesh, p, across, move, rand() * TAU, (u, edge) =>
        color
          .copy(blade[0])
          .lerp(blade[1], 0.2 + 0.45 * u * t + 0.2 * t + 0.3 * edge)
          .multiplyScalar(0.8 + 0.35 * edge)
      )
      if (b % 3) continue
      mesh.tube(
        [p(0.02), p(0.07), p(0.13)],
        [0.012, 0.04, 0.014],
        5,
        () => ({ uv: PLAIN, color: float, extra: move }),
        true
      )
    }
  }
  return mesh.build()
}

/** A feathery quill that shines: the lamps of the deep. */
export function buildSeaPen(rand: Rand, variant: number, far = false): THREE.BufferGeometry {
  const mesh = new MeshBuilder()
  const glow = new THREE.Color(pick([0x3fe0d0, 0x7d8cff, 0xff8fb0], variant))
  const stem = glow.clone().lerp(new THREE.Color(0x203040), 0.72)
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + rand()
    const from = i === 0 ? 0 : between(rand, 0.25, 0.5)
    const height = between(rand, 0.7, 1.25)
    const [cx, cz] = [Math.cos(a) * from, Math.sin(a) * from]
    const lean = between(rand, 0.05, 0.22)
    const spine = (t: number) =>
      at(cx + Math.cos(a) * lean * t * t, height * t - 0.05, cz + Math.sin(a) * lean * t * t)
    mesh.tube([0, 0.25, 0.55, 0.85, 1].map(spine), [0.036, 0.045, 0.034, 0.02, 0.006], 6, () =>
      solid(stem, Surface.coral)
    )
    const barbs = far ? 7 : 15
    for (let b = 0; b < barbs; b++) {
      const t = 0.3 + 0.68 * (b / barbs)
      const root = spine(t)
      const length = 0.27 * Math.sin(Math.min(1, (t - 0.18) * 1.35) * Math.PI) + 0.03
      for (const side of [-1, 1]) {
        const way = at(-Math.sin(a) * side, 0.75, Math.cos(a) * side).normalize()
        const end = root.clone().addScaledVector(way, length)
        const mid = root
          .clone()
          .addScaledVector(way, length * 0.55)
          .add(at(0, 0.02, 0))
        if (far) {
          mesh.tube([mid, end], [0.02, 0.026], 3, () => solid(glow, Surface.glow))
          continue
        }
        mesh.tube(
          [root, mid, end],
          [0.012, 0.015, 0.02],
          4,
          (along) => solid(along > 0.6 ? glow : stem, along > 0.6 ? Surface.glow : Surface.coral),
          true
        )
      }
    }
  }
  return mesh.build()
}

/** Whips of pale coral, each knuckle a point of light. */
export function buildLanternCoral(rand: Rand, variant: number, far = false): THREE.BufferGeometry {
  const mesh = new MeshBuilder()
  const glow = new THREE.Color(pick([0x52b8ff, 0x9dff8a], variant))
  const bone = new THREE.Color(0x4a4f66)
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + rand() * 0.6
    const lean = between(rand, 0.15, 0.75)
    const height = between(rand, 0.7, 1.7)
    const spine = (t: number) =>
      at(
        Math.cos(a) * (0.08 + lean * t ** 1.5) + Math.sin(t * 7 + i) * 0.05 * t,
        height * t - 0.06,
        Math.sin(a) * (0.08 + lean * t ** 1.5)
      )
    mesh.tube(
      [0, 0.2, 0.4, 0.6, 0.8, 1].map(spine),
      [0.035, 0.028, 0.024, 0.02, 0.016, 0.01],
      5,
      () => solid(bone, Surface.coral)
    )
    for (let b = 0; b < 5; b++) {
      const t = 0.32 + 0.17 * b
      const p = spine(Math.min(1, t))
      const r = 0.03 + 0.012 * (b % 2)
      mesh.tube(
        (far ? [-0.9, 0, 0.9] : [-1, -0.75, 0, 0.75, 1]).map((u) => at(p.x, p.y + u * r, p.z)),
        far ? [0.006, r * 1.2, 0.006] : [0.004, r * 0.68, r, r * 0.68, 0.004],
        far ? 3 : 6,
        () => solid(glow, Surface.glow)
      )
    }
  }
  return mesh.build()
}

/** Pale pipes with red plumes, crowded round warm water. */
export function buildTubeWorms(rand: Rand): THREE.BufferGeometry {
  const mesh = new MeshBuilder()
  const pipe = new THREE.Color(0xcfc6b0)
  const dark = new THREE.Color(0x6d6455)
  const plume = new THREE.Color(0xd0322c)
  for (let i = 0; i < 22; i++) {
    const a = i * 2.39996
    const from = Math.sqrt(i / 22) * 0.55
    const height = between(rand, 0.5, 1.35) * (1.15 - from * 0.6)
    const lean = between(rand, 0, 0.35)
    const spine = (t: number) =>
      at(
        Math.cos(a) * (from + lean * t * t) + Math.sin(t * 5 + i) * 0.03,
        height * t - 0.06,
        Math.sin(a) * (from + lean * t * t)
      )
    mesh.tube([0, 0.35, 0.7, 1].map(spine), [0.034, 0.036, 0.034, 0.04], 6, (along) =>
      solid(along < 0.1 ? dark : pipe, Surface.coral)
    )
    const top = spine(1)
    mesh.tube(
      [0, 0.05, 0.13, 0.2].map((u) => at(top.x, top.y + u, top.z)),
      [0.024, 0.05, 0.042, 0.006],
      6,
      () => solid(plume, Surface.coral)
    )
  }
  return mesh.build()
}

/** A crooked stone chimney with heat in its throat. */
export function buildSmoker(rand: Rand): THREE.BufferGeometry {
  const mesh = new MeshBuilder()
  const rock = new THREE.Color(0x4a443f)
  const crust = new THREE.Color(0xa8773a)
  const fire = new THREE.Color(1.6, 0.5, 0.12)
  const color = new THREE.Color()
  for (let i = 0; i < 4; i++) {
    const a = i * 2.2 + rand()
    const from = i === 0 ? 0 : between(rand, 0.55, 1)
    const height = i === 0 ? between(rand, 3, 4) : between(rand, 0.9, 2)
    const wide = i === 0 ? 0.62 : 0.36
    const seed = rand() * 50
    const steps = 13
    const spine = (t: number) =>
      at(
        Math.cos(a) * from + fbm3(t * 2.4, seed, 1, 2) * 0.7 * t,
        height * t - 0.25,
        Math.sin(a) * from + fbm3(t * 2.4, seed, 9, 2) * 0.7 * t
      )
    const radius = (t: number) =>
      wide * (1 - 0.62 * t) * (1 + 0.38 * fbm3(t * 5, seed, 4, 3)) + (t > 0.95 ? 0.03 : 0)
    mesh.tube(
      Array.from({ length: steps + 1 }, (_, s) => spine(s / steps)),
      Array.from({ length: steps + 1 }, (_, s) => radius(s / steps)),
      10,
      (along) =>
        solid(
          color
            .copy(rock)
            .lerp(crust, along ** 3 * 0.8)
            .clone(),
          Surface.rock
        )
    )
    mesh.tube(
      [spine(1), spine(0.99), spine(0.93)],
      [radius(1), radius(1) * 0.6, radius(1) * 0.5],
      10,
      (along) => solid(along > 0.2 ? fire : crust, along > 0.2 ? Surface.glow : Surface.rock),
      true
    )
  }
  return mesh.build()
}

/** Five-armed stars, and a spiny ball or two. */
export function buildSeaStars(rand: Rand, variant: number): THREE.BufferGeometry {
  const mesh = new MeshBuilder()
  const star = new THREE.Color(pick([0xd4622f, 0x4f6fb8], variant))
  const pale = star.clone().lerp(new THREE.Color(0xffe9c8), 0.5)
  const color = new THREE.Color()
  const arms = 5
  const turn = rand() * TAU
  for (let k = 0; k < arms; k++) {
    const a = turn + (k / arms) * TAU
    const bend = (rand() - 0.5) * 0.7
    const p = (t: number) =>
      at(Math.cos(a + bend * t) * 0.24 * t, 0.034 - 0.022 * t, Math.sin(a + bend * t) * 0.24 * t)
    mesh.tube(
      [0, 0.35, 0.7, 1].map(p),
      [0.052, 0.045, 0.03, 0.008],
      7,
      (along, around) =>
        solid(
          color
            .copy(star)
            .lerp(pale, around < 0.5 ? 0.15 + 0.5 * along : 0.7)
            .clone(),
          Surface.coral
        ),
      true
    )
  }
  if (variant === 1) {
    const black = new THREE.Color(0x241a2c)
    for (let i = 0; i < 46; i++) {
      const y = 1 - (i / 46) * 1.15
      const r = Math.sqrt(Math.max(0, 1 - y * y))
      const a = i * 2.39996
      const way = at(Math.cos(a) * r, Math.max(-0.1, y), Math.sin(a) * r)
      const root = at(0.5, 0.08, 0.1).addScaledVector(way, 0.05)
      mesh.tube([root, root.clone().addScaledVector(way, 0.2)], [0.008, 0.001], 3, () =>
        solid(black, Surface.paint)
      )
    }
  }
  return mesh.build()
}

/** The bones of something enormous, half sunk in the sand. About 15 m long, along z. */
export function buildWhaleBones(rand: Rand): THREE.BufferGeometry {
  const mesh = new MeshBuilder()
  const bone = new THREE.Color(0xc9c1a6)
  const old = new THREE.Color(0x7f7f63)
  const color = new THREE.Color()
  const worn = (y: number) =>
    color
      .copy(old)
      .lerp(bone, Math.min(1, Math.max(0, y / 1.8)))
      .clone()
  const limb = (points: THREE.Vector3[], radii: number[], sides = 8) =>
    mesh.tube(
      points,
      radii,
      sides,
      (along) =>
        solid(
          worn(points[Math.min(points.length - 1, Math.round(along * (points.length - 1)))].y),
          Surface.rock
        ),
      true
    )
  const spineAt = (z: number) => at(Math.sin(z * 0.16) * 0.5, 0.45 + 0.4 * Math.cos(z * 0.2), z)
  // The backbone, one knuckle at a time
  for (let i = 0; i < 22; i++) {
    const z = -5.5 + i * 0.56
    const p = spineAt(z)
    const size = 0.34 * (1 - Math.max(0, i - 9) * 0.05)
    limb(
      [
        p.clone().add(at(0, 0, -0.2)),
        p.clone().add(at(0, 0, -0.12)),
        p.clone().add(at(0, 0, 0.12)),
        p.clone().add(at(0, 0, 0.2)),
      ],
      [size * 0.7, size, size, size * 0.7]
    )
    limb([p, p.clone().add(at((rand() - 0.5) * 0.2, size * 2.7, 0.1))], [size * 0.4, size * 0.2], 5)
    for (const side of [-1, 1]) {
      limb([p, p.clone().add(at(side * size * 2.4, 0.05, 0))], [size * 0.4, size * 0.16], 5)
    }
  }
  // Ribs: tall arches, some broken short
  for (let i = 0; i < 11; i++) {
    const z = -5 + i * 0.56
    const reach = 2.1 * Math.sin(((i + 2.5) / 14) * Math.PI)
    for (const side of [-1, 1]) {
      const whole = rand() < 0.8 ? 1 : between(rand, 0.4, 0.7)
      const root = spineAt(z)
      const points: THREE.Vector3[] = []
      const radii: number[] = []
      for (let s = 0; s <= 9; s++) {
        const u = (s / 9) * whole
        const a = u * 2.5
        points.push(
          at(
            root.x + side * Math.sin(a) * reach * 0.95,
            root.y + (1 - Math.cos(a)) * reach * 0.82 + 0.1 * u,
            root.z + u * u * 0.8 + (rand() - 0.5) * 0.02
          )
        )
        radii.push(0.17 * (1 - u * 0.6))
      }
      limb(points, radii, 7)
    }
  }
  // The skull: a long wedge with two great jawbones laid open in front of it
  const skull = new THREE.IcosahedronGeometry(1, 10)
  skull.deleteAttribute('uv')
  skull.deleteAttribute('normal')
  const head = mergeVertices(skull)
  skull.dispose()
  const pos = head.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    const front = Math.max(0, -z)
    const narrow = 1 - 0.72 * front
    const socket = Math.max(0, 1 - Math.hypot(Math.abs(x) - 0.82, y - 0.05, z - 0.35) / 0.42)
    const n = 1 + fbm3(x * 2, y * 2, z * 2, 3) * 0.14 - socket * 0.34
    pos.setXYZ(
      i,
      x * 1.05 * narrow * n,
      0.6 + y * 0.72 * (1 - 0.6 * front) * n - front * 0.2,
      -7 + z * (z < 0 ? 2.3 : 1.05) * n
    )
  }
  head.computeVertexNormals()
  mesh.add(head, (_x, y) => worn(y), Surface.rock)
  for (const side of [-1, 1]) {
    const points: THREE.Vector3[] = []
    for (let s = 0; s <= 10; s++) {
      const t = s / 10
      points.push(
        at(side * (1.15 + Math.sin(t * Math.PI) * 0.75 - t * 0.85), 0.32 - 0.12 * t, -6.2 - t * 4)
      )
    }
    limb(
      points,
      points.map((_, s) => 0.19 * (1 - (s / 10) * 0.55)),
      8
    )
  }
  return mesh.build()
}

/** A leaning palm with a mop of long feathered leaves. */
export function buildPalm(rand: Rand): THREE.BufferGeometry {
  const mesh = new MeshBuilder()
  const bark = new THREE.Color(0x9a8468)
  const ring = new THREE.Color(0x6e5a44)
  const leaf = [new THREE.Color(0x4d6b26), new THREE.Color(0x9fb84a)] as const
  const nut = new THREE.Color(0x6b4a26)
  const color = new THREE.Color()
  const height = between(rand, 4.4, 5.6)
  const way = rand() * TAU
  const lean = between(rand, 0.9, 1.8)
  const spine = (t: number) =>
    at(Math.cos(way) * lean * t ** 1.7, height * t - 0.1, Math.sin(way) * lean * t ** 1.7)
  const steps = 16
  mesh.tube(
    Array.from({ length: steps + 1 }, (_, i) => spine(i / steps)),
    Array.from({ length: steps + 1 }, (_, i) => 0.17 - 0.085 * (i / steps) + (i % 2) * 0.012),
    8,
    (along) => ({
      uv: PLAIN,
      color: Math.round(along * steps) % 2 ? bark : ring,
      extra: 0.002 + along * along * 0.5,
    })
  )
  const crown = spine(1)
  for (let i = 0; i < 4; i++) {
    const a = i * 1.7
    const p = crown.clone().add(at(Math.cos(a) * 0.13, -0.16, Math.sin(a) * 0.13))
    mesh.tube(
      [-1, -0.5, 0.5, 1].map((u) => p.clone().add(at(0, u * 0.11, 0))),
      [0.01, 0.1, 0.1, 0.01],
      7,
      () => ({ uv: PLAIN, color: nut, extra: 0.5 })
    )
  }
  const fronds = 13
  for (let f = 0; f < fronds; f++) {
    const a = (f / fronds) * TAU + rand() * 0.4
    const length = between(rand, 2, 2.7)
    const rise = between(rand, 0.1, 0.95)
    const [dx, dz] = [Math.cos(a), Math.sin(a)]
    // Two halves, folded down from the rib like a roof
    for (const side of [-1, 1]) {
      let before: number[] = []
      for (let s = 0; s <= 7; s++) {
        const t = s / 7
        const along = length * t * (1 - 0.18 * t)
        const rib = crown
          .clone()
          .add(at(dx * along, length * (rise * t - 0.95 * t * t), dz * along))
        const half = 0.5 * Math.sin(Math.min(1, t * 1.15 + 0.12) * Math.PI) ** 0.7 + 0.03
        color.copy(leaf[0]).lerp(leaf[1], 0.2 + 0.7 * t)
        const lit: V3 = [
          dx * (t - 0.4) * 0.6 - dz * side * 0.35,
          1,
          dz * (t - 0.4) * 0.6 + dx * side * 0.35,
        ]
        const row = [
          mesh.corner([rib.x, rib.y, rib.z], lit, atlasUv('fern', 0.5, t), color, 0.5 + t),
          mesh.corner(
            [rib.x - dz * half * side, rib.y - half * 0.55, rib.z + dx * half * side],
            lit,
            atlasUv('fern', 0.5 + side * 0.5, t),
            color,
            0.6 + t * 1.4
          ),
        ]
        if (s > 0) {
          mesh.tri(before[0], before[1], row[1])
          mesh.tri(before[0], row[1], row[0])
        }
        before = row
      }
    }
  }
  return mesh.build()
}
