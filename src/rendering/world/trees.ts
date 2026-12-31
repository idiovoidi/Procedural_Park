import { TAU } from '@core/constants'
import * as THREE from 'three'
import { atlasUv, type LeafCell } from './leaf-atlas'
import { MeshBuilder, type V3 } from './mesh-builder'

/**
 * Trees grown the way the creatures are: a trunk that flares into its roots and tapers through
 * limbs and twigs, carrying clumps of leaves. A whole tree is one mesh, so a wood of them is one
 * draw per kind.
 */

type Rand = () => number
export type TreeKind =
  | 'pine'
  | 'snow-pine'
  | 'oak'
  | 'birch'
  | 'blossom'
  | 'dead'
  | 'charred'
  | 'willow'
  | 'acacia'
type Conifer = 'pine' | 'snow-pine'

interface CrownStyle {
  height: [number, number]
  trunk: number
  limbs: number
  /** Crown radius as a share of the height. */
  spread: number
  /** Where the crown starts, as a share of the height. */
  from: number
  clumps: number
  cards: number
  card: number
  leaf: LeafCell
  /** Leaf colour, sRGB: deep in the crown, and out in the light. */
  shade: number
  light: number
  bark: number
}

const STYLES: Record<Exclude<TreeKind, Conifer>, CrownStyle> = {
  oak: {
    height: [6.2, 8.8],
    trunk: 0.34,
    limbs: 6,
    spread: 0.46,
    from: 0.34,
    clumps: 17,
    cards: 8,
    card: 1.65,
    leaf: 'broad',
    shade: 0x35501f,
    light: 0x8aa446,
    bark: 0x6b5a48,
  },
  birch: {
    height: [6.4, 8.6],
    trunk: 0.15,
    limbs: 8,
    spread: 0.25,
    from: 0.32,
    clumps: 23,
    cards: 5,
    card: 1.05,
    leaf: 'broad',
    shade: 0x64792c,
    light: 0xb9bf55,
    bark: 0xd8d4c8,
  },
  blossom: {
    height: [4.4, 5.8],
    trunk: 0.21,
    limbs: 6,
    spread: 0.52,
    from: 0.36,
    clumps: 15,
    cards: 9,
    card: 1.08,
    leaf: 'petal',
    shade: 0xb06a86,
    light: 0xf7cbd6,
    bark: 0x54423a,
  },
  willow: {
    height: [6, 7.6],
    trunk: 0.36,
    limbs: 7,
    spread: 0.55,
    from: 0.42,
    clumps: 15,
    cards: 4,
    card: 1.3,
    leaf: 'broad',
    shade: 0x5e7430,
    light: 0xa9b660,
    bark: 0x6a5d4c,
  },
  acacia: {
    height: [5.4, 7.4],
    trunk: 0.22,
    limbs: 7,
    spread: 0.62,
    from: 0.72,
    clumps: 22,
    cards: 7,
    card: 1.15,
    leaf: 'broad',
    shade: 0x5a6a2a,
    light: 0xa9a94a,
    bark: 0x7a6350,
  },
  dead: {
    height: [3.6, 5.6],
    trunk: 0.24,
    limbs: 7,
    spread: 0.36,
    from: 0.32,
    clumps: 0,
    cards: 0,
    card: 0,
    leaf: 'broad',
    shade: 0,
    light: 0,
    bark: 0x7d756a,
  },
  charred: {
    height: [4.2, 7],
    trunk: 0.3,
    limbs: 6,
    spread: 0.3,
    from: 0.36,
    clumps: 0,
    cards: 0,
    card: 0,
    leaf: 'broad',
    shade: 0,
    light: 0,
    bark: 0x37302f,
  },
}

const span = (rand: Rand, [a, b]: [number, number]) => a + rand() * (b - a)
const v3 = (v: THREE.Vector3): V3 => [v.x, v.y, v.z]

/** A limb of wood wearing the bark picture, darker toward its root. */
function wood(
  mesh: MeshBuilder,
  points: THREE.Vector3[],
  radii: number[],
  sides: number,
  bark: THREE.Color,
  dark = 0.7
): void {
  const tone = new THREE.Color()
  mesh.tube(points, radii, sides, (along, around, length) => {
    // Up and back down the picture, so it never shows a join
    const up = (length * 0.45) % 2
    return {
      uv: atlasUv('bark', around, up > 1 ? 2 - up : up),
      color: tone.copy(bark).multiplyScalar(dark + (1 - dark) * along),
      extra: 0,
    }
  })
}

