/**
 * Works the relief into the grown skin: cuts the mesh finer where there is something to show,
 * lines its edges up with the creases, then moves every corner out onto the sculpted surface.
 *
 * Doing it on the surface instead of sampling the whole volume finer is what makes it affordable:
 * detail costs by the area of skin that carries it. The corners the skin had before come first
 * and are moved too, so the unrefined triangles still draw the same body, only coarser: that is
 * the version shown far away.
 */

import type { FieldGrid } from './field'
import { readField } from './field'
import { newMark, newPlace, type Place, type Relief } from './relief'
import type { Surface } from './surface'
import { clamp, mix, normalize, scale, type V3 } from './vec'

/** Where each corner is on the body, which the relief needs and new corners share out. */
export type BodyPlace = { far: number[]; face: number[]; fold: number[] }

const _place = newPlace()
const _mark = newMark()

export type ShellLook = { color: V3; gloss: number; grain: number; pattern: number }

/**
 * Sculpt `out`, which holds only the skin so far, and return its triangles: finer ones, or with
 * `fine` off the ones it had, for slow computers that would never show the difference.
 */
export function sculpt(
  out: Surface,
  grid: FieldGrid,
  relief: Relief,
  where: BodyPlace,
  look: ShellLook,
  fine: boolean
): number[] {
  const place = (id: number): Place => {
    const at = id * 3
    const p = out.position.data
    const n = out.normal.data
    _place.x = p[at]
    _place.y = p[at + 1]
    _place.z = p[at + 2]
    _place.nx = n[at]
    _place.ny = n[at + 1]
    _place.nz = n[at + 2]
    _place.far = where.far[id]
    _place.face = where.face[id]
    _place.fold = where.fold[id]
    relief.locate(_place)
    return _place
  }

  const want: number[] = []
  for (let id = 0; id < out.count; id++) want.push(fine ? relief.detail(place(id)) : Infinity)
  const triangles = refine(out, grid, out.solid, want, (id) => relief.detail(place(id)), where)
  const plates = new Plates({ out, grid, relief, where, want, place })
  plates.cut(triangles)
  const walls = plates.part(triangles)

  // Which way the triangles are wound doesn't matter: only the change counts
  const smooth = faceNormals(out.position.data, triangles, out.count)
  const { count } = out
  const p = out.position.data
  const n = out.normal.data
  const color = out.color.data
  const coat = out.coat.data
  const lip = out.lip.data
  const moved = new Float32Array(p.subarray(0, count * 3))
  for (let id = 0; id < count; id++) {
    if (where.far[id] > 0.95) continue
    const at = place(id)
    // A corner on the edge of a plate is read just inside it
    plates.nudge(id, at)
    relief.mark(at, _mark)
    const { height, hollow, shell, tone, line, lines, lean } = _mark
    const i = id * 3
    moved[i] += n[i] * height
    moved[i + 1] += n[i + 1] * height + at.upZ * lean
    moved[i + 2] += n[i + 2] * height - at.upY * lean
    const shade = tone * (1 - 0.62 * hollow)
    for (let a = 0; a < 3; a++) {
      color[i + a] = mix(color[i + a], look.color[a], shell) * shade
    }
    const k = id * 4
    coat[k] *= mix(1, look.pattern, shell)
    coat[k + 1] = mix(coat[k + 1], look.gloss, shell)
    coat[k + 2] *= mix(1, look.grain, shell)
    if (shell > 0 || lines > 0) {
      lip[id * 2] = line
      lip[id * 2 + 1] = lines > 0 ? -1 : -0.01
    }
  }
  const facets = plates.facets(moved)
  p.set(moved)
  const rough = faceNormals(p, triangles, count)
  // The skin's own smooth direction, turned by as much as sculpting turned the triangles there
  for (let i = 0; i < count * 3; i += 3) {
    const facet = facets.size > 0 ? plates.facetOf(facets, i / 3) : undefined
    if (facet) {
      for (let k = 0; k < 3; k++) {
        n[i + k] = facet.facing[k]
        color[i + k] *= facet.tone
      }
      continue
    }
    const x = n[i] + rough[i] - smooth[i]
    const y = n[i + 1] + rough[i + 1] - smooth[i + 1]
    const z = n[i + 2] + rough[i + 2] - smooth[i + 2]
    const l = Math.sqrt(x * x + y * y + z * z)
    if (l < 1e-4) continue
    n[i] = x / l
    n[i + 1] = y / l
    n[i + 2] = z / l
  }
  raiseWalls(out, walls, triangles)
  return triangles
}

