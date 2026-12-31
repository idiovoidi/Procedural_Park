/**
 * What is sculpted into a creature's skin. The body's distance field gives a smooth outline;
 * relief is a second field taken away from it, so scales, feathers, tufts of fur, folds and
 * cut-stone faces are part of the surface itself and show against the sky.
 *
 * Armour and insect shells are the same idea as a layer: a patch of the body where the field is
 * pushed out by the shell's thickness, with its own plates, grooves, ribs and rim. It is grown
 * from whatever body is under it, so it always fits and bends with it.
 *
 * Everything here answers one question: at this spot of resting skin, how far out does the
 * surface sit, and how is it coloured? sculpt.ts asks it for every corner of the mesh.
 */

import { clamp, mix, smoothstep, type V3 } from './vec'

/** A spot on the smooth skin, with where it is on the body. */
export type Place = {
  x: number
  y: number
  z: number
  nx: number
  ny: number
  nz: number
  /** 0 on the trunk, 1 at the end of a limb. */
  far: number
  /** 1 on the face. */
  face: number
  /** 1 deep in a crease. */
  fold: number
  /** Along the spine from its rear end, around it from the top (0) to the belly, and away from it. */
  along: number
  around: number
  out: number
  /** Which way is up from the spine there, in the plane down the middle of the body. */
  upY: number
  upZ: number
}

/** What the relief does at a spot. */
export type Mark = {
  /** How far out the surface sits. */
  height: number
  /** 0 in the open, 1 at the bottom of a groove. */
  hollow: number
  /** How much of the spot is shell rather than skin. */
  shell: number
  /** Brightness of this plate or scale against its neighbours. */
  tone: number
  /** Counts the fine lines across a plate or along a wing case, which the shader draws. */
  line: number
  lines: number
  /** How far the spot leans toward the tail, for plates that overhang the next. */
  lean: number
}

/** How one patch of shell is built. Lengths are for a medium creature. */
export type ShellPatch = {
  /** Where it starts and ends along the spine. */
  from: number
  to: number
  /** How far down the sides it reaches, in radians from the top, at `t` from rear to front. */
  cover: (t: number) => number
  thick: number
  /** Extra swell in the middle of the patch, as a tortoise's back has. */
  dome: number
  /** Length of each band of plates; 0 for one piece. */
  band: number
  /** Plates side by side in a band; 0 for unbroken hoops. */
  across: number
  /** Six-sided plates that interlock, instead of rows of oblongs. */
  hex: boolean
  /** How far each band's rear edge stands over the next. */
  lap: number
  /** Height of the ridge down each plate. */
  keel: number
  /** Depth and width of the grooves between plates. */
  groove: number
  /** Growth rings on each plate. */
  rings: number
  /** Fine ribs running along the patch, as on a beetle's wing cases. */
  ribs: number
  /** A split down the middle of the back. */
  seam: boolean
  /** Raised bead along the edge. */
  rim: number
}

export type SkinRelief = 'scales' | 'fur' | 'feathers' | 'hide' | 'pleats' | 'flow' | 'cut' | 'none'

export type ReliefPlan = {
  skin: SkinRelief
  shells: readonly ShellPatch[]
  /** The middle line of the body, rear to front, that shells and rows follow. */
  spine: readonly V3[]
  /** Moves the pattern, so no two creatures share it. */
  seed: number
}

const _cell = { near: 0, next: 0, id: 0, dx: 0, dy: 0, dz: 0 }

/** A whole-number hash, the same on every machine. */
function hash(x: number, y: number, z: number, w: number): number {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(z, 0x1b873593) ^ w
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return (h ^ (h >>> 16)) >>> 0
}

/** Nearest and second nearest of a scatter of points, left in `_cell`. */
function cells(x: number, y: number, z: number, seed: number): void {
  const bx = Math.floor(x - 0.5)
  const by = Math.floor(y - 0.5)
  const bz = Math.floor(z - 0.5)
  let near = 99
  let next = 99
  for (let i = 0; i < 8; i++) {
    const cx = bx + (i & 1)
    const cy = by + ((i >> 1) & 1)
    const cz = bz + (i >> 2)
    const h = hash(cx, cy, cz, seed)
    const dx = x - cx - 0.22 - 0.56 * ((h & 1023) / 1023)
    const dy = y - cy - 0.22 - 0.56 * (((h >>> 10) & 1023) / 1023)
    const dz = z - cz - 0.22 - 0.56 * (((h >>> 20) & 1023) / 1023)
    const d = dx * dx + dy * dy + dz * dz
    if (d < near) {
      next = near
      near = d
      _cell.id = h
      _cell.dx = dx
      _cell.dy = dy
      _cell.dz = dz
    } else if (d < next) next = d
  }
  _cell.near = Math.sqrt(near)
  _cell.next = Math.sqrt(next)
}

