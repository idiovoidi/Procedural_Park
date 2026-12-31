import { GroundMap } from '@rendering/world/ground-map'
import { buildZoneFootprint, parkFootprints, signedDistance, WorldLayout } from '@systems/layout'
import { createHeightSampler, PARK_FLOOR_Y } from '@systems/terrain/terrain-height'
import { Railway } from '@systems/track'
import { Train, VEHICLES } from '@systems/track/Train'
import { buildTrackPath, STATION_SIDE_OFFSET, trackFootprints } from '@systems/track/track-path'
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

describe('the park train', () => {
  // A track the game would really lay: no kinks
  const sites = parkFootprints().filter((f) => f.kind !== 'boundary' && f.kind !== 'build-zone')
  const path = new Railway(heightAt, sites, buildZoneFootprint(), 7).getPath()
  const train = new Train(path)
  const model = scenery.buildTrain()
  const wheels = model.group.getObjectByName('TrainWheels') as THREE.InstancedMesh

  it('keeps every wheel on the rails all the way round', () => {
    const m = new THREE.Matrix4()
    const at = new THREE.Vector3()
    const line = path.trackCurve.getSpacedPoints(4000)
    for (let lap = 0; lap < 60; lap++) {
      train.setPath({ ...path }, lap / 60)
      model.update(train, 0)
      VEHICLES.forEach((v, i) => {
        for (const end of [0, 1]) {
          wheels.getMatrixAt(i * 2 + end, m)
          at.setFromMatrixPosition(m)
          // Rail heads are 0.3 above the line and the axle a wheel's radius above them
          at.y -= 0.3 + v.wheelRadius
          const off = Math.min(...line.map((p) => p.distanceTo(at)))
          expect(off, `${v.kind} at ${lap}/60`).toBeLessThan(0.1)
        }
      })
    }
  })

  it('is no wider than the gap beside a platform and no taller than a halt’s roof', () => {
    const size = new THREE.Vector3()
    for (const name of ['TrainEngine', 'TrainCoaches', 'TrainWagon']) {
      const body = model.group.getObjectByName(name) as THREE.InstancedMesh
      body.geometry.computeBoundingBox()
      const box = body.geometry.boundingBox as THREE.Box3
      expect(Math.max(box.max.x, -box.min.x), name).toBeLessThan(STATION_SIDE_OFFSET - 1.7 - 0.35)
      expect(box.min.y, name).toBeGreaterThan(0)
      expect(box.getSize(size).y, name).toBeLessThan(3.1)
    }
  })

  it('carries its lamps along with it', () => {
    train.setPath({ ...path }, 0.2)
    model.update(train, 0)
    const lamps = [...model.lamps]
    const before = lamps.map(({ x, z }) => ({ x, z }))
    train.setPath({ ...path }, 0.6)
    model.update(train, 0)
    expect(model.lamps).toEqual(lamps)
    lamps.forEach((lamp, i) => {
      expect(Math.hypot(lamp.x - before[i].x, lamp.z - before[i].z)).toBeGreaterThan(20)
    })
  })

  it('frees its shapes and leaves the shared paint alone', () => {
    const scene = new THREE.Scene()
    const made = scenery.buildTrain()
    scene.add(made.group)
    const freed = new Set<string>()
    made.group.traverse((o) => {
      if (o instanceof THREE.InstancedMesh) {
        o.geometry.addEventListener('dispose', () => freed.add(o.name))
        o.material.addEventListener('dispose', () => freed.add('shared paint'))
      }
    })
    made.dispose()
    expect(scene.children).toHaveLength(0)
    expect(freed.size).toBe(5)
    expect(freed.has('shared paint')).toBe(false)
  })
})
