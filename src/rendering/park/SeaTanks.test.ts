import { ResidentManager } from '@game/managers'
import { generateGenome, generateSeaGenome } from '@systems/creatures/genome'
import { type Cell, PenGrid } from '@systems/park'
import { Roster } from '@systems/roster'
import * as THREE from 'three'
import { beforeAll, describe, expect, it } from 'vitest'
import { sceneryReady } from '../scene/scenery-loader'
import { SeaTanks } from './SeaTanks'

beforeAll(() => sceneryReady)

const L: Cell[] = [
  { x: 0, z: 0 },
  { x: 1, z: 0 },
  { x: 0, z: 1 },
]
const tanksIn = (scene: THREE.Object3D) => scene.children.filter((o) => o.name === 'SeaTank')

describe('SeaTanks', () => {
  it('walls in the deep water, whatever its shape, and takes the glass away again', () => {
    const scene = new THREE.Scene()
    const tanks = new SeaTanks(scene, (x) => x * 0.01)
    tanks.sync(new Map([['a', L]]))
    expect(tanksIn(scene)).toHaveLength(1)
    const box = new THREE.Box3().setFromObject(tanksIn(scene)[0])
    expect(box.min.x).toBeGreaterThan(-0.05)
    expect(box.max.x).toBeLessThan(4.05)
    expect(box.max.z).toBeLessThan(4.05)
    tanksIn(scene)[0].traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      expect(o.geometry.attributes.position.array.every(Number.isFinite)).toBe(true)
    })
    const before = tanksIn(scene)[0]
    tanks.sync(new Map([['a', L]]))
    expect(tanksIn(scene)[0]).toBe(before) // nothing changed, nothing rebuilt
    tanks.sync(new Map([['a', L.slice(0, 2)]]))
    expect(tanksIn(scene)[0]).not.toBe(before)
    tanks.sync(new Map([['a', []]]))
    expect(tanksIn(scene)).toHaveLength(0)
  })
})

describe('sea creatures at home', () => {
  const setup = () => {
    const grid = new PenGrid()
    for (let i = 0; i < 3; i++) {
      grid.addFence({ x: i, z: 0, axis: 'h' })
      grid.addFence({ x: i, z: 3, axis: 'h' })
      grid.addFence({ x: 0, z: i, axis: 'v' })
      grid.addFence({ x: 3, z: i, axis: 'v' })
    }
    const pen = grid.getPens()[0].id
    const roster = new Roster()
    const scene = new THREE.Scene()
    const camera = { camera: new THREE.PerspectiveCamera() } as never
    const residents = new ResidentManager({ scene, roster, grid, camera, heightAt: () => 0 })
    return { grid, pen, roster, scene, residents }
  }

  it('turn a pond into a tank, and only they do', async () => {
    const { grid, pen, roster, scene, residents } = setup()
    for (const cell of L) grid.setWater(cell, 'deep')
    const fish = Array.from({ length: 400 }, (_, i) => generateGenome(i)).find(
      (g) => g.locomotion === 'swim' && g.temperament === 'curious' && g.size !== 'huge'
    )
    if (!fish) throw new Error('no fish')
    roster.assignToPen(roster.add(fish).id, pen)
    expect(residents.count()).toBe(1)
    expect(tanksIn(scene)).toHaveLength(0) // yesterday's ponds stay as they were

    const ray = roster.add({
      ...generateSeaGenome(3, 'ray'),
      temperament: 'curious',
      size: 'small',
    })
    roster.assignToPen(ray.id, pen)
    expect(tanksIn(scene)).toHaveLength(1)
    for (let i = 0; i < 300; i++) residents.update(0.05, i * 0.05)
    for (const { group } of residents.getInstances()) {
      expect(group.position.x).toBeLessThan(4)
      expect(group.position.y).toBeGreaterThan(0)
      expect(group.position.y).toBeLessThan(3.2)
    }

    residents.setVisible(false)
    expect(tanksIn(scene)[0].visible).toBe(false)
    residents.setVisible(true)
    roster.assignToPen(ray.id, null)
    expect(tanksIn(scene)).toHaveLength(0)
    expect(residents.count()).toBe(1)
    residents.dispose()
  })

  it('manage without a tank until there is deep water', () => {
    const { grid, pen, roster, scene, residents } = setup()
    const jelly = roster.add({ ...generateSeaGenome(3, 'jelly'), temperament: 'curious' })
    roster.assignToPen(jelly.id, pen)
    residents.update(0.05, 1)
    expect(tanksIn(scene)).toHaveLength(0)
    grid.setWater({ x: 1, z: 1 }, 'deep')
    expect(tanksIn(scene)).toHaveLength(1)
    residents.dispose()
    expect(tanksIn(scene)).toHaveLength(0)
  })
})
