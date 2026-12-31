import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { buildPerson, MOVES, type MoveName, type PersonLook, PersonPose, rollLook } from '.'
import { BONE } from './skeleton'

/** A repeatable run of random numbers. */
function rolls(seed: number): () => number {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return s / 2147483647
  }
}
const at = (person: ReturnType<typeof buildPerson>, bone: keyof typeof BONE) =>
  person.bones[BONE[bone]].getWorldPosition(new THREE.Vector3())

describe('people', () => {
  it('come in many looks, the same one for the same roll', () => {
    const looks = Array.from({ length: 40 }, (_, i) => rollLook(rolls(i * 7919 + 13)))
    expect(new Set(looks.map((l) => JSON.stringify(l))).size).toBe(40)
    expect(new Set(looks.map((l) => l.hair.style)).size).toBeGreaterThan(4)
    for (const look of looks) {
      expect(look.height).toBeGreaterThan(1.5)
      expect(look.height).toBeLessThan(1.95)
    }
    expect(rollLook(rolls(5))).toEqual(rollLook(rolls(5)))
    expect(rollLook(rolls(5), { apron: 0x123456 }).outfit.apron).toBe(0x123456)
  })

  it('stand on the ground at their own height, facing +z, whole at either detail', () => {
    for (const seed of [3, 44, 505]) {
      const look: PersonLook = {
        ...rollLook(rolls(seed)),
        hair: { style: 'bald', color: 0 },
        headwear: { style: 'none', color: 0 },
      }
      const person = buildPerson(look)
      for (const detail of ['near', 'far'] as const) {
        person.setDetail(detail)
        const { geometry } = person.mesh
        geometry.computeBoundingBox()
        const box = geometry.boundingBox as THREE.Box3
        expect(box.min.y * person.size).toBeGreaterThan(-0.012)
        expect(box.min.y * person.size).toBeLessThan(0.02)
        expect(Math.abs(box.max.y * person.size - look.height)).toBeLessThan(0.05)
        for (const name of ['position', 'normal', 'color', 'skinWeight']) {
          expect(geometry.getAttribute(name).array.every(Number.isFinite), name).toBe(true)
        }
      }
      person.dispose()
    }
  })

  it('cost far less from far away', () => {
    const person = buildPerson(rollLook(rolls(9)))
    const triangles = () => (person.mesh.geometry.index?.count ?? 0) / 3
    const near = triangles()
    person.setDetail('far')
    expect(near).toBeLessThan(80_000)
    expect(triangles()).toBeLessThan(near * 0.35)
    person.dispose()
  })
})

describe('movement', () => {
  const person = buildPerson(rollLook(rolls(21)), 'far')
  const settle = (move: MoveName, seconds = 3, speed = 0) => {
    const pose = new PersonPose(person)
    pose.setMove(move)
    for (let i = 0; i < seconds * 30; i++) pose.update(1 / 30, speed / 30)
    person.mesh.updateMatrixWorld(true)
    return pose
  }

  it('never breaks a joint or loses a bone', () => {
    for (const move of Object.keys(MOVES) as MoveName[]) {
      settle(move, 2, 1.2)
      for (const bone of person.bones) {
        expect(bone.quaternion.length(), `${move} ${bone.name}`).toBeCloseTo(1, 4)
      }
      // Hands stay on the ends of the arms
      const { shoulder, elbow, wrist } = person.measures
      const arm =
        (Math.hypot(...shoulder.map((v, i) => v - elbow[i])) +
          Math.hypot(...elbow.map((v, i) => v - wrist[i]))) *
        person.size
      for (const side of ['R', 'L'] as const) {
        const reach = at(person, `arm${side}`).distanceTo(at(person, `hand${side}`))
        expect(reach, move).toBeLessThanOrEqual(arm + 1e-3)
      }
    }
  })

  it('puts both hands on the table it is told about', () => {
    const pose = new PersonPose(person)
    pose.table = 0.98
    pose.setMove('lean')
    for (let i = 0; i < 90; i++) pose.update(1 / 30)
    person.mesh.updateMatrixWorld(true)
    for (const hand of ['handR', 'handL'] as const) {
      const p = at(person, hand)
      expect(p.y).toBeGreaterThan(0.98)
      expect(p.y).toBeLessThan(1.06)
      expect(p.z).toBeGreaterThan(0.25)
    }
  })

  it('keeps the planted foot still while walking', () => {
    const pose = new PersonPose(person)
    pose.setMove('walk')
    const step = 0.02
    let slid = 0
    let steps = 0
    let last: THREE.Vector3 | null = null
    for (let i = 0; i < 400; i++) {
      pose.update(1 / 60, step)
      person.mesh.updateMatrixWorld(true)
      const foot = at(person, 'footR')
      // In the middle of its step the foot is flat and should move back just as fast as they walk
      const flat = foot.y < 0.093 * person.size && Math.abs(foot.z) < 0.2
      if (flat && last && i > 60) {
        slid = Math.max(slid, Math.abs(foot.z - last.z + step))
        steps++
      }
      last = flat ? foot : null
    }
    expect(steps).toBeGreaterThan(50)
    expect(slid).toBeLessThan(0.004)
  })

  it('looks where it is told, up to how far a neck turns', () => {
    const facing = () =>
      new THREE.Vector3(0, 0, 1).applyQuaternion(
        person.bones[BONE.head].getWorldQuaternion(new THREE.Quaternion())
      )
    const pose = settle('stand')
    pose.lookAt({ x: 2, y: 1.6, z: 2 })
    for (let i = 0; i < 90; i++) pose.update(1 / 30)
    person.mesh.updateMatrixWorld(true)
    expect(facing().x).toBeGreaterThan(0.4)
    pose.lookAt({ x: -2, y: 1.6, z: -9 })
    for (let i = 0; i < 90; i++) pose.update(1 / 30)
    person.mesh.updateMatrixWorld(true)
    expect(facing().x).toBeLessThan(-0.4)
    expect(facing().z).toBeGreaterThan(-0.3)
  })
})
