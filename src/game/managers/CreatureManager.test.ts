import * as THREE from 'three'
import { beforeAll, describe, expect, it } from 'vitest'
import { stubCanvasDocument } from '../../test-utils/stub-canvas'
import { CreatureManager } from './CreatureManager'

beforeAll(stubCanvasDocument)

type Deps = ConstructorParameters<typeof CreatureManager>

function makeManager() {
  const scene = new THREE.Scene()
  const curve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(-20, 0, 0),
      new THREE.Vector3(0, 0, 20),
      new THREE.Vector3(20, 0, 0),
      new THREE.Vector3(0, 0, -20),
    ],
    true
  )
  const stub = {} as never
  const stateManager = { updateCreaturesState: () => {} } as unknown as Deps[5]
  const parkStructures = { getLabPosition: () => new THREE.Vector3(5, 0, 5) } as unknown as Deps[6]
  const manager = new CreatureManager(scene, curve, stub, stub, stub, stateManager, parkStructures)
  return { manager, scene }
}

describe('CreatureManager experiment creature', () => {
  it('rerolls only the lab creature and leaves the wild ones alone', () => {
    const { manager, scene } = makeManager()
    manager.spawnCreatures()
    manager.spawnExperimentCreature()
    const wild = [...manager.getCreatures()]
    const before = manager.getExperimentCreature()
    expect(before).not.toBeNull()

    const after = manager.rerollExperimentCreature()

    expect(after).not.toBeNull()
    expect(after).not.toBe(before)
    expect(manager.getCreatures()).toEqual(wild)
    expect(scene.children).not.toContain(before?.group)
    expect(scene.children).toContain(after?.group)
  })

  it('never leaves two lab creatures in the scene', () => {
    const { manager, scene } = makeManager()
    manager.spawnExperimentCreature()
    manager.spawnExperimentCreature()
    manager.rerollExperimentCreature()
    expect(scene.children).toHaveLength(1)
  })
})