const _right = new THREE.Vector3()
const _up = new THREE.Vector3()

/** One leaf card: a square cut-out facing `out`, lit as part of the round crown. */
function leafCard(
  mesh: MeshBuilder,
  at: THREE.Vector3,
  out: THREE.Vector3,
  roll: number,
  size: number,
  lit: V3,
  color: THREE.Color,
  leaf: LeafCell,
  sway: number,
  long = 1
): void {
  _right.set(out.z, 0, -out.x)
  if (_right.lengthSq() < 1e-4) _right.set(1, 0, 0)
  _right.normalize().applyAxisAngle(out, roll)
  _up.crossVectors(out, _right)
  const half = size / 2
  const corner = (sx: number, sy: number) =>
    mesh.corner(
      [
        at.x + _right.x * sx * half + _up.x * sy * half * long,
        at.y + _right.y * sx * half + _up.y * sy * half * long,
        at.z + _right.z * sx * half + _up.z * sy * half * long,
      ],
      lit,
      atlasUv(leaf, (sx + 1) / 2, (sy + 1) / 2),
      color,
      sway
    )
  const a = corner(-1, -1)
  const b = corner(1, -1)
  const c = corner(1, 1)
  const d = corner(-1, 1)
  mesh.tri(a, b, c)
  mesh.tri(a, c, d)
}

