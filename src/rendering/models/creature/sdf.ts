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

/**
 * Mesh the zero surface of `sdf` inside `box` with surface nets. `cells` is the number of grid
 * cells along the longest side. UVs wrap around the body's length axis (z) with the seam along
 * the belly, so pattern textures run the way they do on the primitive torsos.
 */
export function meshSdf(sdf: Sdf, box: Box, cells: number): SdfMesh {
  const size = [box.max[0] - box.min[0], box.max[1] - box.min[1], box.max[2] - box.min[2]]
  const step = Math.max(size[0], size[1], size[2]) / cells
  // Grid points per axis; one extra cell of margin so the surface never touches the border
  const n = size.map((s) => Math.ceil(s / step) + 3) as [number, number, number]
  const origin = box.min.map((m) => m - step) as [number, number, number]
  const [nx, ny, nz] = n
  const index = (i: number, j: number, k: number) => i + nx * (j + ny * k)

  const field = new Float32Array(nx * ny * nz)
  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        field[index(i, j, k)] = sdf(
          origin[0] + i * step,
          origin[1] + j * step,
          origin[2] + k * step
        )
      }
    }
  }

  // One vertex per cell that the surface crosses, at the mean of its edge crossings
  const cellVertex = new Int32Array(nx * ny * nz).fill(-1)
  const positions: number[] = []
  const corner = new Float64Array(8)
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        let inside = 0
        for (let c = 0; c < 8; c++) {
          const v = field[index(i + (c & 1), j + ((c >> 1) & 1), k + ((c >> 2) & 1))]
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
        cellVertex[index(i, j, k)] = positions.length / 3
        positions.push(
          origin[0] + (i + sx / crossings) * step,
          origin[1] + (j + sy / crossings) * step,
          origin[2] + (k + sz / crossings) * step
        )
      }
    }
  }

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
    for (let k = 1; k < nz - 1; k++) {
      for (let j = 1; j < ny - 1; j++) {
        for (let i = 1; i < nx - 1; i++) {
          if (i + dx >= nx || j + dy >= ny || k + dz >= nz) continue
          const a = field[index(i, j, k)]
          const b = field[index(i + dx, j + dy, k + dz)]
          if (a < 0 === b < 0) continue
          const c0 = cellVertex[index(i - u[0] - v[0], j - u[1] - v[1], k - u[2] - v[2])]
          const c1 = cellVertex[index(i - v[0], j - v[1], k - v[2])]
          const c2 = cellVertex[index(i, j, k)]
          const c3 = cellVertex[index(i - u[0], j - u[1], k - u[2])]
          if (c0 < 0 || c1 < 0 || c2 < 0 || c3 < 0) continue
          // Face outward: from inside (negative) toward outside
          if (a < 0) quads.push(c0, c1, c2, c3)
          else quads.push(c0, c3, c2, c1)
        }
      }
    }
  }

  return finishMesh(sdf, positions, quads, step, box)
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
    const tri = [a, b, c]
    const us = tri.map((t) => out.uv[t * 2])
    if (Math.max(...us) - Math.min(...us) > 0.5) {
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
