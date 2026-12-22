import type { Kit } from '@rendering/world/kit'
import type { LampSpot } from '@rendering/world/lamps'
import * as THREE from 'three'

/** A finished structure: what to add to the scene, its lamps, and anything it moves each frame. */
export interface Structure {
  group: THREE.Group
  /** In world space. */
  lamps: LampSpot[]
  animate?: (time: number) => void
}

/** Set a kit's mesh (and any extra parts) down at a site, and carry its lamps there too. */
export function setDown(
  name: string,
  kit: Kit,
  site: { x: number; z: number; rot: number; y?: number },
  extras: THREE.Object3D[] = []
): Structure {
  const group = new THREE.Group()
  group.name = name
  group.add(kit.build(`${name}Body`), ...extras)
  group.position.set(site.x, site.y ?? 0, site.z)
  group.rotation.y = site.rot
  group.updateMatrixWorld(true)
  const at = new THREE.Vector3()
  const lamps = kit.lamps.map((lamp) => {
    at.set(lamp.x, lamp.y, lamp.z).applyMatrix4(group.matrix)
    return { ...lamp, x: at.x, y: at.y, z: at.z }
  })
  return { group, lamps }
}
