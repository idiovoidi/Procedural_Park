import { createSeededRandom } from '@systems/creatures/genome/random'
import { describe, expect, it } from 'vitest'
import {
  blobField,
  boundsOf,
  type Ellipsoid,
  meshSdf,
  sdEllipsoid,
  sdTaperedCapsule,
  smoothUnion,
  trimHidden,
} from './sdf'
import { sculptedBodyParts } from './torso'

const PEANUT: Ellipsoid[] = [
  { center: [0, 0, 0.3], radius: [0.4, 0.35, 0.5] },
  { center: [0, 0, -0.3], radius: [0.3, 0.3, 0.4] },
]

/** Signed volume by the divergence theorem; positive when every triangle faces outward. */
function signedVolume(positions: Float32Array, indices: Uint32Array): number {
  const at = (i: number) => [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]]
  let volume = 0
  for (let t = 0; t < indices.length; t += 3) {
    const [ax, ay, az] = at(indices[t])
    const [bx, by, bz] = at(indices[t + 1])
    const [cx, cy, cz] = at(indices[t + 2])
    const cross = ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)
    volume += cross / 6
  }
  return volume
}

/**
 * No holes: every edge (by position, so seam copies count as one) is shared by an even number of
 * triangles. Two, almost always; four where two parts of the skin just touch, which surface nets
 * allows and which draws fine.
 */
function isClosed(positions: Float32Array, indices: Uint32Array): boolean {
  const key = (i: number) =>
    `${positions[i * 3].toFixed(5)},${positions[i * 3 + 1].toFixed(5)},${positions[i * 3 + 2].toFixed(5)}`
  const edges = new Map<string, number>()
  for (let t = 0; t < indices.length; t += 3) {
    for (let e = 0; e < 3; e++) {
      const a = key(indices[t + e])
      const b = key(indices[t + ((e + 1) % 3)])
      const k = a < b ? `${a}|${b}` : `${b}|${a}`
      edges.set(k, (edges.get(k) ?? 0) + 1)
    }
  }
  return [...edges.values()].every((count) => count % 2 === 0)
}

