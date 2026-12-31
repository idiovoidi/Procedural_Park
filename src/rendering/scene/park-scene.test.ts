import { GroundMap } from '@rendering/world/ground-map'
import { buildZoneFootprint, parkFootprints, signedDistance, WorldLayout } from '@systems/layout'
import { createHeightSampler, PARK_FLOOR_Y } from '@systems/terrain/terrain-height'
import { buildTrackPath, trackFootprints } from '@systems/track/track-path'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { layGround, ParkGarden } from './park-garden'
import { ParkStructures } from './park-structures'
import * as scenery from './scenery'
import { buildTrainTrack } from './structures/train-track'

const heightAt = createHeightSampler(42)

function hub() {
  const layout = new WorldLayout()
  const sites = parkFootprints()
  layout.add(...sites)
  const path = buildTrackPath(
    heightAt,
    7,
    sites.filter((f) => f.kind !== 'boundary')
  )
  layout.add(...trackFootprints(path.trackCurve, path.stations))
  return { layout, path }
}

/** Every plant in the garden, in world space. */
function plants(parent: THREE.Object3D): Array<{ kind: string; x: number; z: number }> {
  const m = new THREE.Matrix4()
  const found: Array<{ kind: string; x: number; z: number }> = []
  parent.traverse((o) => {
    if (!(o instanceof THREE.InstancedMesh)) return
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, m)
      found.push({ kind: o.name, x: m.elements[12], z: m.elements[14] })
    }
  })
  return found
}

describe('park garden', () => {
  const { layout, path } = hub()
  const parent = new THREE.Group()
  new ParkGarden(parent, layout, heightAt)

  it('plants the park but never on the rails, in a building or on bought land', () => {
    const grown = plants(parent)
    expect(grown.length).toBeGreaterThan(300)
    const track = layout.get('train-track')
    const zone = layout.get('build-zone')
    if (!track || !zone) throw new Error('layout is missing its track or build zone')
    for (const { x, z, kind } of grown) {
      expect(signedDistance(track.shape, x, z), kind).toBeGreaterThan(0)
      expect(signedDistance(zone.shape, x, z), kind).toBeGreaterThan(0)
      for (const building of layout.listByKind('building', 'station')) {
        expect(signedDistance(building.shape, x, z), `${kind} / ${building.label}`).toBeGreaterThan(
          -0.5
        )
      }
    }
  })

  it('makes room when the player buys more land', () => {
    layout.remove('build-zone')
    const bigger = buildZoneFootprint({ minX: -12, minZ: -12, maxX: 11, maxZ: 11 })
    layout.add(bigger)
    const grown = plants(parent)
    expect(grown.length).toBeGreaterThan(100)
    for (const { x, z, kind } of grown) {
      expect(signedDistance(bigger.shape, x, z), kind).toBeGreaterThan(0)
    }
  })

  it('is planted again round another track, such as a friend’s on a visit', () => {
    const { layout } = hub()
    const parent = new THREE.Group()
    new ParkGarden(parent, layout, heightAt)
    const other = buildTrackPath(
      heightAt,
      400,
      parkFootprints().filter((f) => f.kind !== 'boundary')
    )
    layout.add(...trackFootprints(other.trackCurve, other.stations))
    const grown = plants(parent)
    expect(grown.length).toBeGreaterThan(300)
    for (const rail of layout.listByKind('track', 'station')) {
      for (const { x, z, kind } of grown) {
        expect(signedDistance(rail.shape, x, z), `${kind} / ${rail.label}`).toBeGreaterThan(-0.5)
      }
    }
  })

  it('wears the ground where people and trains go', () => {
    const ground = new GroundMap(300)
    ground.fill(heightAt, () => ({ rock: 0, grass: 0.5 }))
    layGround(ground, layout, [])
    const onTrack = path.trackCurve.getPointAt(0.3)
    expect(ground.read(onTrack.x, onTrack.z, 'earth')).toBeGreaterThan(0.8)
    expect(ground.read(onTrack.x, onTrack.z, 'grass')).toBeLessThan(0.1)
    expect(ground.read(0, 45, 'paving')).toBeGreaterThan(0.9)
  })
})

describe('park structures', () => {
  it('stand on the park floor, each drawn in a handful of pieces', () => {
    const scene = new THREE.Scene()
    const park = new ParkStructures(scene)
    park.updateLabSign('Early bird')
    park.buildAll(scenery, heightAt)
    let meshes = 0
    scene.updateMatrixWorld(true)
    scene.traverse((o) => {
      if (o instanceof THREE.Mesh) meshes++
    })
    expect(meshes).toBeLessThan(60)
    expect(park.getLamps().length).toBeGreaterThan(8)
    for (const building of park.getStructures().children) {
      const box = new THREE.Box3().setFromObject(building)
      expect(Number.isFinite(box.min.y + box.max.y), building.name).toBe(true)
      expect(box.min.y, building.name).toBeLessThan(PARK_FLOOR_Y + 0.3)
    }
    park.dispose()
    expect(scene.children).toHaveLength(0)
  })

  it('lays the railway along the track the train follows', () => {
    const { path } = hub()
    const { group, lamps } = buildTrainTrack(path.trackCurve, heightAt, path.stations)
    const box = new THREE.Box3().setFromObject(group)
    const line = new THREE.Box3().setFromPoints(path.trackCurve.getSpacedPoints(200))
    expect(box.min.x).toBeLessThan(line.min.x)
    expect(box.max.z).toBeGreaterThan(line.max.z)
    expect(lamps.length).toBeGreaterThanOrEqual(path.stations.length)
  })

  it('takes the rails up without spoiling the paint they share with the buildings', () => {
    const { path } = hub()
    const scene = new THREE.Scene()
    const { group, dispose } = buildTrainTrack(path.trackCurve, heightAt, path.stations)
    scene.add(group)
    const freed: string[] = []
    const shared = scenery.surfaceMaterial()
    shared.addEventListener('dispose', () => freed.push('shared paint'))
    const bed = group.getObjectByName('RailBed') as THREE.Mesh
    bed.geometry.addEventListener('dispose', () => freed.push('bed'))
    dispose()
    expect(scene.children).toHaveLength(0)
    expect(freed).toEqual(['bed'])
  })
})