/** Soft noise, 0 to 1. */
function noise(x: number, y: number, z: number, seed: number): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const iz = Math.floor(z)
  const fx = x - ix
  const fy = y - iy
  const fz = z - iz
  const u = fx * fx * (3 - 2 * fx)
  const v = fy * fy * (3 - 2 * fy)
  const w = fz * fz * (3 - 2 * fz)
  const at = (i: number, j: number, k: number) => hash(ix + i, iy + j, iz + k, seed) / 4294967295
  const low = mix(mix(at(0, 0, 0), at(1, 0, 0), u), mix(at(0, 1, 0), at(1, 1, 0), u), v)
  const high = mix(mix(at(0, 0, 1), at(1, 0, 1), u), mix(at(0, 1, 1), at(1, 1, 1), u), v)
  return mix(low, high, w)
}


const PI = Math.PI

const SCALE_X = 20
const SCALE_Z = 16

/** Edges this long show each kind of skin; the shader's own fine grain takes over below that. */
const SKIN_EDGE: Record<SkinRelief, number> = {
  scales: 0.028,
  fur: 0.028,
  feathers: 0.024,
  hide: 0.026,
  pleats: 0.026,
  flow: 0.04,
  cut: 0.03,
  none: Infinity,
}
export const SHELL_EDGE = 0.026
/** Past a shell's rim, how far the mesh stays fine. */
const RIM_ROOM = 0.03
/** Shadow in the joints between plates: only corners right on an edge take it. */
const EDGE_SHADE = 0.005

export class Relief {
  private readonly plan: ReliefPlan
  private readonly starts: number[] = []
  readonly length: number

  constructor(plan: ReliefPlan) {
    this.plan = plan
    let total = 0
    const { spine } = plan
    for (let i = 0; i < spine.length; i++) {
      this.starts.push(total)
      if (i + 1 < spine.length)
        total += Math.hypot(spine[i + 1][1] - spine[i][1], spine[i + 1][2] - spine[i][2])
    }
    this.length = total
  }

  /** Work out where on the body a place is. Its `x`, `y` and `z` must be set. */
  locate(at: Place): void {
    const { spine } = this.plan
    let best = Infinity
    for (let i = 0; i + 1 < spine.length; i++) {
      const [, ay, az] = spine[i]
      const dy = spine[i + 1][1] - ay
      const dz = spine[i + 1][2] - az
      const long = this.starts[i + 1] - this.starts[i]
      if (long <= 0) continue
      const fy = dy / long
      const fz = dz / long
      const py = at.y - ay
      const pz = at.z - az
      let t = py * fy + pz * fz
      // The ends of the line carry on past the first and last points
      if (t < 0 && i > 0) t = 0
      else if (t > long && i + 2 < spine.length) t = long
      const up = py * fz - pz * fy
      const off = (py - fy * t) ** 2 + (pz - fz * t) ** 2
      if (off < best) {
        best = off
        at.along = this.starts[i] + t
        at.around = Math.atan2(at.x, up)
        at.out = Math.hypot(at.x, up)
        at.upY = fz
        at.upZ = -fy
      }
    }
  }

  /** How long triangle edges may be here and still show what is sculpted. */
  detail(at: Place): number {
    for (const patch of this.plan.shells) {
      if (this.inside(patch, at) > -RIM_ROOM) return SHELL_EDGE
    }
    // Faces are finely meshed already, and hands and feet carry little
    if (at.far > 0.85) return Infinity
    return SKIN_EDGE[this.plan.skin] * (1 + 0.5 * at.far)
  }