/**
 * Add the walls between plates to the triangles. Each gets corners of its own, facing out of the
 * wall, so the edge of a plate stays crisp; walls that carry on from one another share them.
 */
function raiseWalls(out: Surface, walls: Walls, triangles: number[]): void {
  const start = out.count
  // Top and foot are a pair in either order, so each pair keeps two copies side by side
  const own = new EdgeMap(start)
  const corner = (id: number, partner: number): number => {
    let copy = own.get(id, partner)
    if (copy < 0) {
      copy = out.copy(Math.min(id, partner))
      out.copy(Math.max(id, partner))
      own.add(id, partner, copy)
    }
    return id < partner ? copy : copy + 1
  }
  const list: number[] = []
  for (const [a1, b1, a2, b2] of walls.sides) {
    const [p, q, r, s] = [corner(a1, a2), corner(b1, b2), corner(a2, a1), corner(b2, b1)]
    list.push(q, p, r, q, r, s)
  }
  for (const corners of walls.gaps) for (const id of corners) list.push(out.copy(id))
  const facing = faceNormals(out.position.data, list, out.count)
  for (let i = start * 3; i < facing.length; i += 3) {
    // Where two plates happen to meet level there is no wall, and nothing to face
    if (Math.hypot(facing[i], facing[i + 1], facing[i + 2]) < 0.5) continue
    for (let k = i; k < i + 3; k++) out.normal.data[k] = facing[k]
  }
  for (const i of list) triangles.push(i)
}

/** Drop a corner straight onto the smooth skin. */
function settle(p: Float32Array, n: Float32Array, i: number, grid: FieldGrid): void {
  const d = readField(grid, p[i], p[i + 1], p[i + 2])
  // Never far: the corner started on the skin
  const step = clamp(d, -0.02, 0.02)
  p[i] -= n[i] * step
  p[i + 1] -= n[i + 1] * step
  p[i + 2] -= n[i + 2] * step
}

/** A number for each pair of corners, in plain arrays: far quicker than a Map of thousands. */
class EdgeMap {
  private readonly first: Int32Array
  private other = new Int32Array(4096)
  private value = new Int32Array(4096)
  private next = new Int32Array(4096)
  size = 0

  constructor(corners: number) {
    this.first = new Int32Array(corners).fill(-1)
  }

  get(a: number, b: number): number {
    const low = a < b ? a : b
    const high = a < b ? b : a
    for (let i = this.first[low]; i >= 0; i = this.next[i]) {
      if (this.other[i] === high) return this.value[i]
    }
    return -1
  }

  /** Add a pair that isn't there yet. */
  add(a: number, b: number, value: number): void {
    const low = a < b ? a : b
    const i = this.size++
    if (i === this.other.length) {
      for (const name of ['other', 'value', 'next'] as const) {
        const bigger = new Int32Array(i * 2)
        bigger.set(this[name])
        this[name] = bigger
      }
    }
    this.other[i] = a < b ? b : a
    this.value[i] = value
    this.next[i] = this.first[low]
    this.first[low] = i
  }
}

