import { describe, expect, it } from 'vitest'
import { newMark, newPlace, type Place, Relief, type ShellPatch, type SkinRelief } from './relief'
import { PLAIN_SHELL } from './shell'
import type { V3 } from './vec'

const SPINE: V3[] = [
  [0, 1, -0.5],
  [0, 1, 0.5],
]
const relief = (skin: SkinRelief, shells: ShellPatch[] = [], seed = 7) =>
  new Relief({ skin, shells, spine: SPINE, seed, shag: 1, fine: 1 })

/** A spot on a round body of radius 0.2 lying along the spine. */
function on(body: Relief, z: number, angle: number): Place {
  const at = newPlace()
  at.nx = Math.sin(angle)
  at.ny = Math.cos(angle)
  at.x = at.nx * 0.2
  at.y = 1 + at.ny * 0.2
  at.z = z
  body.locate(at)
  return at
}

const hoops: ShellPatch = {
  ...PLAIN_SHELL,
  from: 0.1,
  to: 0.9,
  cover: () => 1.2,
  band: 0.1,
  lap: 0.02,
}

describe('relief', () => {
  it('knows where on the body a spot is', () => {
    const at = on(relief('none', [hoops]), 0.25, 0.6)
    expect(at.along).toBeCloseTo(0.75, 5)
    expect(at.around).toBeCloseTo(0.6, 5)
    expect(at.out).toBeCloseTo(0.2, 5)
  })

  it('sculpts every kind of skin by a little, the same way every time', () => {
    const kinds: SkinRelief[] = [
      'scales',
      'snake',
      'fur',
      'feathers',
      'hide',
      'whale',
      'flow',
      'bell',
    ]
    for (const kind of kinds) {
      const [body, again] = [relief(kind), relief(kind)]
      const heights: number[] = []
      for (let i = 0; i < 200; i++) {
        const [z, angle] = [((i * 37) % 100) / 110 - 0.45, i * 0.31]
        const [a, b] = [newMark(), newMark()]
        body.mark(on(body, z, angle), a)
        again.mark(on(again, z, angle), b)
        expect(a).toEqual(b)
        expect(Math.abs(a.height), kind).toBeLessThan(0.04)
        heights.push(a.height)
      }
      expect(Math.max(...heights) - Math.min(...heights), kind).toBeGreaterThan(0.002)
    }
  })

  it('gives each creature its own scatter of scales', () => {
    const [a, b] = [relief('scales', [], 1), relief('scales', [], 2)]
    const spots = Array.from({ length: 50 }, (_, i): V3 => [0.2, 1 + i * 0.013, i * 0.017])
    expect(spots.map((p) => a.scale(p))).not.toEqual(spots.map((p) => b.scale(p)))
  })

  it('raises a shell off the skin, each hoop standing over the one behind it', () => {
    const body = relief('none', [hoops])
    const height = (z: number, angle = 0) => {
      const mark = newMark()
      body.mark(on(body, z, angle), mark)
      return mark.height
    }
    // Hoops start at 0.1 along, which is z = -0.4, and are 0.1 long
    expect(height(-0.299)).toBeGreaterThan(height(-0.301) + 0.01)
    expect(height(-0.25)).toBeGreaterThan(0.015)
    expect(height(-0.25, 2)).toBe(0)
    const plate = (z: number, angle = 0) => body.plate(on(body, z, angle))
    expect(plate(-0.25)).toBe(plate(-0.21))
    expect(plate(-0.25)).not.toBe(plate(-0.35))
    expect(body.level(plate(-0.25))).not.toBe(body.level(plate(-0.35)))
    expect(plate(-0.25, 2)).toBe(0)
  })

  it('asks for a finer mesh only where there is something to show', () => {
    const body = relief('none', [hoops])
    expect(body.detail(on(body, 0, 0))).toBeLessThan(0.05)
    expect(body.detail(on(body, 0, 3))).toBe(Infinity)
    const foot = { ...on(body, 0, 3), far: 1 }
    expect(relief('scales').detail(foot)).toBe(Infinity)
  })
})
