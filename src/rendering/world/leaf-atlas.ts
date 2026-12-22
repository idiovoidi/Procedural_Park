import { TAU } from '@core/constants'
import { createRng } from '@systems/terrain/noise-utils'
import * as THREE from 'three'

const CELL = 256
const COLS = 3
const ROWS = 2

/** The pictures plants are cut from. `solid` is plain white, for stems, petals and caps. */
export type LeafCell = 'broad' | 'needle' | 'petal' | 'fern' | 'bark' | 'solid'
const CELL_AT: Record<LeafCell, [number, number]> = {
  broad: [0, 0],
  needle: [1, 0],
  petal: [2, 0],
  fern: [0, 1],
  bark: [1, 1],
  solid: [2, 1],
}

/** Where a point (0..1 each way) of a cell lies in the whole picture. */
export function atlasUv(cell: LeafCell, u: number, v: number): [number, number] {
  const [col, row] = CELL_AT[cell]
  const inset = 2.5 / CELL
  const at = (t: number) => inset + Math.max(0, Math.min(1, t)) * (1 - inset * 2)
  return [(col + at(u)) / COLS, (row + at(v)) / ROWS]
}

class Painter {
  readonly data = new Uint8Array(CELL * COLS * CELL * ROWS * 4)

  private put(cell: LeafCell, i: number, j: number, tone: number, solid: boolean): void {
    if (i < 0 || j < 0 || i >= CELL || j >= CELL) return
    const [col, row] = CELL_AT[cell]
    const o = ((row * CELL + j) * CELL * COLS + col * CELL + i) * 4
    const v = Math.max(0, Math.min(255, Math.round(tone * 255)))
    this.data[o] = v
    this.data[o + 1] = v
    this.data[o + 2] = v
    this.data[o + 3] = solid ? 255 : 0
  }

  fill(cell: LeafCell, tone: (u: number, v: number) => number, solid: boolean): void {
    for (let j = 0; j < CELL; j++) {
      for (let i = 0; i < CELL; i++) this.put(cell, i, j, tone(i / CELL, j / CELL), solid)
    }
  }

  /**
   * One leaf, from its stalk at (x, y) pointing along `angle`. `belly` is where it is widest
   * (0 stalk, 1 tip). All sizes are shares of the cell.
   */
  leaf(
    cell: LeafCell,
    x: number,
    y: number,
    angle: number,
    length: number,
    width: number,
    tone: number,
    belly = 0.42
  ): void {
    const c = Math.cos(angle)
    const s = Math.sin(angle)
    const cx = (x + (c * length) / 2) * CELL
    const cy = (y + (s * length) / 2) * CELL
    const reach = Math.ceil((length / 2 + width) * CELL) + 1
    for (let j = Math.floor(cy - reach); j <= cy + reach; j++) {
      for (let i = Math.floor(cx - reach); i <= cx + reach; i++) {
        const dx = (i + 0.5) / CELL - x
        const dy = (j + 0.5) / CELL - y
        const along = (dx * c + dy * s) / length
        if (along < 0 || along > 1) continue
        const across = (-dx * s + dy * c) / (width / 2)
        const t = along < belly ? along / belly : (1 - along) / (1 - belly)
        const edge = Math.sqrt(Math.max(0, t * (2 - t)))
        if (Math.abs(across) > edge) continue
        // One half catches more light, and a pale rib runs down the middle
        const rib = Math.abs(across) < 0.09 ? 0.12 : 0
        this.put(cell, i, j, tone + rib + across * 0.07 - (1 - along) * 0.1, true)
      }
    }
  }
}

let shared: THREE.DataTexture | null = null

