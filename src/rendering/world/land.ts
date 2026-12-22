import * as THREE from 'three'
import { createGroundMaterial } from './ground'

/** Quads along each side of the land. */
const SEGMENTS = 200

/** The land as one mesh, corner heights straight from the height function. */
export function buildLand(
  mapSize: number,
  heightAt: (x: number, z: number) => number,
  segments = SEGMENTS
): THREE.Mesh {
  const half = mapSize / 2
  const side = segments + 1
  const positions = new Float32Array(side * side * 3)
  for (let j = 0; j < side; j++) {
    for (let i = 0; i < side; i++) {
      const x = (i / segments) * mapSize - half
      const z = (j / segments) * mapSize - half
      positions.set([x, heightAt(x, z), z], (j * side + i) * 3)
    }
  }
  const indices = new Uint32Array(segments * segments * 6)
  let n = 0
  for (let j = 0; j < segments; j++) {
    for (let i = 0; i < segments; i++) {
      const a = j * side + i
      const c = a + side
      // Wound counter-clockwise when viewed from above (+Y)
      indices.set([a, c, a + 1, a + 1, c, c + 1], n)
      n += 6
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setIndex(new THREE.BufferAttribute(indices, 1))
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  const mesh = new THREE.Mesh(geometry, createGroundMaterial())
  mesh.name = 'TerrainSurface'
  mesh.receiveShadow = true
  // After what stands on it, so ground hidden behind things costs nothing
  mesh.renderOrder = 1
  return mesh
}