function buildCrownTree(rand: Rand, kind: Exclude<TreeKind, Conifer>): THREE.BufferGeometry {
  const style = STYLES[kind]
  const mesh = new MeshBuilder()
  const height = span(rand, style.height)
  const bark = new THREE.Color(style.bark)
  const crownFrom = height * style.from
  const spread = height * style.spread
  const middle = new THREE.Vector3(0, (crownFrom + height) / 2, 0)

  // The trunk wanders a little on its way up and flares where it meets the ground
  const bend = rand() * TAU
  const wander = (0.03 + rand() * 0.05) * height
  const trunkTop = kind === 'birch' || style.clumps === 0 ? height * 0.95 : height * 0.72
  const at = (t: number) =>
    new THREE.Vector3(
      Math.cos(bend) * wander * Math.sin(t * 2.6),
      -0.35 + (trunkTop + 0.35) * t,
      Math.sin(bend) * wander * Math.sin(t * 2.2)
    )
  const steps = [0, 0.06, 0.16, 0.4, 0.7, 1]
  wood(
    mesh,
    steps.map(at),
    steps.map((t) => style.trunk * (1.85 * Math.exp(-t * 16) + 1 - t * 0.78)),
    8,
    bark
  )
  if (kind !== 'birch') {
    // A few roots reach out over the ground
    for (let i = 0; i < 4; i++) {
      const angle = (i / 4) * TAU + rand()
      const reach = style.trunk * (2.6 + rand() * 1.4)
      const root = (d: number, y: number) =>
        new THREE.Vector3(Math.cos(angle) * d, y, Math.sin(angle) * d)
      wood(
        mesh,
        [root(style.trunk * 0.5, 0.42), root(style.trunk * 1.5, 0.12), root(reach, -0.14)],
        [style.trunk * 0.5, style.trunk * 0.36, style.trunk * 0.12],
        5,
        bark,
        0.75
      )
    }
  }

  const tips: THREE.Vector3[] = []
  for (let i = 0; i < style.limbs; i++) {
    const t = i / style.limbs
    const start = at(
      Math.min(0.97, (crownFrom / trunkTop) * 0.92 + t * (1 - (crownFrom / trunkTop) * 0.92))
    )
    const angle = i * 2.4 + rand() * 0.8
    const rise = 0.25 + t * 0.9
    const reach = spread * (0.95 - t * 0.35) * (0.8 + rand() * 0.3)
    const out = new THREE.Vector3(Math.cos(angle), rise, Math.sin(angle)).normalize()
    const elbow = start.clone().addScaledVector(out, reach * 0.5)
    elbow.y -= reach * 0.05
    const end = elbow.clone().addScaledVector(out, reach * 0.5)
    end.y += reach * 0.2
    const thick = style.trunk * (0.46 - t * 0.16)
    wood(mesh, [start, elbow, end], [thick, thick * 0.6, thick * 0.18], 5, bark, 0.8)
    tips.push(end)
    const twigs = style.clumps === 0 ? 3 : 2
    for (let k = 0; k < twigs; k++) {
      const side = new THREE.Vector3(rand() - 0.5, rand() * 0.7, rand() - 0.5)
        .addScaledVector(out, 0.55)
        .normalize()
      const tip = elbow.clone().addScaledVector(side, reach * (0.42 + rand() * 0.25))
      wood(mesh, [elbow, tip], [thick * 0.45, thick * 0.08], 4, bark, 0.85)
      tips.push(tip)
    }
  }
  if (style.clumps === 0) return mesh.build()

  // Clumps of leaves round the twig ends, then more to fill the crown out
  const shade = new THREE.Color(style.shade)
  const light = new THREE.Color(style.light)
  const color = new THREE.Color()
  const out = new THREE.Vector3()
  const spot = new THREE.Vector3()
  for (let i = 0; i < style.clumps; i++) {
    // From the top down, so it is the low twigs that go bare
    const centre = tips[tips.length - 1 - (i % tips.length)].clone()
    if (i >= tips.length) {
      centre.lerp(middle, 0.35)
      centre.y += height * 0.1 * rand()
    }
    const radius = spread * (0.3 + rand() * 0.14)
    for (let c = 0; c < style.cards; c++) {
      const turn = rand() * TAU
      const tilt = rand() * 1.7 - 0.55
      out.set(Math.cos(turn) * Math.cos(tilt), Math.sin(tilt), Math.sin(turn) * Math.cos(tilt))
      spot.copy(centre).addScaledVector(out, radius * (0.45 + rand() * 0.65))
      // A table of leaves held flat to the sun
      if (kind === 'acacia') spot.y = height * 0.93 + (spot.y - height * 0.93) * 0.2
      const from = spot.clone().sub(middle)
      const edge = Math.min(1, from.length() / (spread * 1.15))
      const high = (spot.y - crownFrom) / (height - crownFrom)
      const lit = from.normalize().addScaledVector(out, 0.75)
      lit.y += 0.35
      lit.normalize()
      const glow = Math.max(
        0,
        Math.min(1, edge * 0.55 + high * 0.55 - 0.18 + (rand() - 0.5) * 0.24)
      )
      color.copy(shade).lerp(light, glow)
      const size = style.card * (0.8 + rand() * 0.45)
      const sway = 0.5 + edge
      if (kind === 'willow') {
        // Curtains of leaves hang from the outer crown
        const drop = 1.3 + rand() * 1.6
        const face = new THREE.Vector3(out.x + rand() * 0.6, 0.05, out.z + rand() * 0.6).normalize()
        const low = spot.clone()
        low.y = Math.max(drop * size * 0.5 + 0.35, low.y - drop * 0.45)
        leafCard(mesh, low, face, 0, size * 0.85, v3(lit), color, 'fern', sway * 1.6, drop)
      }
      const face = out.clone().lerp(new THREE.Vector3(rand() - 0.5, rand(), rand() - 0.5), 0.45)
      leafCard(mesh, spot, face.normalize(), rand() * TAU, size, v3(lit), color, style.leaf, sway)
    }
  }
  return mesh.build()
}

/**
 * A conifer: a straight trunk hung with drooping sprays, longest at the bottom. `snowy` ones carry
 * a load of snow out along every branch.
 */