/** Replace a triangle by smaller ones, given the new corners on its sides (-1 for none). */
function divide(
  into: number[],
  [a, b, c]: readonly [number, number, number],
  ab: number,
  bc: number,
  ca: number
): void {
  if (ab < 0 && bc < 0 && ca < 0) into.push(a, b, c)
  else if (ab >= 0 && bc >= 0 && ca >= 0) {
    into.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca)
  } else if (ab >= 0 && bc < 0 && ca < 0) into.push(a, ab, c, ab, b, c)
  else if (bc >= 0 && ab < 0 && ca < 0) into.push(b, bc, a, bc, c, a)
  else if (ca >= 0 && ab < 0 && bc < 0) into.push(c, ca, b, ca, a, b)
  else if (ab < 0) into.push(c, ca, bc, ca, a, bc, a, b, bc)
  else if (bc < 0) into.push(a, ab, ca, ab, b, ca, b, c, ca)
  else into.push(b, bc, ab, bc, c, ab, c, a, ab)
}

/** What joins plates at different levels: strips along their edges, and corners between strips. */
type Walls = {
  sides: Array<[a: number, b: number, footOfA: number, footOfB: number]>
  gaps: Array<[number, number, number]>
}

type Facet = { middle: V3; facing: V3; count: number; tone: number }

/** What a skin under work is made of. */
type Work = {
  out: Surface
  grid: FieldGrid
  relief: Relief
  where: BodyPlace
  want: number[]
  place: (id: number) => Place
}

/**
 * Real edges for shells. The mesh is first cut exactly along the outline of every plate; then the
 * plates are parted there, each with its own corners, and joined by a wall from the top of one to
 * the foot of the next. So a plate can stand over its neighbour without the skin ever opening.
 */
class Plates {
  private readonly work: Work
  private readonly plate: number[] = []
  /** Corners that lie on an outline. */
  private readonly edge = new Set<number>()
  /** For those, which way their own plate lies. */
  private readonly inward = new Map<number, V3>()

  constructor(work: Work) {
    this.work = work
    for (let id = 0; id < work.out.count; id++) {
      const plated = work.relief.plated && work.want[id] < Infinity
      this.plate.push(plated ? work.relief.plate(work.place(id)) : 0)
    }
  }

  /** How far from `a` to `b` the outline of the plate under `a` is crossed, 0..1. */
  private crossing(a: number, b: number): number {
    const { where, relief, out } = this.work
    const p = out.position.data
    const n = out.normal.data
    const from = this.plate[a]
    let low = 0
    let high = 1
    for (let i = 0; i < 5; i++) {
      const t = (low + high) / 2
      for (const [k, spot, facing] of AXES) {
        _place[spot] = mix(p[a * 3 + k], p[b * 3 + k], t)
        _place[facing] = mix(n[a * 3 + k], n[b * 3 + k], t)
      }
      _place.far = mix(where.far[a], where.far[b], t)
      _place.face = mix(where.face[a], where.face[b], t)
      relief.locate(_place)
      if (relief.plate(_place) === from) low = t
      else high = t
    }
    return (low + high) / 2
  }

  private slide(id: number, a: number, b: number, t: number): void {
    const { out, grid } = this.work
    const p = out.position.data
    for (let k = 0; k < 3; k++) p[id * 3 + k] = mix(p[a * 3 + k], p[b * 3 + k], t)
    settle(p, out.normal.data, id * 3, grid)
    this.edge.add(id)
  }

