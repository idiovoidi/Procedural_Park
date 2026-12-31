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

import { clamp, mix, normalize, smoothstep, type V3 } from './vec'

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
  /** How far its colour gives way to the body's at the sides, 0 to 1. */
  fade: number
}

export type SkinRelief =
  | 'scales'
  | 'snake'
  | 'fur'
  | 'feathers'
  /** Fish and whales: bands of muscle along the sides, and grooves under a whale's throat. */
  | 'hide'
  | 'whale'
  /** Smoky swirls, for spirits. */
  | 'flow'
  /** The ribs of a bell. */
  | 'bell'
  /** Flat faces of stone. */
  | 'cut'
  | 'none'

export type ReliefPlan = {
  skin: SkinRelief
  /** How long the coat is: 1 for shaggy creatures. */
  shag: number
  /** Smaller scales, feathers and tufts than usual, by this much: for slight bodies. */
  fine: number
  shells: readonly ShellPatch[]
  /** The middle line of the body, rear to front, that shells and rows follow. */
  spine: readonly V3[]
  /** Moves the pattern, so no two creatures share it. */
  seed: number
}

/**
 * How scales, feathers and tufts lie: a frame with the tailward way as its third axis, scaled so
 * that one unit is one of them, and how pointed their ends are. The shader lays its own fine
 * lines by the same numbers.
 */
export type Lay = { rows: readonly [V3, V3, V3]; tip: number }

