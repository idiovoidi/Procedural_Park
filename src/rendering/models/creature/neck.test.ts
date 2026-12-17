import { createSeededRandom } from '@systems/creatures/genome/random'
import { describe, expect, it } from 'vitest'
import { neckBox, neckField, neckFor, withNeck } from './neck'
import {
  blendIntoGrid,
  blobField,
  boundsOf,
  gridFor,
  growGrid,
  meshGrid,
  sampleGrid,
  sampleGrownGrid,
  surfaceBox,
} from './sdf'
import { sculptedBodyParts } from './torso'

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

/** No holes: every edge (by position) is shared by an even number of triangles. */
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

/** A sculpted body and its neck, built the way torso.ts builds them. */
function sculpt(seed: number, size: number, headLift: number, headSize: number) {
  const rand = createSeededRandom(seed)
  const { parts, blend } = sculptedBodyParts(rand, size, { width: 1, height: 1.1, length: 1 })
  const body = blobField(parts, blend)
  const uvBox = boundsOf(parts, blend)
  const grid = gridFor(uvBox, 26)
  const samples = sampleGrid(body, grid)
  const bodyBox = surfaceBox(samples, grid)
  const half = bodyBox.max.map((m, a) => (m - bodyBox.min[a]) / 2)
  const head: [number, number, number] = [
    0,
    (bodyBox.min[1] + bodyBox.max[1]) / 2 + half[1] * headLift,
    (bodyBox.min[2] + bodyBox.max[2]) / 2 + half[2] * 0.8 + headSize * 0.44,
  ]
  const r = headSize * 0.8
  const skull = { rx: 0.9 * r, ry: r, rz: 1.2 * r }
  const neck = neckFor(parts[0], head, skull, 0.8 + rand() * 0.4, 1.6 * grid.step)
  const box = neckBox(neck)
  const grown = growGrid(grid, box)
  const grownSamples = sampleGrownGrid(body, grown, grid, samples)
  blendIntoGrid(grownSamples, grown, box, neckField(neck), neck.blend)
  return {
    head,
    skull,
    bodyBox,
    without: meshGrid(body, samples, grid, uvBox),
    with: meshGrid(withNeck(body, neck), grownSamples, grown, uvBox),
  }
}

const CASES = Array.from({ length: 24 }, (_, i) => ({
  seed: i * 11,
  size: [0.5, 1, 2][i % 3],
  headLift: [0.3, 0.35, 0.6, 0.8][i % 4],
  headSize: [0.4, 0.55, 0.7][i % 3],
}))

describe('sculpted necks', () => {
  it('melt into the body as one closed, outward-facing skin that adds to it', () => {
    for (const { seed, size, headLift, headSize } of CASES) {
      const { with: necked, without } = sculpt(seed, size, headLift, headSize * size)
      expect(isClosed(necked.positions, necked.indices), `seed ${seed}`).toBe(true)
      expect(signedVolume(necked.positions, necked.indices)).toBeGreaterThan(
        signedVolume(without.positions, without.indices)
      )
    }
  })

  it('reach up into the skull, so the head covers the end of the neck', () => {
    for (const { seed, size, headLift, headSize } of CASES) {
      const { with: necked, head, skull } = sculpt(seed, size, headLift, headSize * size)
      let insideSkull = 0
      for (let i = 0; i < necked.positions.length; i += 3) {
        const x = (necked.positions[i] - head[0]) / skull.rx
        const y = (necked.positions[i + 1] - head[1]) / skull.ry
        const z = (necked.positions[i + 2] - head[2]) / skull.rz
        if (x * x + y * y + z * z < 1) insideSkull++
      }
      expect(insideSkull, `seed ${seed}`).toBeGreaterThan(0)
    }
  })

  it('leave the rump exactly as it was', () => {
    for (const { seed, size, headLift, headSize } of CASES) {
      const { with: necked, without, bodyBox } = sculpt(seed, size, headLift, headSize * size)
      const rumpZ = bodyBox.min[2] + 0.35 * (bodyBox.max[2] - bodyBox.min[2])
      const behind = (mesh: typeof necked) => {
        const keys: string[] = []
        for (let i = 0; i < mesh.positions.length; i += 3) {
          if (mesh.positions[i + 2] >= rumpZ) continue
          const position = [0, 1, 2].map((a) => mesh.positions[i + a].toFixed(6))
          const normal = [0, 1, 2].map((a) => mesh.normals[i + a].toFixed(6))
          keys.push(`${position.join(',')} ${normal.join(',')}`)
        }
        return keys.sort()
      }
      expect(behind(necked), `seed ${seed}`).toEqual(behind(without))
    }
  })

  it('sample a grown grid the same as sampling it whole', () => {
    const { parts, blend } = sculptedBodyParts(createSeededRandom(3), 1, {
      width: 1,
      height: 1,
      length: 1,
    })
    const body = blobField(parts, blend)
    const grid = gridFor(boundsOf(parts, blend), 26)
    const grown = growGrid(grid, { min: [-0.2, 0, 0.3], max: [0.2, 1.2, 1.4] })
    expect(grown.n[1]).toBeGreaterThan(grid.n[1])
    expect(grown.n[2]).toBeGreaterThan(grid.n[2])
    const reused = sampleGrownGrid(body, grown, grid, sampleGrid(body, grid))
    const whole = sampleGrid(body, grown)
    for (let i = 0; i < whole.length; i++) expect(reused[i]).toBeCloseTo(whole[i], 5)
  })
})
