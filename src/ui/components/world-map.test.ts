import { describe, expect, it } from 'vitest'
import { blendGround } from './world-map'

describe('blendGround', () => {
  it('leaves one kind of ground as it is, right to the edges', () => {
    const out = blendGround(() => [10, 20, 30], 6, 2)
    expect(out.length).toBe(6 * 6 * 3)
    for (let i = 0; i < out.length; i += 3) {
      expect(out[i]).toBeCloseTo(10, 3)
      expect(out[i + 1]).toBeCloseTo(20, 3)
      expect(out[i + 2]).toBeCloseTo(30, 3)
    }
  })

  it('fades across a border and keeps the colour away from it', () => {
    const out = blendGround((i) => (i < 5 ? [0, 0, 0] : [100, 0, 0]), 10, 2)
    const row = Array.from({ length: 10 }, (_, i) => out[i * 3])
    expect(row[0]).toBe(0)
    expect(row[9]).toBeCloseTo(100, 3)
    expect(row[4]).toBeGreaterThan(20)
    expect(row[5]).toBeGreaterThan(row[4])
    expect(row[5]).toBeLessThan(100)
  })
})
