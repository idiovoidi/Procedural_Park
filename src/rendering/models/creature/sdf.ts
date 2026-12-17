/**
 * Signed distance fields for creature bodies, and a mesher that turns one into a single
 * seamless skin.
 *
 * A signed distance field (SDF) gives, for any point, how far it is from a surface: negative
 * inside, positive outside. Simple shapes (ellipsoids, capsules) blend with a smooth union, so
 * a chest, belly, hips and a hump melt into one body with no seams, which joined primitive
 * meshes can't do. The field is sampled on a small grid once, when the creature is built, and
 * meshed with surface nets (one vertex per grid cell the surface passes through). Nothing runs
 * per frame. See docs/design/creatures.md, "SDF bodies".
 *
 * Pure maths, no Three.js, so it runs in tests.
 */

export type Sdf = (x: number, y: number, z: number) => number

/** Distance (approximate, good near the surface) to an axis-aligned ellipsoid. */
export function sdEllipsoid(
  x: number,
  y: number,
  z: number,
  cx: number,
  cy: number,
  cz: number,
  rx: number,
  ry: number,
  rz: number
): number {
  const px = (x - cx) / rx
  const py = (y - cy) / ry
  const pz = (z - cz) / rz
  const k0 = Math.sqrt(px * px + py * py + pz * pz)
  const k1 = Math.sqrt((px / rx) ** 2 + (py / ry) ** 2 + (pz / rz) ** 2)
  if (k1 === 0) return -Math.min(rx, ry, rz)
  return (k0 * (k0 - 1)) / k1
}

/** Polynomial smooth minimum: a union of two fields that rounds the join over distance `k`. */
export function smoothUnion(a: number, b: number, k: number): number {
  if (k <= 0) return Math.min(a, b)
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k * 0.25
}

export type Ellipsoid = {
  center: [number, number, number]
  radius: [number, number, number]
}

/** A body made of ellipsoids melted together with a smooth union of blend distance `blend`. */
export function blobField(parts: readonly Ellipsoid[], blend: number): Sdf {
  return (x, y, z) => {
    let d = Number.POSITIVE_INFINITY
    for (const { center, radius } of parts) {
      const e = sdEllipsoid(
        x,
        y,
        z,
        center[0],
        center[1],
        center[2],
        radius[0],
        radius[1],
        radius[2]
      )
      d = d === Number.POSITIVE_INFINITY ? e : smoothUnion(d, e, blend)
    }
    return d
  }
}

export type SdfMesh = {
  positions: Float32Array
  normals: Float32Array
  uvs: Float32Array
  indices: Uint32Array
}

export type Box = { min: [number, number, number]; max: [number, number, number] }

/** Outer bounds of a set of ellipsoids, padded by `pad` on every side. */
export function boundsOf(parts: readonly Ellipsoid[], pad: number): Box {
  const min: [number, number, number] = [Infinity, Infinity, Infinity]
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity]
  for (const { center, radius } of parts) {
    for (let a = 0; a < 3; a++) {
      min[a] = Math.min(min[a], center[a] - radius[a] - pad)
      max[a] = Math.max(max[a], center[a] + radius[a] + pad)
    }
  }
  return { min, max }
}

// The 12 edges of a cell, as pairs of corner indices (corner bit 0 = x, 1 = y, 2 = z)
const CELL_EDGES: ReadonlyArray<readonly [number, number]> = [
  [0, 1],
  [2, 3],
  [4, 5],
  [6, 7],
  [0, 2],
  [1, 3],
  [4, 6],
  [5, 7],
  [0, 4],
  [1, 5],
  [2, 6],
  [3, 7],
]

/** Distance to a capsule from `a` to `b` whose radius runs from `ra` at `a` to `rb` at `b`. */
export function sdTaperedCapsule(
  x: number,
  y: number,
  z: number,
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  ra: number,
  rb: number
): number {
  const bx = b[0] - a[0]
  const by = b[1] - a[1]
  const bz = b[2] - a[2]
  const px = x - a[0]
  const py = y - a[1]
  const pz = z - a[2]
  const lengthSq = bx * bx + by * by + bz * bz
  const t = lengthSq > 0 ? Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / lengthSq)) : 0
  const dx = px - bx * t
  const dy = py - by * t
  const dz = pz - bz * t
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * t)
}

/** A regular sampling grid: `n` points per axis, `step` apart, starting at `origin`. */
export type Grid = {
  origin: [number, number, number]
  step: number
  n: [number, number, number]
}

/**
 * The grid for meshing `box` with `cells` cells along its longest side, plus one cell of
 * margin all round so the surface never touches the border.
 */
