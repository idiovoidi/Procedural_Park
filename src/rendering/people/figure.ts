import type { Job } from '@systems/staff'
import type { Act } from '@systems/staff/crew/worker'
import * as THREE from 'three'

/** What the crew needs of a person's body. */
export interface WorkerFigure {
  readonly group: THREE.Group
  /** Pose for this moment: what they are doing and for how long, and metres walked so far. */
  pose(act: Act, actTime: number, walked: number): void
  dispose(): void
}

export interface WorkerLook {
  /** Picks the face, build, hair and so on. */
  seed: number
  job: Job
  level: number
}

const SHIRT: Record<Job, number> = { keeper: 0x4c6b3c, groomer: 0xb06a3a, vet: 0xe9ece6 }
const SKIN = [0xf0c8a0, 0xd9a577, 0xa8714a, 0x7a4c30, 0x553322]
const HAIR = [0x2a1c14, 0x5a3b22, 0x9c6b34, 0x1b1b1f, 0x8c8a86]

/** A plain stand-in figure, used until the park's person model is here. */
export function buildStandIn({ seed, job }: WorkerLook): WorkerFigure {
  const group = new THREE.Group()
  const made: Array<{ dispose(): void }> = []
  const part = (
    geometry: THREE.BufferGeometry,
    color: number,
    at: [number, number, number],
    to: THREE.Object3D = group
  ) => {
    const material = new THREE.MeshStandardMaterial({ color, roughness: 0.85 })
    made.push(geometry, material)
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(...at)
    mesh.castShadow = true
    to.add(mesh)
    return mesh
  }
  const skin = SKIN[seed % SKIN.length]
  part(new THREE.CapsuleGeometry(0.19, 0.34, 4, 10), SHIRT[job], [0, 1.18, 0])
  part(new THREE.SphereGeometry(0.135, 14, 10), skin, [0, 1.63, 0])
  part(
    new THREE.SphereGeometry(0.15, 14, 8, 0, 6.3, 0, 1.6),
    HAIR[(seed >> 3) % HAIR.length],
    [0, 1.66, -0.015]
  )
  const limb = (x: number, y: number, length: number, radius: number, color: number) => {
    const pivot = new THREE.Group()
    pivot.position.set(x, y, 0)
    group.add(pivot)
    part(new THREE.CapsuleGeometry(radius, length, 4, 8), color, [0, -length / 2 - 0.03, 0], pivot)
    return pivot
  }
  const legs = [limb(-0.1, 0.88, 0.72, 0.08, 0x4a4036), limb(0.1, 0.88, 0.72, 0.08, 0x4a4036)]
  const arms = [limb(-0.25, 1.4, 0.5, 0.055, skin), limb(0.25, 1.4, 0.5, 0.055, skin)]
  return {
    group,
    pose(act, t, walked) {
      const stride = act === 'walk' || act === 'climb' ? Math.sin(walked * 4.2) * 0.5 : 0
      legs[0].rotation.x = stride
      legs[1].rotation.x = -stride
      arms[0].rotation.set(-stride * 0.8, 0, -0.08)
      arms[1].rotation.set(stride * 0.8, 0, 0.08)
      const swing = Math.sin(t * 3.4)
      const low = act === 'gather' || act === 'listen' ? 0.35 : 0
      group.children[0].rotation.x = low
      if (act === 'pour') for (const a of arms) a.rotation.x = -1.1 + swing * 0.12
      if (act === 'gather') for (const a of arms) a.rotation.x = -1 + swing * 0.3
      if (act === 'pat' || act === 'brush') arms[1].rotation.x = -1.2 + swing * 0.3
      if (act === 'listen') arms[1].rotation.x = -1.3
      if (act === 'shrug') {
        arms[0].rotation.set(-0.5, 0, -0.5)
        arms[1].rotation.set(-0.5, 0, 0.5)
      }
    },
    dispose() {
      for (const m of made) m.dispose()
    },
  }
}