  /** How far inside a shell's edge a place is; negative outside. */
  private inside(patch: ShellPatch, at: Place): number {
    // Shells lie on the trunk: legs, tails and faces come out from under them
    if (at.far > 0.4 || at.face > 0.35) return -1
    const long = patch.to - patch.from
    const t = (at.along - patch.from) / long
    const ends = Math.min(at.along - patch.from, patch.to - at.along)
    const side = (patch.cover(clamp(t)) - Math.abs(at.around)) * at.out
    return Math.min(ends, side, (0.3 - at.far) * 0.25)
  }

  /** A number for the plate a place is on, 0 for bare skin: the mesh is cut where it changes. */
  plate(at: Place): number {
    const { shells } = this.plan
    for (let i = shells.length - 1; i >= 0; i--) {
      const patch = shells[i]
      if (this.inside(patch, at) <= 0) continue
      if (patch.band > 0) {
        tile(patch, at)
        return ((i + 1) << 16) | ((_tile.row + 8) << 8) | (_tile.col + 32)
      }
      return ((i + 1) << 16) | (patch.seam && at.around < 0 ? 1 : 0)
    }
    return 0
  }

  /** Plates that share a level join up at their edges; the rest are set apart by a step. */
  level(plate: number): number {
    const patch = this.plan.shells[(plate >> 16) - 1]
    if (!patch) return 0
    return patch.lap > 0 ? plate >> 8 : (plate >> 16) << 8
  }

  /** The relief at a place. */
  mark(at: Place, out: Mark): void {
    const { shells } = this.plan
    let under = 0
    for (let i = shells.length - 1; i >= 0; i--) {
      const room = this.inside(shells[i], at)
      if (room > 0) {
        this.shell(shells[i], at, room, out)
        return
      }
      under = Math.max(under, smoothstep(-0.03, 0, room))
    }
    this.skin(at, out)
    // Skin goes dark where it runs in under a shell
    out.hollow = Math.max(out.hollow, 0.75 * under)
  }

  private shell(patch: ShellPatch, at: Place, room: number, out: Mark): void {
    const { seed } = this.plan
    out.line = 0
    out.lines = 0
    const long = patch.to - patch.from
    const t = clamp((at.along - patch.from) / long)
    const cover = Math.max(0.1, patch.cover(t))
    let h = patch.thick + patch.rim * Math.exp(-(((room - 0.012) / 0.011) ** 2))
    h += patch.dome * Math.sin(PI * clamp(t)) * Math.cos((at.around / cover) * PI * 0.5)
    let hollow = 0
    let tone = 1
    let lean = 0
    if (patch.band > 0) {
      tile(patch, at)
      const { row, col, side, half } = _tile
      const f = _tile.f
      h += patch.lap * f * Math.sqrt(f)
      lean = patch.lap * 0.7 * smoothstep(0.6, 1, f)
      if (patch.lap > 0) hollow = 1 - smoothstep(0, EDGE_SHADE / _tile.long, f)
      if (patch.across > 0) {
        // Plates meet their neighbours in a groove, ahead and behind as well where they don't lap
        const near = patch.hex ? Math.min(side, f * _tile.long, (1 - f) * _tile.long) : side
        const cut = 1 - smoothstep(0, EDGE_SHADE, near)
        h -= patch.groove * cut
        h += patch.keel * (side / half) ** 1.5 * (0.35 + 0.65 * f)
        hollow = Math.max(hollow, cut)
        if (patch.rings > 0) {
          out.line = (near / half) * patch.rings
          out.lines = 1
          h += 0.3 * Math.min(near, 0.6 * half)
        }
        tone = 0.88 + (0.24 * (hash(row, col, 7, seed) & 255)) / 255
      } else {
        tone = 0.94 + (0.12 * (hash(row, 3, 7, seed) & 255)) / 255
      }
    }
    if (patch.ribs > 0) {
      out.line = (Math.abs(at.around) / cover) * patch.ribs
      out.lines = 1
    }
    if (patch.seam) {
      const cut = 1 - smoothstep(0, EDGE_SHADE, Math.abs(at.around) * at.out)
      h -= patch.thick * 0.6 * cut
      hollow = Math.max(hollow, cut)
    }
    out.height = h
    out.hollow = hollow
    out.tone = tone
    out.shell = 1
    out.lean = lean
  }