export function gridFor(box: Box, cells: number): Grid {
  const size = [box.max[0] - box.min[0], box.max[1] - box.min[1], box.max[2] - box.min[2]]
  const step = Math.max(size[0], size[1], size[2]) / cells
  return {
    origin: box.min.map((m) => m - step) as [number, number, number],
    step,
    n: size.map((s) => Math.ceil(s / step) + 3) as [number, number, number],
  }
}

/**
 * `grid` grown by whole cells until it also covers `box` with a cell of margin. The old points
 * keep their places, so a field sampled on the old grid can be reused on the new one.
 */
export function growGrid(grid: Grid, box: Box): Grid {
  const { origin, step, n } = grid
  const below = [0, 0, 0] as [number, number, number]
  const above = [0, 0, 0] as [number, number, number]
  for (let a = 0; a < 3; a++) {
    below[a] = Math.max(0, Math.ceil((origin[a] - (box.min[a] - step)) / step - 1e-9))
    const far = origin[a] + (n[a] - 1) * step
    above[a] = Math.max(0, Math.ceil((box.max[a] + step - far) / step - 1e-9))
  }
  return {
    origin: origin.map((o, a) => o - below[a] * step) as [number, number, number],
    step,
    n: n.map((count, a) => count + below[a] + above[a]) as [number, number, number],
  }
}

/** The field's value at every grid point, x fastest. */
export function sampleGrid(sdf: Sdf, grid: Grid): Float32Array {
  const { origin, step, n } = grid
  const [nx, ny, nz] = n
  const field = new Float32Array(nx * ny * nz)
  let at = 0
  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        field[at++] = sdf(origin[0] + i * step, origin[1] + j * step, origin[2] + k * step)
      }
    }
  }
  return field
}

/**
 * Like `sampleGrid` on `grid`, reading points that `inner` also has from `innerField` instead of
 * calling `sdf` again. `grid` must be `inner` grown with `growGrid`.
 */
export function sampleGrownGrid(
  sdf: Sdf,
  grid: Grid,
  inner: Grid,
  innerField: Float32Array
): Float32Array {
  const { origin, step, n } = grid
  const [nx, ny, nz] = n
  const offset = inner.origin.map((o, a) => Math.round((o - origin[a]) / step))
  const field = new Float32Array(nx * ny * nz)
  let at = 0
  for (let k = 0; k < nz; k++) {
    const ik = k - offset[2]
    for (let j = 0; j < ny; j++) {
      const ij = j - offset[1]
      for (let i = 0; i < nx; i++) {
        const ii = i - offset[0]
        field[at++] =
          ii >= 0 && ij >= 0 && ik >= 0 && ii < inner.n[0] && ij < inner.n[1] && ik < inner.n[2]
            ? innerField[ii + inner.n[0] * (ij + inner.n[1] * ik)]
            : sdf(origin[0] + i * step, origin[1] + j * step, origin[2] + k * step)
      }
    }
  }
  return field
}

/**
 * Melt `part` into an already sampled field with a smooth union of blend distance `blend`, at
 * the grid points inside `box` only. Keep `box` at least two blend distances clear of the part,
 * so the points left out are ones the union wouldn't change.
 */
export function blendIntoGrid(
  field: Float32Array,
  grid: Grid,
  box: Box,
  part: Sdf,
  blend: number
): void {
  const { origin, step, n } = grid
  const [nx, ny] = n
  const from = box.min.map((m, a) => Math.max(0, Math.floor((m - origin[a]) / step)))
  const to = box.max.map((m, a) => Math.min(n[a] - 1, Math.ceil((m - origin[a]) / step)))
  for (let k = from[2]; k <= to[2]; k++) {
    for (let j = from[1]; j <= to[1]; j++) {
      for (let i = from[0]; i <= to[0]; i++) {
        const at = i + nx * (j + ny * k)
        const value = part(origin[0] + i * step, origin[1] + j * step, origin[2] + k * step)
        field[at] = smoothUnion(field[at], value, blend)
      }
    }
  }
}

