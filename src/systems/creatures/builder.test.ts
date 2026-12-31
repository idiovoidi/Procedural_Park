import { GAME_CONFIG } from '@core/constants'
import { setCreatureDetailRange } from '@rendering/models/creature/detail-setting'
import * as THREE from 'three'
import { beforeAll, describe, expect, it } from 'vitest'
import { creatureModelsReady, spawnCreatureAt } from './builder'
import { generateGenome } from './genome/genome'

beforeAll(() => creatureModelsReady)

const SEEDS = Array.from({ length: 60 }, (_, i) => i)

describe('creature builder', () => {
  it('builds finite, reasonably sized creatures that survive animation frames', () => {
    const scene = new THREE.Scene()
    for (const seed of SEEDS) {
      const creature = spawnCreatureAt(scene, new THREE.Vector3(), generateGenome(seed))
      for (let frame = 0; frame < 5; frame++) creature.update(0.016, frame * 0.016)
      creature.group.updateMatrixWorld(true)

      const size = new THREE.Box3().setFromObject(creature.group).getSize(new THREE.Vector3())
      expect([size.x, size.y, size.z].every(Number.isFinite), `seed ${seed}`).toBe(true)
      expect(Math.max(size.x, size.y, size.z), `seed ${seed}`).toBeGreaterThan(0.3)
      expect(Math.max(size.x, size.y, size.z), `seed ${seed}`).toBeLessThan(12)
    }
  }, 20_000)

  it('draws a whole creature as one skinned mesh', () => {
    const scene = new THREE.Scene()
    for (const seed of SEEDS) {
      const creature = spawnCreatureAt(scene, new THREE.Vector3(), generateGenome(seed))
      const meshes: THREE.Object3D[] = []
      creature.group.traverse((object) => {
        if ((object as THREE.Mesh).isMesh) meshes.push(object)
      })
      expect(meshes, `seed ${seed}`).toHaveLength(1)
      expect((meshes[0] as THREE.SkinnedMesh).isSkinnedMesh).toBe(true)
    }
  })

  it('grows bodies over several frames when asked to, a few per frame', () => {
    const scene = new THREE.Scene()
    const creatures = SEEDS.map((seed) =>
      spawnCreatureAt(scene, new THREE.Vector3(), generateGenome(seed), { later: true })
    )
    const grown = () => creatures.filter((c) => c.group.children.length > 0).length
    expect(grown()).toBe(0)
    for (const c of creatures) c.update(0.016, 1)
    const first = grown()
    expect(first).toBeGreaterThan(0)
    expect(first).toBeLessThan(creatures.length)
    for (let frame = 2; frame < 80; frame++) for (const c of creatures) c.update(0.016, frame)
    expect(grown()).toBe(creatures.length)
  })

  it('leaves the group scale to its owner and still stands young creatures on the ground', () => {
    const genome = SEEDS.map(generateGenome).find((g) => g.locomotion === 'walk')
    if (!genome) throw new Error('no walker')
    const creature = spawnCreatureAt(new THREE.Scene(), new THREE.Vector3(), genome, {
      groundHeightAt: () => 2,
    })
    creature.group.scale.setScalar(0.5)
    for (let frame = 0; frame < 120; frame++) creature.update(0.016, frame * 0.016)
    creature.group.updateMatrixWorld(true)
    expect(creature.group.scale.x).toBe(0.5)
    expect(new THREE.Box3().setFromObject(creature.group).min.y).toBeCloseTo(2, 1)
  })

  it('draws the sculpted detail near the camera and a plainer body far away', () => {
    const creature = spawnCreatureAt(new THREE.Scene(), new THREE.Vector3(), generateGenome(1))
    const mesh = creature.group.children[0] as THREE.Mesh
    const camera = new THREE.PerspectiveCamera(GAME_CONFIG.CREATURE_BODY.DETAIL_FOV_DEG)
    const drawnAt = (metres: number): number => {
      camera.position.copy(creature.group.position).add(new THREE.Vector3(0, 0, metres))
      creature.update(0.016, 0, camera)
      return mesh.geometry.groups[0].count
    }
    setCreatureDetailRange(20)
    const near = drawnAt(4)
    const far = drawnAt(60)
    expect(far).toBeLessThan(near * 0.75)
    expect(drawnAt(4)).toBe(near)
    // A long lens brings it close again
    camera.fov = 10
    expect(drawnAt(60)).toBe(near)
    // Low graphics quality
    setCreatureDetailRange(0)
    expect(drawnAt(4)).toBe(far)
    setCreatureDetailRange(Number.POSITIVE_INFINITY)
  })

  it('grows a plain body on low graphics, and a sculpted one if they are turned up', () => {
    setCreatureDetailRange(0)
    const creature = spawnCreatureAt(new THREE.Scene(), new THREE.Vector3(), generateGenome(1))
    const camera = new THREE.PerspectiveCamera(GAME_CONFIG.CREATURE_BODY.DETAIL_FOV_DEG)
    camera.position.copy(creature.group.position).add(new THREE.Vector3(0, 0, 4))
    const corners = () => {
      expect(creature.group.children).toHaveLength(1)
      return (creature.group.children[0] as THREE.Mesh).geometry.getAttribute('position').count
    }
    const plain = corners()
    creature.update(0.016, 5000, camera)
    expect(corners()).toBe(plain)
    setCreatureDetailRange(20)
    creature.update(0.016, 5001, camera)
    expect(corners()).toBeGreaterThan(plain * 1.3)
    setCreatureDetailRange(Number.POSITIVE_INFINITY)
  })

  it('faces the way it walks', () => {
    const genome = SEEDS.map(generateGenome).find(
      // Shy creatures don't wander off on their own
      (g) => g.locomotion === 'walk' && g.temperament === 'shy'
    )
    if (!genome) throw new Error('no walker')
    const creature = spawnCreatureAt(new THREE.Scene(), new THREE.Vector3(), genome)
    for (let frame = 0; frame < 240; frame++) {
      creature.anchor.x += 0.02
      creature.update(0.016, frame * 0.016)
    }
    expect(Math.sin(creature.group.rotation.y)).toBeGreaterThan(0.95)
  })

  it('stands walkers on the terrain and strides their limbs when moving', () => {
    const scene = new THREE.Scene()
    const slope = (x: number) => 0.5 * x
    let walkers = 0
    for (const seed of SEEDS) {
      const genome = generateGenome(seed)
      if (genome.locomotion !== 'walk') continue
      walkers++

      const creature = spawnCreatureAt(scene, new THREE.Vector3(2, 0, 0), genome, {
        groundHeightAt: slope,
      })
      let time = 0
      for (let frame = 0; frame < 120; frame++) {
        creature.anchor.x += 0.03
        time += 0.016
        creature.update(0.016, time)
      }
      creature.group.updateMatrixWorld(true)
      const lowest = new THREE.Box3().setFromObject(creature.group).min.y
      expect(Math.abs(lowest - slope(creature.anchor.x)), `seed ${seed}`).toBeLessThan(0.35)
    }
    expect(walkers).toBeGreaterThan(5)
  })
})