/** Every plant's leaves, drawn once in code: no picture files to download. */
export function leafAtlas(): THREE.DataTexture {
  if (shared) return shared
  const rand = createRng(4242)
  const p = new Painter()
  const between = (a: number, b: number) => a + rand() * (b - a)

  p.fill('broad', () => 0.55, false)
  for (let i = 0; i < 95; i++) {
    const angle = rand() * TAU
    const from = Math.sqrt(rand()) * 0.33
    const tone = 0.42 + (i / 95) * 0.4 + between(-0.06, 0.06)
    p.leaf(
      'broad',
      0.5 + Math.cos(angle) * from,
      0.5 + Math.sin(angle) * from,
      angle + between(-0.9, 0.9),
      between(0.11, 0.16),
      between(0.06, 0.085),
      tone
    )
  }

  // A conifer spray: the branch runs up the middle, twigs sweep forward, needles line them
  p.fill('needle', () => 0.5, false)
  p.leaf('needle', 0.5, 0, Math.PI / 2, 0.98, 0.022, 0.32, 0.1)
  for (let k = 0; k < 15; k++) {
    const y = 0.03 + (k / 15) * 0.85
    for (const side of [-1, 1]) {
      const length = (0.47 - 0.3 * (k / 15)) * between(0.85, 1.05)
      const angle = Math.PI / 2 - side * between(0.85, 1.05)
      const needles = Math.round(length * 85)
      for (let n = 0; n < needles; n++) {
        const t = n / needles
        const bx = 0.5 + Math.cos(angle) * length * t
        const by = y + Math.sin(angle) * length * t
        const lean = angle + (n % 2 ? 1 : -1) * between(0.35, 0.75)
        p.leaf(
          'needle',
          bx,
          by,
          lean,
          between(0.045, 0.065),
          0.011,
          0.42 + t * 0.35 + between(-0.08, 0.08)
        )
      }
    }
  }

  p.fill('petal', () => 0.8, false)
  for (let i = 0; i < 70; i++) {
    const angle = rand() * TAU
    const from = Math.sqrt(rand()) * 0.4
    const x = 0.5 + Math.cos(angle) * from
    const y = 0.5 + Math.sin(angle) * from
    const size = between(0.035, 0.05)
    const turn = rand() * TAU
    for (let k = 0; k < 5; k++) {
      p.leaf('petal', x, y, turn + (k / 5) * TAU, size, size * 0.85, between(0.72, 0.95), 0.6)
    }
  }

  // A fern frond: leaflets in pairs, longest a third of the way up
  p.fill('fern', () => 0.5, false)
  p.leaf('fern', 0.5, 0, Math.PI / 2, 1, 0.02, 0.4, 0.1)
  for (let k = 0; k < 24; k++) {
    const t = k / 24
    const length = 0.46 * Math.sin(Math.min(1, t * 2.4 + 0.22) * (Math.PI / 2)) * (1 - t) ** 0.65
    for (const side of [-1, 1]) {
      const angle = Math.PI / 2 - side * (1.25 - t * 0.5)
      p.leaf('fern', 0.5, 0.04 + t * 0.92, angle, length + 0.02, 0.042, 0.5 + t * 0.25, 0.3)
    }
  }

  // Bark: long broken ridges, the same at top and bottom edge once mirrored
  const ridge = Array.from({ length: 22 }, (_, i) => ({
    at: (i + rand() * 0.8) / 22,
    wave: rand() * TAU,
    deep: between(0.5, 1),
  }))
  p.fill(
    'bark',
    (u, v) => {
      let dark = 0
      for (const r of ridge) {
        const wander = Math.sin(v * 9 + r.wave) * 0.012 + Math.sin(v * 23 + r.wave * 3) * 0.005
        let d = Math.abs(u - r.at - wander)
        d = Math.min(d, 1 - d)
        dark = Math.max(
          dark,
          r.deep * Math.exp(-((d / 0.011) ** 2)) * (0.6 + 0.4 * Math.sin(v * 31 + r.wave))
        )
      }
      return 0.78 - dark * 0.5 + (rand() - 0.5) * 0.1
    },
    true
  )
  p.fill('solid', () => 1, true)

  shared = new THREE.DataTexture(p.data, CELL * COLS, CELL * ROWS, THREE.RGBAFormat)
  shared.minFilter = THREE.LinearMipmapLinearFilter
  shared.magFilter = THREE.LinearFilter
  shared.generateMipmaps = true
  shared.anisotropy = 4
  shared.needsUpdate = true
  return shared
}