  /** Cut the triangles along every outline, in place. */
  cut(triangles: number[]): void {
    if (!this.work.relief.plated) return
    const { plate, edge } = this
    const { out, where, want } = this.work
    const crossings: Array<{ a: number; b: number; t: number }> = []
    const seen = new EdgeMap(out.count)
    const moves = new Map<number, { to: number; t: number }>()
    for (let t = 0; t < triangles.length; t++) {
      const a = triangles[t]
      const b = triangles[t % 3 === 2 ? t - 2 : t + 1]
      if (plate[a] === plate[b] || seen.get(a, b) >= 0) continue
      const at = this.crossing(a, b)
      seen.add(a, b, 1)
      crossings.push({ a, b, t: at })
      // An outline passing close by a corner takes that corner along, to avoid slivers
      const near = at < 0.5 ? a : b
      const off = Math.min(at, 1 - at)
      if (off < 0.3 && off < (moves.get(near)?.t ?? 1)) {
        moves.set(near, { to: near === a ? b : a, t: off })
      }
    }
    const spots = [...moves].map(([id, { to, t }]) => ({ id, to, t }))
    const before = out.position.data.slice(0, out.count * 3)
    for (const { id, to, t } of spots) {
      this.slide(id, id, to, t)
      // Later moves start from where corners were, not from where this one went
      for (let k = 0; k < 3; k++) {
        const moved = out.position.data[id * 3 + k]
        out.position.data[id * 3 + k] = before[id * 3 + k]
        before[id * 3 + k] = moved
      }
    }
    for (const { id } of spots) {
      for (let k = 0; k < 3; k++) out.position.data[id * 3 + k] = before[id * 3 + k]
    }
    const middles = new EdgeMap(out.count)
    for (const { a, b, t } of crossings) {
      if (edge.has(a) || edge.has(b)) continue
      const id = out.between(a, b)
      for (const list of [where.far, where.face, where.fold]) list.push(mix(list[a], list[b], t))
      want.push(Math.min(want[a], want[b]))
      plate.push(plate[a])
      this.slide(id, a, b, t)
      middles.add(a, b, id)
    }
    const next: number[] = []
    const on = (a: number, b: number) => (plate[a] === plate[b] ? -1 : middles.get(a, b))
    for (let t = 0; t < triangles.length; t += 3) {
      const a = triangles[t]
      const b = triangles[t + 1]
      const c = triangles[t + 2]
      if (plate[a] === plate[b] && plate[b] === plate[c]) next.push(a, b, c)
      else divide(next, [a, b, c], on(a, b), on(b, c), on(c, a))
    }
    triangles.length = 0
    for (const i of next) triangles.push(i)
  }

  /** The plate a whole triangle belongs to. */
  private owner(a: number, b: number, c: number): number {
    const { edge, plate } = this
    for (const id of [a, b, c]) if (!edge.has(id)) return plate[id]
    const { where, relief, out } = this.work
    const p = out.position.data
    const n = out.normal.data
    for (const [k, spot, facing] of AXES) {
      _place[spot] = (p[a * 3 + k] + p[b * 3 + k] + p[c * 3 + k]) / 3
      _place[facing] = n[a * 3 + k] + n[b * 3 + k] + n[c * 3 + k]
    }
    _place.far = (where.far[a] + where.far[b] + where.far[c]) / 3
    _place.face = (where.face[a] + where.face[b] + where.face[c]) / 3
    relief.locate(_place)
    return relief.plate(_place)
  }