describe('signed distance fields', () => {
  it('measures an ellipsoid: negative inside, zero on the surface, positive outside', () => {
    expect(sdEllipsoid(0, 0, 0, 0, 0, 0, 1, 2, 3)).toBeLessThan(0)
    expect(sdEllipsoid(1, 0, 0, 0, 0, 0, 1, 2, 3)).toBeCloseTo(0)
    expect(sdEllipsoid(0, 3, 0, 0, 0, 0, 1, 2, 3)).toBeCloseTo(1, 1)
  })

  it('measures a tapered capsule: radius runs from one end to the other', () => {
    const a = [0, 0, 0] as const
    const b = [0, 1, 0] as const
    expect(sdTaperedCapsule(0.3, 0, 0, a, b, 0.3, 0.1)).toBeCloseTo(0)
    expect(sdTaperedCapsule(0.1, 1, 0, a, b, 0.3, 0.1)).toBeCloseTo(0)
    expect(sdTaperedCapsule(0, 0.5, 0, a, b, 0.3, 0.1)).toBeLessThan(0)
    expect(sdTaperedCapsule(0, 1.5, 0, a, b, 0.3, 0.1)).toBeCloseTo(0.4)
  })

  it('blends two fields into more than their plain union near the join', () => {
    expect(smoothUnion(0.1, 0.1, 0.3)).toBeLessThan(0.1)
    expect(smoothUnion(0.1, 2, 0.3)).toBe(0.1)
  })

  it('meshes a blended body into one closed, outward-facing skin', () => {
    const field = blobField(PEANUT, 0.2)
    const mesh = meshSdf(field, boundsOf(PEANUT, 0.2), 24)
    expect(mesh.indices.length).toBeGreaterThan(300)
    expect(isClosed(mesh.positions, mesh.indices)).toBe(true)
    // Bigger than the two ellipsoids' plain union would be, smaller than their sum plus blend
    const volume = signedVolume(mesh.positions, mesh.indices)
    expect(volume).toBeGreaterThan(0.35)
    expect(volume).toBeLessThan(0.55)
    for (let i = 0; i < mesh.positions.length; i += 3) {
      const d = field(mesh.positions[i], mesh.positions[i + 1], mesh.positions[i + 2])
      expect(Math.abs(d)).toBeLessThan(0.03)
    }
  })

  it('trims skin another part hides, leaving its open edge wholly under that part', () => {
    const field = blobField(PEANUT, 0.2)
    const mesh = meshSdf(field, boundsOf(PEANUT, 0.2), 24)
    const hidden = (_x: number, _y: number, z: number) => z > 0.4
    const trimmed = trimHidden(mesh, hidden)
    expect(trimmed.indices.length).toBeLessThan(mesh.indices.length)
    expect(trimmed.positions.length).toBeLessThan(mesh.positions.length)
    const count = trimmed.positions.length / 3
    expect(trimmed.normals.length).toBe(count * 3)
    expect(trimmed.uvs.length).toBe(count * 2)
    const used = new Uint8Array(count)
    for (const v of trimmed.indices) {
      expect(v).toBeLessThan(count)
      used[v] = 1
    }
    expect(used.every((u) => u === 1)).toBe(true)
    // An edge used by one triangle only is the cut: both its ends are hidden. Edges are keyed
    // by position, since the UV seam's copies share a position with their originals.
    const p = trimmed.positions
    const at = (v: number) => `${p[v * 3]},${p[v * 3 + 1]},${p[v * 3 + 2]}`
    const edges = new Map<string, { uses: number; z: [number, number] }>()
    for (let t = 0; t < trimmed.indices.length; t += 3) {
      for (let e = 0; e < 3; e++) {
        const a = trimmed.indices[t + e]
        const b = trimmed.indices[t + ((e + 1) % 3)]
        const key = at(a) < at(b) ? `${at(a)}|${at(b)}` : `${at(b)}|${at(a)}`
        const edge = edges.get(key) ?? { uses: 0, z: [p[a * 3 + 2], p[b * 3 + 2]] }
        edge.uses++
        edges.set(key, edge)
      }
    }
    let open = 0
    for (const [key, { uses, z }] of edges) {
      if (uses % 2 === 0) continue
      open++
      expect(z[0] > 0.4 && z[1] > 0.4, `open edge ${key}`).toBe(true)
    }
    expect(open).toBeGreaterThan(0)
    expect(trimHidden(mesh, () => false)).toBe(mesh)
  })

  it('gives every vertex a unit normal and wraps UVs once around the body', () => {
    const box = boundsOf(PEANUT, 0.2)
    const mesh = meshSdf(blobField(PEANUT, 0.2), box, 24)
    for (let i = 0; i < mesh.normals.length; i += 3) {
      expect(Math.hypot(mesh.normals[i], mesh.normals[i + 1], mesh.normals[i + 2])).toBeCloseTo(1)
    }
    // Seam copies sit just past 1, so no triangle stretches across the texture. Only the
    // triangles at the nose and rump tips, where every angle meets (like a sphere's poles), span
    // more of it.
    const nearAxis = (v: number) =>
      Math.hypot(
        mesh.positions[v * 3] - (box.min[0] + box.max[0]) / 2,
        mesh.positions[v * 3 + 1] - (box.min[1] + box.max[1]) / 2
      ) < 0.05
    for (let t = 0; t < mesh.indices.length; t += 3) {
      const corners = [0, 1, 2].map((e) => mesh.indices[t + e])
      if (corners.some(nearAxis)) continue
      const us = corners.map((v) => mesh.uvs[v * 2])
      expect(Math.max(...us) - Math.min(...us)).toBeLessThan(0.25)
    }
  })
})

describe('sculpted bodies', () => {
  const proportions = { width: 1, height: 1, length: 1 }

  it('differ from creature to creature', () => {
    const outlines = new Set<string>()
    for (let seed = 0; seed < 40; seed++) {
      const { parts } = sculptedBodyParts(createSeededRandom(seed), 1, proportions)
      outlines.add(parts.map((p) => p.radius.map((r) => r.toFixed(2)).join(',')).join(';'))
    }
    expect(outlines.size).toBe(40)
  })

  it('give a closed skin for every roll, at every creature size', () => {
    for (let seed = 0; seed < 140; seed += 7) {
      for (const size of [0.5, 1, 2]) {
        const { parts, blend } = sculptedBodyParts(createSeededRandom(seed), size, proportions)
        const mesh = meshSdf(blobField(parts, blend), boundsOf(parts, blend), 26)
        expect(isClosed(mesh.positions, mesh.indices), `seed ${seed} size ${size}`).toBe(true)
        expect(signedVolume(mesh.positions, mesh.indices)).toBeGreaterThan(0)
      }
    }
  })
})
