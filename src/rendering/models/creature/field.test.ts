import { describe, expect, it } from 'vitest'
import { Flesh, type FleshShape, gridLines, growField, meshField, readField } from './field'

const base = { bone: 0, tag: 'trunk', k: 0.05 } as const
const ball = (x: number, y: number, z: number, r: number, more: Partial<FleshShape> = {}) =>
  new Flesh({ a: [x, y, z], ra: [r, r], ...base, ...more })

/** How many triangles use each edge: 2 everywhere on a closed skin. */
function edgeUses(indices: number[]): Map<string, number> {
  const uses = new Map<string, number>()
  for (let t = 0; t < indices.length; t += 3) {
    for (let e = 0; e < 3; e++) {
      const a = indices[t + e]
      const b = indices[t + ((e + 1) % 3)]
      const key = a < b ? `${a}-${b}` : `${b}-${a}`
      uses.set(key, (uses.get(key) ?? 0) + 1)
    }
  }
  return uses
}

describe('flesh', () => {
  it('measures distance to a ball and a tapered capsule', () => {
    const sphere = ball(0, 0, 0, 0.5)
    expect(sphere.distance(0.8, 0, 0)).toBeCloseTo(0.3, 5)
    expect(sphere.distance(0, 0.2, 0)).toBeCloseTo(-0.3, 5)
    const capsule = new Flesh({
      a: [0, 0, 0],
      b: [0, 0, 1],
      ra: [0.2, 0.2],
      rb: [0.1, 0.1],
      ...base,
    })
    expect(capsule.distance(0.2, 0, 0)).toBeCloseTo(0, 5)
    expect(capsule.distance(0, 0.1, 1)).toBeCloseTo(0, 5)
    expect(capsule.distance(0, 0, 1.1)).toBeCloseTo(0, 5)
    expect(capsule.along(0, 0, 0.25)).toBeCloseTo(0.25, 5)
  })

  it('keeps width and height apart', () => {
    const flat = new Flesh({ a: [0, 0, 0], b: [0, 0, 1], ra: [0.3, 0.1], ...base })
    expect(flat.distance(0.3, 0, 0.5)).toBeCloseTo(0, 5)
    expect(flat.distance(0, 0.1, 0.5)).toBeCloseTo(0, 5)
    expect(flat.distance(0, 0.3, 0.5)).toBeGreaterThan(0.1)
  })
})

describe('field', () => {
  it('meshes a ball at its radius, closed and mirrored', () => {
    const { positions, normals, indices } = meshField(growField([ball(0, 0, 0, 0.5)], 0.06, []))
    for (let i = 0; i < positions.length; i += 3) {
      const [x, y, z] = positions.slice(i, i + 3)
      expect(Math.hypot(x, y, z)).toBeCloseTo(0.5, 1.7)
      const outward = (x * normals[i] + y * normals[i + 1] + z * normals[i + 2]) / 0.5
      expect(outward).toBeGreaterThan(0.95)
    }
    expect([...edgeUses(indices).values()].every((n) => n === 2)).toBe(true)
  })

  it('mirrors flesh placed on the right onto the left', () => {
    const grid = growField([ball(0.6, 0, 0, 0.2)], 0.05, [])
    expect(readField(grid, 0.6, 0, 0)).toBeLessThan(0)
    expect(readField(grid, -0.6, 0, 0)).toBeCloseTo(readField(grid, 0.6, 0, 0), 5)
    expect(readField(grid, 0, 0, 0)).toBeGreaterThan(0)
  })

  it('melts neighbours together and cuts carved shapes away', () => {
    // Two balls that don't quite touch are joined by their fillet
    const apart = [ball(0, 0, -0.34, 0.3), ball(0, 0, 0.34, 0.3)]
    const joined = [ball(0, 0, -0.34, 0.3), ball(0, 0, 0.34, 0.3, { k: 0.25 })]
    expect(readField(growField(apart, 0.05, []), 0, 0, 0)).toBeGreaterThan(0)
    expect(readField(growField(joined, 0.05, []), 0, 0, 0)).toBeLessThan(0)
    const hollow = [ball(0, 0, 0, 0.5), ball(0, -0.5, 0, 0.3, { carve: true })]
    const grid = growField(hollow, 0.05, [])
    expect(readField(grid, 0, -0.4, 0)).toBeGreaterThan(0)
    expect(readField(grid, 0, 0.3, 0)).toBeLessThan(0)
  })

  it('draws grid lines closer around a focus, never jumping in size', () => {
    const lines = gridLines(-1, 1, 0.1, [{ low: 0.2, high: 0.4, step: 0.02 }])
    const gaps = lines.slice(1).map((x, i) => x - lines[i])
    expect(lines[lines.length - 1]).toBeGreaterThanOrEqual(1)
    expect(Math.min(...gaps)).toBeCloseTo(0.02, 5)
    expect(Math.max(...gaps)).toBeCloseTo(0.1, 5)
    for (let i = 1; i < gaps.length; i++) expect(gaps[i] / gaps[i - 1]).toBeLessThan(1.6)
  })
})
