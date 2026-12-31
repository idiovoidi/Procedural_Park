import { fbm3 } from '@rendering/world/shape-noise'
import * as THREE from 'three'
import type { GlobeSpot } from './globe-places'

/** Size of the planet's map, in texels. Coasts are drawn from a height, so they stay sharp. */
const MAP_WIDTH = 384
const MAP_HEIGHT = 192
/** How far land stands off the sea, as a share of the radius. */
const RELIEF = 0.075
/** Radians round a place that are its own country. */
const COUNTRY = 0.46

/** A direction from latitude and longitude in degrees, matching a sphere's own uvs. */
export function direction(lat: number, lon: number, out = new THREE.Vector3()): THREE.Vector3 {
  const up = THREE.MathUtils.degToRad(lat)
  const round = THREE.MathUtils.degToRad(lon)
  return out.set(Math.cos(up) * Math.sin(round), Math.sin(up), Math.cos(up) * Math.cos(round))
}

interface Country {
  at: THREE.Vector3
  color: THREE.Color
}

/** Height of the planet at a spot (0.5 is the coast), and the colour of the land there. */
function survey(p: THREE.Vector3, countries: readonly Country[], color: THREE.Color): number {
  let height = 0.4 + fbm3(p.x * 1.7 + 4.2, p.y * 1.7, p.z * 1.7 + 9.1, 4) * 0.34
  let total = 0
  color.setRGB(0, 0, 0)
  for (const { at, color: own } of countries) {
    const away = Math.acos(Math.min(1, Math.max(-1, p.dot(at)))) / COUNTRY
    // Every place has land of its own to stand on, and shares the rest with its neighbours
    height += 0.24 * Math.exp(-away * away * 1.6)
    const pull = 1 / (0.05 + away ** 4)
    total += pull
    color.r += own.r * pull
    color.g += own.g * pull
    color.b += own.b * pull
  }
  color.multiplyScalar(1 / total)
  return Math.min(1, Math.max(0, height))
}

/** The planet's map (land colour, and height in alpha) and a ball with its land raised to match. */
export function buildPlanet(spots: readonly GlobeSpot[]): {
  map: THREE.DataTexture
  geometry: THREE.BufferGeometry
} {
  const countries = spots.map((s) => ({
    at: direction(s.lat, s.lon),
    color: new THREE.Color(s.color),
  }))
  const at = new THREE.Vector3()
  const color = new THREE.Color()
  const texels = new Uint8Array(MAP_WIDTH * MAP_HEIGHT * 4)
  for (let j = 0; j < MAP_HEIGHT; j++) {
    for (let i = 0; i < MAP_WIDTH; i++) {
      direction(((j + 0.5) / MAP_HEIGHT - 0.5) * 180, ((i + 0.5) / MAP_WIDTH) * 360, at)
      const height = survey(at, countries, color)
      const k = (j * MAP_WIDTH + i) * 4
      // Square roots keep the dark colours smooth in eight bits
      texels[k] = Math.sqrt(color.r) * 255
      texels[k + 1] = Math.sqrt(color.g) * 255
      texels[k + 2] = Math.sqrt(color.b) * 255
      texels[k + 3] = height * 255
    }
  }
  const map = new THREE.DataTexture(texels, MAP_WIDTH, MAP_HEIGHT)
  map.wrapS = THREE.RepeatWrapping
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearFilter
  map.needsUpdate = true

  const geometry = new THREE.SphereGeometry(1, 96, 56)
  const { position, uv } = geometry.attributes
  for (let i = 0; i < position.count; i++) {
    direction((uv.getY(i) - 0.5) * 180, uv.getX(i) * 360, at)
    const raised = Math.max(0, survey(at, countries, color) - 0.5)
    at.multiplyScalar(1 + raised * RELIEF * 2)
    position.setXYZ(i, at.x, at.y, at.z)
  }
  geometry.computeVertexNormals()
  return { map, geometry }
}
