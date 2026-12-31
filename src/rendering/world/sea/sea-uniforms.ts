import * as THREE from 'three'

/** What the sea's own shaders are told by `SeaView`: the water, and the sky it looks out on. */
export const seaUniforms = {
  /** Light in the water near the surface. */
  uWater: { value: new THREE.Color() },
  uZenith: { value: new THREE.Color() },
  uHorizon: { value: new THREE.Color() },
  uSun: { value: new THREE.Color() },
  uSunFrom: { value: new THREE.Vector3(0, 1, 0) },
}