/** Surface nets vertices: one per cell the surface crosses, at the mean of its edge crossings. */
function surfaceVertices(
  field: Float32Array,
  grid: Grid
): { positions: number[]; cellVertex: Int32Array } {
  const { origin, step, n } = grid
  const [nx, ny, nz] = n
  const cellVertex = new Int32Array(nx * ny * nz).fill(-1)
  const positions: number[] = []
  const corner = new Float64Array(8)
  // Index offsets of a cell's 8 corners from its lowest corner
  const cornerOffset = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1]
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      const row = nx * (j + ny * k)
      for (let i = 0; i < nx - 1; i++) {
        const base = row + i
        let inside = 0
        for (let c = 0; c < 8; c++) {
          const v = field[base + cornerOffset[c]]
          corner[c] = v
          if (v < 0) inside++
        }
        if (inside === 0 || inside === 8) continue
        let sx = 0
        let sy = 0
        let sz = 0
        let crossings = 0
        for (const [a, b] of CELL_EDGES) {
          const va = corner[a]
          const vb = corner[b]
          if (va < 0 === vb < 0) continue
          const t = va / (va - vb)
          sx += (a & 1) + ((b & 1) - (a & 1)) * t
          sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t
          sz += ((a >> 2) & 1) + (((b >> 2) & 1) - ((a >> 2) & 1)) * t
          crossings++
        }
        cellVertex[base] = positions.length / 3
        positions.push(
          origin[0] + (i + sx / crossings) * step,
          origin[1] + (j + sy / crossings) * step,
          origin[2] + (k + sz / crossings) * step
        )
      }
    }
  }
  return { positions, cellVertex }
}

/**
 * The box around the surface that meshing this grid would give, read off the same vertices
 * (rounded to the mesh's float precision), without building the mesh.
 */
export function surfaceBox(field: Float32Array, grid: Grid): Box {
  const { positions } = surfaceVertices(field, grid)
  const min: [number, number, number] = [Infinity, Infinity, Infinity]
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity]
  for (let v = 0; v < positions.length; v += 3) {
    for (let a = 0; a < 3; a++) {
      const value = Math.fround(positions[v + a])
      if (value < min[a]) min[a] = value
      if (value > max[a]) max[a] = value
    }
  }
  return { min, max }
}

/**
 * Mesh the zero surface of `sdf` inside `box` with surface nets. `cells` is the number of grid
 * cells along the longest side. UVs wrap around the body's length axis (z) with the seam along
 * the belly, so pattern textures run the way they do on the primitive torsos.
 */
export function meshSdf(sdf: Sdf, box: Box, cells: number): SdfMesh {
  const grid = gridFor(box, cells)
  return meshGrid(sdf, sampleGrid(sdf, grid), grid, box)
}

/**
 * Mesh an already sampled grid of `sdf`. `uvBox` sets the axis the UVs wrap around and the
 * length they run over, so a body keeps its pattern when parts are added to its field.
 */
export function meshGrid(sdf: Sdf, field: Float32Array, grid: Grid, uvBox: Box): SdfMesh {
  const [nx, ny, nz] = grid.n
  const index = (i: number, j: number, k: number) => i + nx * (j + ny * k)
  const { positions, cellVertex } = surfaceVertices(field, grid)

  // A quad across every grid edge the surface crosses, joining the four cells around that edge
  const quads: number[] = []
  const axes: ReadonlyArray<readonly [number, number, number]> = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ]
  for (let axis = 0; axis < 3; axis++) {
    const [dx, dy, dz] = axes[axis]
    // The two other axes, in an order that keeps winding consistent
    const u = axes[(axis + 1) % 3]
    const v = axes[(axis + 2) % 3]
    const along = index(dx, dy, dz)
    const du = index(u[0], u[1], u[2])
    const dv = index(v[0], v[1], v[2])
    for (let k = 1; k < nz - 1; k++) {
      if (k + dz >= nz) continue
      for (let j = 1; j < ny - 1; j++) {
        if (j + dy >= ny) continue
        for (let i = 1; i < nx - 1; i++) {
          if (i + dx >= nx) continue
          const at = index(i, j, k)
          const a = field[at]
          const b = field[at + along]
          if (a < 0 === b < 0) continue
          const c0 = cellVertex[at - du - dv]
          const c1 = cellVertex[at - dv]
          const c2 = cellVertex[at]
          const c3 = cellVertex[at - du]
          if (c0 < 0 || c1 < 0 || c2 < 0 || c3 < 0) continue
          // Face outward: from inside (negative) toward outside
          if (a < 0) quads.push(c0, c1, c2, c3)
          else quads.push(c0, c3, c2, c1)
        }
      }
    }
  }

  return finishMesh(sdf, positions, quads, grid.step, uvBox)
}