  /** Part plates that stand at different levels, and return the walls that join them. */
  part(triangles: number[]): Walls {
    const { edge, inward } = this
    const { out, where, want, relief } = this.work
    const walls: Walls = { sides: [], gaps: [] }
    if (edge.size === 0) return walls
    // Each parted corner has one copy per level that meets there
    const copies = new Map<number, Map<number, number>>()
    const sides: Array<{ a: number; b: number; level: number }> = []
    const sideOf = new EdgeMap(out.count)
    const gaps = new Map<number, Array<[from: number, to: number]>>()
    const copyOf = (id: number, level: number, owner?: number): number => {
      let own = copies.get(id)
      if (!own) {
        own = new Map([[level, id]])
        copies.set(id, own)
        if (owner !== undefined) this.plate[id] = owner
      }
      let copy = own.get(level)
      if (copy === undefined) {
        copy = out.copy(id)
        for (const list of [where.far, where.face, where.fold, want]) list.push(list[id])
        own.set(level, copy)
        this.plate.push(owner ?? 0)
      }
      return copy
    }
    const onEdge = new Uint8Array(out.count)
    for (const id of edge) onEdge[id] = 1
    const middle: V3 = [0, 0, 0]
    for (let t = 0; t < triangles.length; t += 3) {
      // Only corners on an outline are ever parted
      if (!onEdge[triangles[t]] && !onEdge[triangles[t + 1]] && !onEdge[triangles[t + 2]]) continue
      const ids = [triangles[t], triangles[t + 1], triangles[t + 2]]
      const owner = this.owner(ids[0], ids[1], ids[2])
      const level = relief.level(owner)
      const p = out.position.data
      for (let k = 0; k < 3; k++) {
        middle[k] = (p[ids[0] * 3 + k] + p[ids[1] * 3 + k] + p[ids[2] * 3 + k]) / 3
      }
      const own = ids.map((id) => (edge.has(id) ? copyOf(id, level, owner) : id))
      own.forEach((id, i) => {
        triangles[t + i] = id
        if (!edge.has(ids[i])) return
        const way = inward.get(id) ?? [0, 0, 0]
        for (let k = 0; k < 3; k++) way[k] += (middle[k] - out.position.data[id * 3 + k]) * 0.06
        inward.set(id, way)
      })
      for (let i = 0; i < 3; i++) {
        const a = ids[i]
        const b = ids[(i + 1) % 3]
        if (!edge.has(a) || !edge.has(b)) continue
        const met = sideOf.get(a, b)
        if (met < 0) {
          sideOf.add(a, b, sides.length)
          sides.push({ a, b, level })
          continue
        }
        const other = sides[met]
        if (other.level === level) continue
        const [a1, b1] = [copyOf(other.a, other.level), copyOf(other.b, other.level)]
        const [a2, b2] = [copyOf(other.a, level), copyOf(other.b, level)]
        walls.sides.push([a1, b1, a2, b2])
        for (const [id, from, to] of [
          [other.a, a2, a1],
          [other.b, b1, b2],
        ]) {
          const list = gaps.get(id)
          if (list) list.push([from, to])
          else gaps.set(id, [[from, to]])
        }
      }
    }
    // Where three or more levels meet, the walls leave a small hole between them
    for (const list of gaps.values()) {
      while (list.length > 2) {
        const loop = list.pop() as [number, number]
        const ring = [loop[0]]
        let end = loop[1]
        while (end !== ring[0]) {
          ring.push(end)
          const next = list.findIndex(([from]) => from === end)
          if (next < 0) break
          end = list.splice(next, 1)[0][1]
        }
        for (let i = 1; i + 1 < ring.length; i++) walls.gaps.push([ring[0], ring[i], ring[i + 1]])
      }
    }
    return walls
  }

  /** Lay every corner of each stone facet in one plane. Returns the facet each corner is on. */
  facets(moved: Float32Array): Map<number, Facet> {
    const { relief, out } = this.work
    const found = new Map<number, Facet>()
    if (!relief.plated) return found
    const p = out.position.data
    const n = out.normal.data
    for (let id = 0; id < out.count; id++) {
      const plate = this.plate[id]
      if (!relief.isFacet(plate)) continue
      let facet = found.get(plate)
      if (!facet) {
        facet = { middle: [0, 0, 0], facing: [0, 0, 0], count: 0, tone: 0 }
        facet.tone = 0.84 + (0.32 * (plate & 255)) / 255
        found.set(plate, facet)
      }
      facet.count++
      for (let k = 0; k < 3; k++) {
        facet.middle[k] += p[id * 3 + k]
        facet.facing[k] += n[id * 3 + k]
      }
    }
    for (const facet of found.values()) {
      facet.middle = scale(facet.middle, 1 / facet.count)
      facet.facing = normalize(facet.facing)
    }
    for (let id = 0; id < out.count; id++) {
      const facet = found.get(this.plate[id])
      if (!facet) continue
      const i = id * 3
      const { middle: c, facing: f } = facet
      const off = (c[0] - p[i]) * f[0] + (c[1] - p[i + 1]) * f[1] + (c[2] - p[i + 2]) * f[2]
      const along = Math.max(0.55, n[i] * f[0] + n[i + 1] * f[1] + n[i + 2] * f[2])
      const step = clamp(off / along + 0.003, -0.016, 0.02)
      for (let k = 0; k < 3; k++) moved[i + k] = p[i + k] + n[i + k] * step
    }
    return found
  }