export function buildPine(rand: Rand, snowy = false): THREE.BufferGeometry {
  const mesh = new MeshBuilder()
  const height = 7.5 + rand() * 4.5
  const bark = new THREE.Color(0x5a4636)
  const thick = height * 0.026
  const top = new THREE.Vector3((rand() - 0.5) * 0.3, height, (rand() - 0.5) * 0.3)
  const steps = [0, 0.05, 0.3, 0.7, 1]
  wood(
    mesh,
    steps.map((t) => new THREE.Vector3(top.x * t * t, -0.35 + (height + 0.3) * t, top.z * t * t)),
    steps.map((t) => thick * (1.4 * Math.exp(-t * 20) + 1 - t * 0.93)),
    7,
    bark
  )

  const shade = new THREE.Color(0x1f3a24)
  const light = new THREE.Color(0x5d8046)
  const snow = new THREE.Color(1.25, 1.32, 1.42)
  const color = new THREE.Color()
  const rings = 13
  const lean = 0.85 + rand() * 0.25
  for (let r = 0; r < rings; r++) {
    const t = r / (rings - 1)
    const y = height * (0.13 + 0.85 * t ** 0.92)
    const reach = height * 0.27 * lean * (1 - t) ** 0.8 + 0.28
    const count = Math.round(7 - t * 3)
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * TAU + r * 1.1 + rand() * 0.5
      const length = reach * (0.82 + rand() * 0.34)
      const droop = 0.12 + (1 - t) * 0.32 + rand() * 0.1
      const dx = Math.cos(angle)
      const dz = Math.sin(angle)
      const half = length * 0.4 + 0.12
      const roll = (rand() - 0.5) * 0.7
      // Three stations along the spray: it rises a touch, then hangs
      const rows = [0, 0.5, 1].map((s) => {
        const px = top.x * t * t + dx * length * s
        const pz = top.z * t * t + dz * length * s
        // Laden branches lie on the snow under them instead of reaching into it
        const py = Math.max(snowy ? 0.05 : -9, y + length * (0.12 * s - droop * s * s * 1.25))
        const w = half
        return [-1, 1].map((side) => {
          const tone = Math.min(1, 0.08 + s * 0.62 + t * 0.25 + rand() * 0.14)
          color.copy(shade).lerp(light, tone)
          if (snowy) color.lerp(snow, Math.min(1, 0.06 + s * s * 0.95 + rand() * 0.22))
          return mesh.corner(
            [px - dz * w * side, py + roll * w * side - Math.abs(w) * 0.16, pz + dx * w * side],
            v3(new THREE.Vector3(dx * 0.75, 0.75, dz * 0.75).normalize()),
            atlasUv('needle', (side + 1) / 2, s),
            color,
            0.15 + s * 0.8
          )
        })
      })
      for (let k = 0; k < 2; k++) {
        mesh.tri(rows[k][0], rows[k][1], rows[k + 1][1])
        mesh.tri(rows[k][0], rows[k + 1][1], rows[k + 1][0])
      }
    }
  }
  // The leader: two crossed upright sprays
  for (let i = 0; i < 2; i++) {
    const face = new THREE.Vector3(Math.cos(i * 1.57), 0, Math.sin(i * 1.57))
    const at = new THREE.Vector3(top.x, height + 0.15, top.z)
    leafCard(mesh, at, face, 0, 0.7, [0, 1, 0], snowy ? snow : light, 'needle', 0.8, 1.6)
  }
  return mesh.build()
}

export function buildTree(rand: Rand, kind: TreeKind): THREE.BufferGeometry {
  if (kind === 'pine' || kind === 'snow-pine') return buildPine(rand, kind === 'snow-pine')
  return buildCrownTree(rand, kind)
}

/** A round shrub: leaf cards over a hidden dome, right down to the ground. */
export function buildBush(
  rand: Rand,
  tint: THREE.ColorRepresentation = 0x6f8f3a,
  dark = 0x2f4a1e
): THREE.BufferGeometry {
  const mesh = new MeshBuilder()
  const shade = new THREE.Color(dark)
  const light = new THREE.Color(tint)
  const color = new THREE.Color()
  const out = new THREE.Vector3()
  const radius = 0.55 + rand() * 0.2
  for (let i = 0; i < 22; i++) {
    const turn = i * 2.4 + rand() * 0.5
    const tilt = (i / 22) * 1.45
    out.set(Math.cos(turn) * Math.cos(tilt), Math.sin(tilt), Math.sin(turn) * Math.cos(tilt))
    const at = out.clone().multiplyScalar(radius * (0.7 + rand() * 0.35))
    at.y = at.y * 0.95 + 0.16
    color.copy(shade).lerp(light, Math.min(1, 0.15 + out.y * 0.75 + rand() * 0.25))
    const lit = out.clone()
    lit.y += 0.5
    const face = out.clone().lerp(new THREE.Vector3(rand() - 0.5, rand(), rand() - 0.5), 0.35)
    leafCard(
      mesh,
      at,
      face.normalize(),
      rand() * TAU,
      0.8,
      v3(lit.normalize()),
      color,
      'broad',
      0.35
    )
  }
  return mesh.build()
}
