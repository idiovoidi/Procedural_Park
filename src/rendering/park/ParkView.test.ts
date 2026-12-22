import { GroundMap } from '@rendering/world/ground-map'
import { PenGrid, type PropKind } from '@systems/park'
import * as THREE from 'three'
import { beforeAll, describe, expect, it } from 'vitest'
import { sceneryReady } from '../scene/scenery-loader'
import { ParkView } from './ParkView'

beforeAll(() => sceneryReady)

const KINDS: PropKind[] = [
  'toy',
  'shelter',
  'plant',
  'trough',
  'hopper',
  'bin',
  'collector',
  'silo',
  'valve',
  'farm',
  'den',
]

function setup() {
  const grid = new PenGrid()
  const scene = new THREE.Scene()
  const ground = new GroundMap(300)
  ground.fill(
    () => 0,
    () => ({ rock: 0, grass: 0.5 })
  )
  ground.keep()
  const view = new ParkView(scene, grid, () => 0, ground)
  return { grid, scene, ground, view }
}

describe('ParkView', () => {
  it('draws every kind of piece where the grid has it', () => {
    const { grid, scene, view } = setup()
    KINDS.forEach((kind, i) => {
      const cell = { x: (i % 6) - 3, z: Math.floor(i / 6) }
      expect(grid.addProp(cell, kind), kind).toBe(true)
    })
    expect(view.pieceCount()).toBeGreaterThanOrEqual(KINDS.length)
    scene.traverse((o) => {
      if (!(o instanceof THREE.InstancedMesh)) return
      expect(o.geometry.attributes.position.array.every(Number.isFinite)).toBe(true)
    })
  })

  it('puts fences on cell edges, in the same place a save brings them back to', () => {
    const { grid, scene } = setup()
    grid.addFence({ x: 0, z: 0, axis: 'h' })
    grid.addFence({ x: 0, z: 0, axis: 'v' }, { gate: true })
    const spots = (root: THREE.Object3D) => {
      const out: string[] = []
      const m = new THREE.Matrix4()
      root.traverse((o) => {
        if (!(o instanceof THREE.InstancedMesh)) return
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, m)
          out.push(`${o.name} ${m.elements.map((n) => n.toFixed(2)).join(' ')}`)
        }
      })
      return out.sort()
    }
    const before = spots(scene)
    expect(before.length).toBeGreaterThanOrEqual(2)

    const again = setup()
    again.grid.restore(JSON.parse(JSON.stringify(grid.serialize())))
    expect(spots(again.scene)).toEqual(before)
  })

  it('cuts the grass under what is built and lets it grow back', () => {
    const { grid, ground, view } = setup()
    const { x, z } = { x: 1, z: 1 }
    const before = ground.read(x, z, 'grass')
    grid.setWater({ x: 0, z: 0 }, 'deep')
    expect(ground.read(x, z, 'grass')).toBeLessThan(before / 2)
    grid.setWater({ x: 0, z: 0 }, 'none')
    expect(ground.read(x, z, 'grass')).toBeCloseTo(before, 2)
    view.dispose()
  })
})