const LAY: Record<SkinRelief, readonly [across: number, up: number, along: number, tip: number]> = {
  scales: [20, 20, 16, 0],
  snake: [27, 27, 17, 0.7],
  feathers: [15, 15, 8.5, 0.9],
  fur: [24, 22, 5.5, 1.6],
  cut: [5.5, 5.5, 5, 0],
  hide: [20, 20, 16, 0],
  whale: [20, 20, 16, 0],
  flow: [20, 20, 16, 0],
  bell: [20, 20, 16, 0],
  none: [20, 20, 16, 0],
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
function cells(x: number, y: number, z: number, tip: number, seed: number): void {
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
    const across = dx * dx + dy * dy
    const long = dz + tip * across
    const d = across + long * long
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

/** Edges this long show each kind of skin; the shader's own fine grain takes over below that. */
const SKIN_EDGE: Record<SkinRelief, number> = {
  scales: 0.028,
  snake: 0.024,
  fur: 0.03,
  feathers: 0.028,
  hide: 0.032,
  whale: 0.03,
  flow: 0.035,
  bell: 0.035,
  cut: 0.06,
  none: Infinity,
}
export const SHELL_EDGE = 0.026
/** Marks a facet of cut stone among plate numbers. */
const FACET = 0x40000000
/** Past a shell's rim, how far the mesh stays fine. */
const RIM_ROOM = 0.03
/** Shadow in the joints between plates: only corners right on an edge take it. */
const EDGE_SHADE = 0.005

export class Relief {
  private readonly plan: ReliefPlan
  private readonly starts: number[] = []
  readonly length: number
  readonly lay: Lay
  readonly skin: SkinRelief
  /** Whether the mesh has outlines to follow. */
  readonly plated: boolean
  /** Whether there is anything to sculpt at all. */
  readonly carves: boolean
  /** Whether it matters where along and around the body a spot is. */
  private readonly followsSpine: boolean

  constructor(plan: ReliefPlan) {
    this.plan = plan
    this.skin = plan.skin
    this.plated = plan.shells.length > 0 || plan.skin === 'cut'
    this.carves = this.plated || plan.skin !== 'none'
    this.followsSpine = plan.shells.length > 0 || plan.skin === 'hide' || plan.skin === 'whale'
    let total = 0
    const { spine } = plan
    for (let i = 0; i < spine.length; i++) {
      this.starts.push(total)
      if (i + 1 < spine.length)
        total += Math.hypot(spine[i + 1][1] - spine[i][1], spine[i + 1][2] - spine[i][2])
    }
    this.length = total
    // Everything lies back along the body and a little down
    const last = spine[spine.length - 1]
    const [, fy, fz] = normalize([0, spine[0][1] - last[1] - 0.3 * total, spine[0][2] - last[2]])
    const [across, up, along] = LAY[plan.skin].map((size) => size * plan.fine)
    const tip = LAY[plan.skin][3]
    this.lay = {
      rows: [
        [across, 0, 0],
        [0, -fz * up, fy * up],
        [0, fy * along, fz * along],
      ],
      tip,
    }
  }

  /** Find the scale, feather, tuft or facet under a place, left in `_cell`. */
  private cell(at: { x: number; y: number; z: number }): void {
    const [a, b, c] = this.lay.rows
    cells(
      at.x * a[0],
      at.y * b[1] + at.z * b[2],
      at.y * c[1] + at.z * c[2],
      this.lay.tip,
      this.plan.seed
    )
  }

  /** Work out where on the body a place is. Its `x`, `y` and `z` must be set. */
  locate(at: Place): void {
    if (!this.followsSpine) return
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
    const { skin, shag, fine } = this.plan
    if (at.far > 0.85 || (skin !== 'scales' && skin !== 'snake' && at.face > 0.6)) return Infinity
    return (
      (SKIN_EDGE[skin] / Math.sqrt(fine)) * (1 + 0.5 * at.far + (skin === 'fur' ? 1 - shag : 0))
    )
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
    if (this.plan.skin === 'cut' && at.face < 0.2 && at.far < 0.34) {
      this.cell(at)
      // A face looks one way only, so ridges run down the back, the sides and the legs
      const way = (at.nx > 0 ? 1 : 0) | (at.ny > 0 ? 2 : 0) | (at.nz > 0 ? 4 : 0)
      return FACET | ((_cell.id & 0x1fffff) << 3) | way
    }
    return 0
  }

  /** Plates that share a level join up at their edges; the rest are set apart by a step. */
  level(plate: number): number {
    if (plate >= FACET) return plate
    const patch = this.plan.shells[(plate >> 16) - 1]
    if (!patch) return 0
    return patch.lap > 0 ? plate >> 8 : (plate >> 16) << 8
  }

  /** How far out the surface sits at one spot, for parts that are planted on it. */
  heightAt(p: V3, n: V3, on: { far: number; face: number }): number {
    if (!this.carves) return 0
    ;[_spot.x, _spot.y, _spot.z] = p
    ;[_spot.nx, _spot.ny, _spot.nz] = n
    _spot.far = on.far
    _spot.face = on.face
    this.locate(_spot)
    this.mark(_spot, _planted)
    return _planted.height
  }

  isFacet(plate: number): boolean {
    return plate >= FACET
  }

  /** The relief of scales alone, for tails and snakes, which are swept rather than grown. */
  scale(p: V3): number {
    const { skin } = this.plan
    if (skin !== 'scales' && skin !== 'snake') return 0
    this.cell({ x: p[0], y: p[1], z: p[2] })
    return scaleHeight()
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
    this.bare(at, out)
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
    // Thinner at the sides, so it lies close instead of hanging
    const sides = 1 - 0.55 * smoothstep(0.35, 1, Math.abs(at.around) / cover)
    let h = patch.thick * sides + patch.rim * Math.exp(-(((room - 0.012) / 0.011) ** 2))
    h += patch.dome * Math.sin(PI * clamp(t)) * Math.cos((at.around / cover) * PI * 0.5)
    let hollow = 0
    let tone = 1
    let lean = 0
    if (patch.band > 0) {
      tile(patch, at)
      const { row, col, side, half } = _tile
      const f = _tile.f
      const lap = patch.lap * sides
      h += lap * f * Math.sqrt(f)
      lean = lap * 0.7 * smoothstep(0.6, 1, f)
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
    // Plates take on some of the body's own colour toward the edge of the shell
    out.shell = 1 - patch.fade * smoothstep(0.4, 1, Math.abs(at.around) / cover)
    out.lean = lean
  }

  private bare(at: Place, out: Mark): void {
    out.height = 0
    out.hollow = 0
    out.shell = 0
    out.tone = 1
    out.lean = 0
    out.line = 1
    out.lines = 0
    const { skin, seed, shag, fine } = this.plan
    const open =
      (1 - 0.7 * at.face) * (1 - 0.6 * smoothstep(0.5, 0.95, at.far)) * (1 - 0.7 * at.fold)
    if (open <= 0.02) return
    switch (skin) {
      case 'scales':
      case 'snake': {
        // Bigger on the back than on the belly
        const top = smoothstep(-0.35, 0.6, at.ny) * (1 - 0.6 * at.far)
        this.cell(at)
        out.height = scaleHeight() * mix(0.4, 1.05, top) * open
        out.tone = 1 + (((_cell.id >>> 5) & 255) / 255 - 0.5) * 0.22 * open
        break
      }
      case 'feathers': {
        const body = open * (1 - smoothstep(0.1, 0.5, at.far))
        this.cell(at)
        // Each lies over the root of the next, its end standing clear
        const lie = clamp(0.5 + _cell.dz * 0.8)
        out.height = (0.017 / fine) * lie * lie * body
        out.tone = 1 + (((_cell.id >>> 5) & 255) / 255 - 0.5) * 0.14 * body
        break
      }
      case 'fur': {
        // Longest at the chest, the belly, the back of the haunches and down the nape
        const below = smoothstep(0.35, -0.6, at.ny)
        const ends = Math.max(smoothstep(0.35, 0.95, at.nz), smoothstep(-0.5, -0.95, at.nz))
        const long = open * (0.4 + 0.6 * Math.max(below, ends)) * (1 - 0.7 * at.far) * shag
        this.cell(at)
        const lie = clamp(0.5 + _cell.dz * 0.75)
        const round = 1 - smoothstep(0, 0.45, Math.hypot(_cell.dx, _cell.dy))
        out.height = 0.032 * long * lie * (0.35 + 0.65 * round)
        out.lean = 0.02 * long * lie * lie
        break
      }
      case 'hide': {
        // Chevrons of muscle, pointing forward where the sides are widest, and a line along them
        const side = Math.abs(at.around) / PI
        const v = (at.along + 0.1 * Math.abs(side - 0.5) * 2) * 13
        const wave = Math.abs(2 * (v - Math.floor(v)) - 1)
        const flank = open * smoothstep(0.05, 0.25, side) * smoothstep(0.98, 0.75, side)
        out.height = 0.007 * (1 - (1 - wave) ** 3) * flank
        const line = Math.exp(-(((side - 0.42) / 0.018) ** 2)) * open
        out.height -= 0.006 * line
        out.hollow = Math.max(0.35 * (1 - wave) ** 4 * flank, 0.4 * line)
        break
      }
      case 'whale': {
        const under = smoothstep(1.75, 2.05, Math.abs(at.around))
        const ahead = smoothstep(0.38, 0.55, at.along / this.length)
        const groove = under * ahead
        out.height = -0.004 * groove * open
        if (groove > 0.5) {
          out.line = ((PI - Math.abs(at.around)) * at.out) / 0.034 + 0.5
          out.lines = 1
          out.shell = 0
        }
        break
      }
      case 'flow': {
        const n = noise(at.x * 4.5, at.y * 4.5, at.z * 3, seed)
        const wave = 0.5 + 0.5 * Math.cos(n * 34)
        out.height = 0.011 * wave * open * (1 - 0.6 * at.far)
        out.hollow = 0.16 * (1 - wave) * open
        break
      }
      case 'bell': {
        // Ribs from the crown to the rim, as a jellyfish or a pumpkin has
        const wide = Math.hypot(at.x, at.z)
        const wave = Math.abs(Math.cos(Math.atan2(at.x, at.z) * 9))
        const deep = open * smoothstep(0.06, 0.22, wide) * smoothstep(-0.35, 0, at.ny)
        out.height = 0.012 * Math.sqrt(wave) * deep
        out.hollow = 0.3 * (1 - wave) ** 4 * deep
        break
      }
    }
  }
}

/** How far out the scale in `_cell` stands: a plate with a sunk edge, its rear end highest. */
function scaleHeight(): number {
  const edge = smoothstep(0, 0.3, _cell.next - _cell.near)
  return 0.0115 * edge * (0.45 + 0.75 * clamp(0.5 + _cell.dz * 0.8))
}

export const newPlace = (): Place => ({
  x: 0,
  y: 0,
  z: 0,
  nx: 0,
  ny: 0,
  nz: 0,
  far: 0,
  face: 0,
  fold: 0,
  along: 0,
  around: 0,
  out: 0,
  upY: 1,
  upZ: 0,
})
export const newMark = (): Mark => ({
  height: 0,
  hollow: 0,
  shell: 0,
  tone: 1,
  line: 1,
  lines: 0,
  lean: 0,
})
const _spot = newPlace()
const _planted = newMark()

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