  private skin(at: Place, out: Mark): void {
    out.height = 0
    out.hollow = 0
    out.shell = 0
    out.tone = 1
    out.lean = 0
    out.line = 1
    out.lines = 0
    const { seed } = this.plan
    const { x, y, z } = at
    const open = (1 - 0.7 * at.face) * (1 - 0.6 * smoothstep(0.5, 0.95, at.far)) * (1 - 0.7 * at.fold)
    if (open <= 0.02) return
    switch (this.plan.skin) {
      case 'scales': {
        // Big scales on the back, small on the flanks, broad plates across the belly
        const top = smoothstep(-0.35, 0.6, at.ny) * (1 - 0.6 * at.far)
        cells(x * SCALE_X, y * SCALE_X + z * 4, z * SCALE_Z - y * 3, seed)
        const edge = smoothstep(0, 0.32, _cell.next - _cell.near)
        const lie = clamp(0.5 - _cell.dz * 0.75 - _cell.dy * 0.35)
        const size = mix(0.0045, 0.012, top) * open
        out.height = size * edge * (0.45 + 0.75 * lie)
        out.hollow = (1 - edge) * 0.8 * open
        out.tone = 1 + (((_cell.id >>> 5) & 255) / 255 - 0.5) * 0.22 * open
        break
      }
      case 'feathers': {
        const k = 17
        const body = open * (1 - smoothstep(0.1, 0.5, at.far))
        cells(x * k, y * k * 0.9 + z * 6, z * k * 0.55 - y * 6, seed)
        const lie = clamp(0.5 - _cell.dz * 0.95)
        const edge = smoothstep(0, 0.2, _cell.next - _cell.near)
        out.height = 0.012 * lie * body * (0.6 + 0.4 * edge)
        out.hollow = (1 - lie) ** 2 * 0.55 * body
        break
      }
      case 'fur': {
        // Tufts drawn out along the lie of the coat, longest at the chest, belly and haunches
        const below = smoothstep(0.35, -0.6, at.ny)
        const ends = Math.max(smoothstep(0.35, 0.95, at.nz), smoothstep(-0.5, -0.95, at.nz))
        const long = open * (0.35 + 0.65 * Math.max(below, ends)) * (1 - 0.75 * at.far)
        const n = noise(x * 21, y * 13 + z * 5, z * 6.5 - y * 5, seed)
        const m = noise(x * 43 + 9, y * 24 + z * 9, z * 12 - y * 9, seed)
        const lock = 1 - Math.abs(2 * n - 1)
        const v = 0.7 * lock * lock + 0.3 * m
        out.height = 0.024 * long * (v - 0.25)
        out.hollow = clamp(0.55 - v) * 0.9 * long
        break
      }
      case 'hide':
      case 'pleats':
      case 'flow':
      case 'cut':
        break
    }
  }
}

/** One plate of a shell, and where in it a place is. */
const _tile = {
  row: 0,
  col: 0,
  /** From the plate's front edge (0) to its rear (1), and that length. */
  f: 0,
  long: 0,
  /** Distance to the nearer side edge, and half the plate's width. */
  side: 0,
  half: 0,
}

/** Which plate a place is on, left in `_tile`. */
function tile(patch: ShellPatch, at: Place): void {
  const { band, across } = patch
  const s = at.along - patch.from
  let v = 0
  let wide = 1
  if (across > 0) {
    wide = (2 * patch.cover(0.5)) / across
    v = at.around / wide + (across & 1 ? 0.5 : 0)
  }
  let row = Math.floor(s / band)
  let low = row * band
  let high = low + band
  if (patch.hex) {
    // Every other row sits half a plate over, and the rows interlock in a zigzag
    const zig = (1 - 4 * Math.abs(v - Math.floor(v) - 0.5)) * band * 0.17
    const line = (k: number) => k * band + (k & 1 ? zig : -zig)
    if (s < line(row)) row--
    else if (s >= line(row + 1)) row++
    low = line(row)
    high = line(row + 1)
    if (row & 1) v += 0.5
  }
  const col = Math.floor(v)
  const c = v - col
  _tile.row = row
  _tile.col = col
  _tile.long = high - low
  _tile.f = clamp((high - s) / (high - low))
  _tile.half = wide * at.out * 0.5
  _tile.side = Math.min(c, 1 - c) * wide * at.out
}