/** Normals from the field's gradient, wrapped UVs, and seam vertices split so UVs don't smear. */
function finishMesh(
  sdf: Sdf,
  positions: number[],
  quads: number[],
  step: number,
  box: Box
): SdfMesh {
  const cx = (box.min[0] + box.max[0]) / 2
  const cy = (box.min[1] + box.max[1]) / 2
  const zMin = box.min[2]
  const zLength = Math.max(1e-6, box.max[2] - box.min[2])
  const vertexCount = positions.length / 3
  const out = { p: [...positions], n: [] as number[], uv: [] as number[] }
  const e = step * 0.5
  for (let i = 0; i < vertexCount; i++) {
    const x = positions[i * 3]
    const y = positions[i * 3 + 1]
    const z = positions[i * 3 + 2]
    let gx = sdf(x + e, y, z) - sdf(x - e, y, z)
    let gy = sdf(x, y + e, z) - sdf(x, y - e, z)
    let gz = sdf(x, y, z + e) - sdf(x, y, z - e)
    const length = Math.hypot(gx, gy, gz) || 1
    gx /= length
    gy /= length
    gz /= length
    out.n.push(gx, gy, gz)
    // Angle around the length axis: 0.5 on the back, 0 and 1 on the belly
    out.uv.push(Math.atan2(x - cx, y - cy) / (2 * Math.PI) + 0.5, (z - zMin) / zLength)
  }

  // Triangles that straddle the belly seam get copies of their low-u vertices shifted by one
  const seamCopy = new Map<number, number>()
  const indices: number[] = []
  const pushTriangle = (a: number, b: number, c: number) => {
    const ua = out.uv[a * 2]
    const ub = out.uv[b * 2]
    const uc = out.uv[c * 2]
    if (Math.max(ua, ub, uc) - Math.min(ua, ub, uc) <= 0.5) {
      indices.push(a, b, c)
      return
    }
    // The triangle straddles the seam: point its low-u corners at copies shifted by one
    const tri = [a, b, c]
    const us = [ua, ub, uc]
    for (let t = 0; t < 3; t++) {
      if (us[t] >= 0.5) continue
      const original = tri[t]
      let copy = seamCopy.get(original)
      if (copy === undefined) {
        copy = out.p.length / 3
        out.p.push(out.p[original * 3], out.p[original * 3 + 1], out.p[original * 3 + 2])
        out.n.push(out.n[original * 3], out.n[original * 3 + 1], out.n[original * 3 + 2])
        out.uv.push(out.uv[original * 2] + 1, out.uv[original * 2 + 1])
        seamCopy.set(original, copy)
      }
      tri[t] = copy
    }
    indices.push(tri[0], tri[1], tri[2])
  }
  for (let q = 0; q < quads.length; q += 4) {
    pushTriangle(quads[q], quads[q + 1], quads[q + 2])
    pushTriangle(quads[q], quads[q + 2], quads[q + 3])
  }

  return {
    positions: new Float32Array(out.p),
    normals: new Float32Array(out.n),
    uvs: new Float32Array(out.uv),
    indices: new Uint32Array(indices),
  }
}

/**
 * Drop the triangles whose three corners all satisfy `hidden` (skin another part covers, such
 * as the neck's end inside the skull), and the vertices only they used. The open edge this
 * leaves is wholly inside the covering part, so nothing shows; the GPU just draws less.
 */
export function trimHidden(
  mesh: SdfMesh,
  hidden: (x: number, y: number, z: number) => boolean
): SdfMesh {
  const { positions, normals, uvs, indices } = mesh
  const count = positions.length / 3
  const isHidden = new Uint8Array(count)
  for (let i = 0; i < count; i++) {
    if (hidden(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2])) isHidden[i] = 1
  }
  const kept: number[] = []
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t]
    const b = indices[t + 1]
    const c = indices[t + 2]
    if (isHidden[a] && isHidden[b] && isHidden[c]) continue
    kept.push(a, b, c)
  }
  if (kept.length === indices.length) return mesh

  // Renumber the vertices still in use, in their old order
  const remap = new Int32Array(count).fill(-1)
  for (const v of kept) remap[v] = 0
  let next = 0
  for (let i = 0; i < count; i++) if (remap[i] === 0) remap[i] = next++
  const out = {
    positions: new Float32Array(next * 3),
    normals: new Float32Array(next * 3),
    uvs: new Float32Array(next * 2),
    indices: Uint32Array.from(kept, (v) => remap[v]),
  }
  for (let i = 0; i < count; i++) {
    const j = remap[i]
    if (j < 0) continue
    out.positions.set(positions.subarray(i * 3, i * 3 + 3), j * 3)
    out.normals.set(normals.subarray(i * 3, i * 3 + 3), j * 3)
    out.uvs.set(uvs.subarray(i * 2, i * 2 + 2), j * 2)
  }
  return out
}
