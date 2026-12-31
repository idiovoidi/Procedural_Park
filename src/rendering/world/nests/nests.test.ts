import type { RegionId } from '@systems/evolution'
import { CRAFT_IDS, type Style } from '@systems/nests'
import type * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { Kit } from '../kit'
import { designNest, type NestLook, piecesAt, type Raising, raiseNest } from '.'

const REGIONS: RegionId[] = ['crossing', 'frost', 'plain', 'fen', 'wood']
const plain: Style = {
  scale: 0.4,
  tall: 0.5,
  twist: 0.5,
  neat: 0.5,
  trim: 0.5,
  perch: 0,
  clan: 0.3,
}
const look = (more: Partial<NestLook> = {}, style: Partial<Style> = {}): NestLook => ({
  craft: 'weave',
  region: 'wood',
  color: 0x88aa66,
  seed: 7,
  ...more,
  style: { ...plain, ...style },
})

function raise(at: NestLook, options: Raising = {}) {
  const kit = new Kit()
  const ends = raiseNest(kit, at, options)
  const mesh = kit.build('Home')
  const spots = mesh.geometry.getAttribute('position') as THREE.BufferAttribute
  const triangles = (mesh.geometry.index?.count ?? 0) / 3
  mesh.geometry.computeBoundingBox()
  const { min, max } = mesh.geometry.boundingBox as THREE.Box3
  return { ends, spots: spots.array as Float32Array, triangles, min, max }
}

const extremes: Array<Partial<Style>> = [
  { scale: 0, tall: 0, twist: 0, neat: 0, trim: 0, perch: 0, clan: 0 },
  { scale: 1, tall: 1, twist: 1, neat: 1, trim: 1, perch: 1, clan: 0.99 },
  { scale: 0.9, tall: 0.1, neat: 0, perch: 0.7, clan: 0.5 },
]

describe.each(CRAFT_IDS)('a home by %s', (craft) => {
  it('is a sound shape on the ground for every body and region, at every stage', () => {
    for (const [i, style] of extremes.entries()) {
      const region = REGIONS[(i + CRAFT_IDS.indexOf(craft)) % REGIONS.length]
      const at = look({ craft, region, seed: 31 + i }, style)
      const design = designNest(at)
      for (const stage of [0.15, 1, 2]) {
        const { spots, min, max } = raise(at, { stage, design })
        expect(spots.length).toBeGreaterThan(0)
        expect(spots.every(Number.isFinite)).toBe(true)
        expect(max.y).toBeLessThan(9)
        expect(min.y).toBeGreaterThan(-1.6)
        expect(Math.max(max.x, -min.x, max.z, -min.z)).toBeLessThan(8)
      }
    }
  })

  it('goes up piece by piece: every piece adds to what stands, and none is lost', () => {
    const at = look({ craft })
    const design = designNest(at)
    expect(design.home.length).toBeGreaterThan(8)
    expect(design.more.length).toBeGreaterThan(3)
    const { ends } = raise(at, { stage: 2, design, open: true })
    expect(ends).toHaveLength(design.home.length + design.more.length)
    for (let i = 1; i < ends.length; i++) expect(ends[i]).toBeGreaterThanOrEqual(ends[i - 1])
    // What stands half way is the start of the same list
    const whole = raise(at, { stage: 1, design, open: true })
    const half = raise(at, { stage: 0.5, design, open: true })
    expect(half.ends).toEqual(whole.ends.slice(0, piecesAt(design, 0.5)))
  })

  it('is the same every time for one seed, and different for another', () => {
    const [a, b, c] = [5, 5, 6].map((seed) => raise(look({ craft, seed })).spots)
    expect(a).toEqual(b)
    expect(a).not.toEqual(c)
  })

  it('falls down as it wears', () => {
    const at = look({ craft })
    const [fresh, old, ruin] = [0, 0.6, 0.97].map((wear) => raise(at, { wear, stage: 2 }))
    expect(old.max.y).toBeLessThanOrEqual(fresh.max.y)
    expect(ruin.triangles).toBeLessThan(fresh.triangles * 0.75)
    expect(ruin.max.y).toBeLessThan(fresh.max.y)
    expect(ruin.triangles).toBeGreaterThan(0)
  })

  it('has a light version for far off, about as large', () => {
    const at = look({ craft })
    const near = raise(at, { stage: 2 })
    const far = raise(at, { stage: 2, far: true })
    expect(far.triangles).toBeLessThan(4000)
    expect(far.triangles).toBeLessThan(near.triangles)
    expect(far.max.y).toBeGreaterThan(near.max.y * 0.7)
    expect(near.triangles).toBeLessThan(24_000)
  })

  it('has more room in it for a bigger builder', () => {
    const [small, big] = [0.1, 0.9].map((scale) => designNest(look({ craft }, { scale })))
    expect(big.radius).toBeGreaterThan(small.radius * 1.5)
  })
})

describe('a nest hung in a tree', () => {
  it('reaches up to the bough it is tied to and clears the ground', () => {
    const at = look({ branch: 4 }, { perch: 0.5, scale: 0.3 })
    const { min, max } = raise(at, { stage: 1 })
    expect(max.y).toBeGreaterThan(4)
    expect(max.y).toBeLessThan(5)
    expect(min.y).toBeGreaterThan(0.4)
  })
})
