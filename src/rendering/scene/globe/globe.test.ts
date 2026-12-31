import { EXPEDITION_MAPS, HUB_ID } from '@systems/maps'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { GLOBE_SPOTS } from './globe-places'
import { HoloGlobe } from './HoloGlobe'
import { buildPlanet, direction } from './planet'

const site = { x: 3, y: 1, z: -4, scale: 0.5, onFountain: false }
const globe = () => new HoloGlobe({ value: 0 }, site)

describe('places on the globe', () => {
  it('has a place for home and every map, well apart from each other', () => {
    expect(GLOBE_SPOTS.map((s) => s.id)).toEqual([HUB_ID, ...EXPEDITION_MAPS.map((m) => m.id)])
    for (const a of GLOBE_SPOTS) {
      for (const b of GLOBE_SPOTS) {
        if (a === b) continue
        const apart = direction(a.lat, a.lon).angleTo(direction(b.lat, b.lon))
        expect(apart, `${a.id} ${b.id}`).toBeGreaterThan(0.6)
      }
    }
  })

  it("raises land under every place, in that place's own colour", () => {
    const { map, geometry } = buildPlanet(GLOBE_SPOTS)
    const { data, width, height } = map.image as unknown as {
      data: Uint8Array
      width: number
      height: number
    }
    for (const spot of GLOBE_SPOTS) {
      const i = Math.floor((spot.lon / 360) * width) % width
      const j = Math.floor((spot.lat / 180 + 0.5) * height)
      const k = (j * width + i) * 4
      expect(data[k + 3] / 255, spot.id).toBeGreaterThan(0.5)
      const own = new THREE.Color(spot.color)
      expect(Math.abs((data[k] / 255) ** 2 - own.r), spot.id).toBeLessThan(0.12)
    }
    expect(geometry.attributes.position.array.every(Number.isFinite)).toBe(true)
  })
})

describe('HoloGlobe', () => {
  it('brings a chosen place round to face whoever is looking, from any side', () => {
    const g = globe()
    const ball = g.getBall()
    for (const [dx, dz] of [
      [0, 8],
      [-6, -5],
    ]) {
      const eye = new THREE.Vector3(ball.x + dx, ball.y, ball.z + dz)
      for (const { id } of GLOBE_SPOTS) {
        g.choose(id)
        for (let t = 0; t < 80; t++) g.update(t * 0.1, eye)
        const spot = GLOBE_SPOTS.find((s) => s.id === id)
        const planet = g.group.getObjectByName('Hologram')?.parent as THREE.Object3D
        const at = planet
          .localToWorld(direction(spot?.lat ?? 0, spot?.lon ?? 0))
          .sub(planet.getWorldPosition(new THREE.Vector3()))
          .normalize()
        // It has come round to this side, whatever its height on the ball
        expect(Math.atan2(at.x, at.z), id).toBeCloseTo(Math.atan2(dx, dz), 0)
        at.multiplyScalar(ball.r).add(new THREE.Vector3(ball.x, ball.y, ball.z))
        const ray = new THREE.Ray(eye, at.sub(eye).normalize())
        expect(g.pick(ray), id).toBe(id)
      }
    }
  })

  it('knows when the crosshair is on it', () => {
    const g = globe()
    const ball = g.getBall()
    const from = new THREE.Vector3(ball.x, ball.y, ball.z + 6)
    expect(g.isHit(new THREE.Ray(from, new THREE.Vector3(0, 0, -1)))).toBe(true)
    expect(g.isHit(new THREE.Ray(from, new THREE.Vector3(1, 0, 0)))).toBe(false)
  })

  it('stays where a hand leaves it, and turns by itself when let go', () => {
    const g = globe()
    const eye = new THREE.Vector3(0, 2, 8)
    const planet = g.group.getObjectByName('Hologram')?.parent as THREE.Object3D
    g.choose('greenwood')
    for (let t = 0; t < 60; t++) g.update(t * 0.1, eye)
    g.spin(1)
    g.update(6.1, eye)
    const left = planet.rotation.y
    g.update(6.2, eye)
    expect(planet.rotation.y).toBeCloseTo(left, 6)
    g.choose(null)
    g.update(6.3, eye)
    expect(planet.rotation.y).toBeGreaterThan(left)
  })
})
