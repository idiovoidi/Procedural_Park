import { type Kit, PAINT } from '@rendering/world/kit'
import * as THREE from 'three'

const LEATHER = 0x8a6238
const CUFF = 0x6b4a2b
const SLEEVE = PAINT.green

type At = [number, number, number]

/**
 * A gloved hand closed round a bar that runs along z, seen from behind, with the forearm going off
 * towards the elbow. `side` is 1 for a right hand, -1 for a left. `under` turns the hand round the
 * bar: 0 holds it from the side, 1 carries it from below.
 */
export function glove(
  kit: Kit,
  at: At,
  { side, thick, under = 0, arm }: { side: 1 | -1; thick: number; under?: number; arm: At }
): void {
  const finger = 0.0125
  kit.group({ at, turn: [0, 0, -side * under * 1.1] }, () => {
    // The palm lies against the outside of the bar
    const palm = new THREE.SphereGeometry(1, 16, 12).scale(0.02, 0.042, 0.047)
    kit.shape(palm, { at: [side * (thick + 0.014), -0.004, 0.004] }, LEATHER)
    const heel = new THREE.SphereGeometry(1, 14, 10).scale(0.026, 0.03, 0.03)
    kit.shape(heel, { at: [side * (thick + 0.018), -0.018, 0.034] }, LEATHER)
    // Four fingers go under it and up the far side
    for (let i = 0; i < 4; i++) {
      const r = thick + finger * 0.9
      const curl = new THREE.TorusGeometry(r, finger * (i === 3 ? 0.88 : 1), 8, 14, 3.5)
      const z = -0.036 + i * 0.0235
      const from = side > 0 ? Math.PI * 0.86 : -Math.PI * 0.98
      kit.shape(curl, { at: [0, 0, z], turn: [0, 0, from] }, LEATHER)
      for (const end of [from, from + 3.5]) {
        const tip = new THREE.SphereGeometry(finger * 1.02, 8, 6)
        kit.shape(tip, { at: [Math.cos(end) * r, Math.sin(end) * r, z] }, LEATHER)
      }
    }
    // The thumb over the top
    kit.bent(
      [
        [side * (thick + 0.024), 0.012, 0.03],
        [side * (thick + 0.012), thick + 0.012, 0.012],
        [-side * thick * 0.4, thick + 0.013, -0.016],
      ],
      0.0145,
      LEATHER,
      'paint'
    )
    kit.shape(
      new THREE.SphereGeometry(0.0148, 8, 6),
      { at: [-side * thick * 0.4, thick + 0.013, -0.016] },
      LEATHER
    )
  })
  // The wrist and forearm
  const start = new THREE.Vector3(at[0] + side * (thick + 0.02), at[1] - 0.02, at[2] + 0.03)
  const end = new THREE.Vector3(...arm)
  const way = end.clone().sub(start)
  const turn = new THREE.Euler().setFromQuaternion(
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize()),
    'YXZ'
  )
  const length = way.length()
  const piece = (from: number, to: number, r0: number, r1: number, hex: number) => {
    const mid = start.clone().addScaledVector(way, (from + to) / 2)
    const tube = new THREE.CylinderGeometry(r1, r0, length * (to - from), 16)
    kit.shape(tube, { at: [mid.x, mid.y, mid.z], turn: [turn.x, turn.y, turn.z] }, hex)
  }
  piece(0, 0.16, 0.026, 0.034, LEATHER)
  piece(0.13, 0.34, 0.043, 0.05, CUFF)
  piece(0.32, 0.36, 0.052, 0.052, PAINT.brass)
  piece(0.3, 1, 0.043, 0.062, SLEEVE)
}