  facetOf(found: Map<number, Facet>, id: number): Facet | undefined {
    return found.get(this.plate[id])
  }

  /** Move a place on an outline a hair into its own plate. */
  nudge(id: number, at: Place): void {
    const way = this.inward.get(id)
    if (!way) return
    at.x += way[0]
    at.y += way[1]
    at.z += way[2]
    this.work.relief.locate(at)
  }
}

const AXES = [
  [0, 'x', 'nx'],
  [1, 'y', 'ny'],
  [2, 'z', 'nz'],
] as const

/** Split edges longer than their corners want until none is, sharing new corners between sides. */
function refine(
  out: Surface,
  grid: FieldGrid,
  from: readonly number[],
  want: number[],
  detail: (id: number) => number,
  where: BodyPlace
): number[] {
  let triangles = from as number[]
  for (let pass = 0; pass < 4; pass++) {
    const middles = new EdgeMap(out.count)
    const next: number[] = []
    const split = (a: number, b: number): number => {
      const limit = Math.min(want[a], want[b]) * 1.25
      if (limit === Infinity) return -1
      const p = out.position.data
      const dx = p[a * 3] - p[b * 3]
      const dy = p[a * 3 + 1] - p[b * 3 + 1]
      const dz = p[a * 3 + 2] - p[b * 3 + 2]
      if (dx * dx + dy * dy + dz * dz <= limit * limit) return -1
      let id = middles.get(a, b)
      if (id < 0) {
        id = out.between(a, b)
        settle(out.position.data, out.normal.data, id * 3, grid)
        where.far.push((where.far[a] + where.far[b]) / 2)
        where.face.push((where.face[a] + where.face[b]) / 2)
        where.fold.push((where.fold[a] + where.fold[b]) / 2)
        want.push(detail(id))
        middles.add(a, b, id)
      }
      return id
    }
    for (let t = 0; t < triangles.length; t += 3) {
      const a = triangles[t]
      const b = triangles[t + 1]
      const c = triangles[t + 2]
      const ab = split(a, b)
      const bc = split(b, c)
      const ca = split(c, a)
      if (ab + bc + ca === -3) next.push(a, b, c)
      else divide(next, [a, b, c], ab, bc, ca)
    }
    triangles = next
    if (middles.size === 0) break
  }
  return triangles === from ? [...from] : triangles
}

/** Average direction of the triangles around each corner, bigger ones counting for more. */
function faceNormals(p: Float32Array, triangles: readonly number[], count: number): Float32Array {
  const n = new Float32Array(count * 3)
  for (let t = 0; t < triangles.length; t += 3) {
    const a = triangles[t] * 3
    const b = triangles[t + 1] * 3
    const c = triangles[t + 2] * 3
    const ux = p[b] - p[a]
    const uy = p[b + 1] - p[a + 1]
    const uz = p[b + 2] - p[a + 2]
    const vx = p[c] - p[a]
    const vy = p[c + 1] - p[a + 1]
    const vz = p[c + 2] - p[a + 2]
    const x = uy * vz - uz * vy
    const y = uz * vx - ux * vz
    const z = ux * vy - uy * vx
    for (const i of [a, b, c]) {
      n[i] += x
      n[i + 1] += y
      n[i + 2] += z
    }
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.sqrt(n[i] * n[i] + n[i + 1] * n[i + 1] + n[i + 2] * n[i + 2])
    if (l < 1e-12) continue
    n[i] /= l
    n[i + 1] /= l
    n[i + 2] /= l
  }
  return n
}
