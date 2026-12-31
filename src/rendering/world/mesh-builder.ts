import * as THREE from 'three'

export type V3 = [number, number, number]

/** What a surface is made of; the building shader draws each one's own texture. */
export const Surface = {
  paint: 0,
  planks: 1,
  masonry: 2,
  shingles: 3,
  plaster: 4,
  rock: 5,
  metal: 6,
  window: 7,
  crystal: 8,
  stripes: 9,
  lamp: 10,
  gravel: 11,
  bark: 12,
  sign: 13,
} as const

const _a = new THREE.Vector3()
const _b = new THREE.Vector3()
const _c = new THREE.Vector3()

/**
 * Collects corners and triangles for one merged mesh. Each corner carries position, normal, uv
 * (metres on buildings, atlas place on plants), colour and one extra number the shader reads (what
 * a surface is made of, or how far a leaf sways).
 */
export class MeshBuilder {
  private readonly positions: number[] = []
  private readonly normals: number[] = []
  private readonly uvs: number[] = []
  private readonly colors: number[] = []
  private readonly extras: number[] = []
  private readonly indices: number[] = []

  public get corners(): number {
    return this.positions.length / 3
  }

  /** How far the list of triangles goes: what is added next is drawn after this. */
  public get drawn(): number {
    return this.indices.length
  }

  public corner(p: V3, n: V3, uv: [number, number], color: THREE.Color, extra: number): number {
    this.positions.push(p[0], p[1], p[2])
    this.normals.push(n[0], n[1], n[2])
    this.uvs.push(uv[0], uv[1])
    this.colors.push(color.r, color.g, color.b)
    this.extras.push(extra)
    return this.positions.length / 3 - 1
  }

  public tri(a: number, b: number, c: number): void {
    this.indices.push(a, b, c)
  }

  /** A flat face through 3 or more corners, wound counter-clockwise seen from outside. */
  public face(points: V3[], uvs: Array<[number, number]>, color: THREE.Color, extra: number): void {
    _a.set(...points[0])
    _b.set(...points[1]).sub(_a)
    _c.set(...points[2]).sub(_a)
    const n = _b.cross(_c).normalize()
    const normal: V3 = [n.x, n.y, n.z]
    const at = points.map((p, i) => this.corner(p, normal, uvs[i], color, extra))
    for (let i = 1; i < at.length - 1; i++) this.tri(at[0], at[i], at[i + 1])
  }

  /** A round limb along a line of points, with a radius at each. */
  public tube(
    points: THREE.Vector3[],
    radii: number[],
    sides: number,
    paint: (
      along: number,
      around: number,
      length: number
    ) => { uv: [number, number]; color: THREE.Color; extra: number },
    capped = false
  ): void {
    const tangent = new THREE.Vector3()
    const side = new THREE.Vector3(1, 0, 0)
    const up = new THREE.Vector3()
    const rows: number[][] = []
    let length = 0
    points.forEach((point, i) => {
      const before = points[Math.max(0, i - 1)]
      const after = points[Math.min(points.length - 1, i + 1)]
      if (i > 0) length += point.distanceTo(points[i - 1])
      tangent.subVectors(after, before).normalize()
      // Carry the side vector along so the limb never twists
      side.addScaledVector(tangent, -side.dot(tangent))
      if (side.lengthSq() < 1e-4) side.set(0, 0, 1).addScaledVector(tangent, -tangent.z)
      side.normalize()
      up.crossVectors(tangent, side)
      const row: number[] = []
      for (let s = 0; s <= sides; s++) {
        const angle = (s / sides) * Math.PI * 2
        const c = Math.cos(angle)
        const d = Math.sin(angle)
        const nx = side.x * c + up.x * d
        const ny = side.y * c + up.y * d
        const nz = side.z * c + up.z * d
        const { uv, color, extra } = paint(i / (points.length - 1), s / sides, length)
        const r = radii[i]
        const at: V3 = [point.x + nx * r, point.y + ny * r, point.z + nz * r]
        row.push(this.corner(at, [nx, ny, nz], uv, color, extra))
      }
      rows.push(row)
    })
    for (let i = 0; i < rows.length - 1; i++) {
      for (let s = 0; s < sides; s++) {
        this.tri(rows[i][s], rows[i][s + 1], rows[i + 1][s])
        this.tri(rows[i][s + 1], rows[i + 1][s + 1], rows[i + 1][s])
      }
    }
    if (!capped) return
    const end = rows[rows.length - 1]
    const { uv, color, extra } = paint(1, 0, length)
    const last = points[points.length - 1]
    const tip = this.corner(
      [last.x, last.y, last.z],
      [tangent.x, tangent.y, tangent.z],
      uv,
      color,
      extra
    )
    for (let s = 0; s < sides; s++) this.tri(end[s], end[s + 1], tip)
  }

  /** Copy in a finished geometry, recoloured. */
  public add(
    geometry: THREE.BufferGeometry,
    paint: (x: number, y: number, z: number, ny: number) => THREE.Color,
    extra: number,
    matrix?: THREE.Matrix4
  ): void {
    if (matrix) geometry.applyMatrix4(matrix)
    const { position, normal, uv } = geometry.attributes
    const start = this.corners
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i)
      const y = position.getY(i)
      const z = position.getZ(i)
      const ny = normal.getY(i)
      this.corner(
        [x, y, z],
        [normal.getX(i), ny, normal.getZ(i)],
        uv ? [uv.getX(i), uv.getY(i)] : [x, z],
        paint(x, y, z, ny),
        extra
      )
    }
    if (geometry.index) for (const i of geometry.index.array) this.indices.push(start + i)
    else for (let i = 0; i < position.count; i++) this.indices.push(start + i)
    geometry.dispose()
  }

  public build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3))
    geometry.setAttribute('extra', new THREE.Float32BufferAttribute(this.extras, 1))
    geometry.setIndex(this.indices)
    geometry.computeBoundingBox()
    geometry.computeBoundingSphere()
    return geometry
  }
}
