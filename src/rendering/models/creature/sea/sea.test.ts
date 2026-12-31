import { crossover, gainTrait } from '@systems/creatures/genome/breed'
import { deriveAnatomy } from '@systems/creatures/genome/derive'
import { generateGenome, generateSeaGenome } from '@systems/creatures/genome/genome'
import { createSeededRandom } from '@systems/creatures/genome/random'
import { SEA_PLAN_IDS } from '@systems/creatures/genome/sea-plans'
import type { Genome } from '@systems/creatures/genome/types'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { openEdges, pieces } from '../mesh-checks'
import { buildCreatureModel, type CreatureModel } from '../model'
import { poseCreature } from '../pose'

const build = (genome: Genome, fine = true): CreatureModel =>
  buildCreatureModel(
    genome,
    deriveAnatomy(genome),
    (family) => createSeededRandom(genome.partSeeds[family]),
    fine
  )
const STILL = {
  time: 0,
  stride: 0,
  pace: 0,
  mouth: 0,
  blink: 0,
  lookYaw: 0,
  lookPitch: 0,
  eyeYaw: 0,
  eyePitch: 0,
  flap: 0,
  effort: 1,
  sway: 1,
}
const extent = (model: CreatureModel): number => {
  model.mesh.updateMatrixWorld(true)
  model.mesh.skeleton.update()
  model.mesh.computeBoundingBox()
  return model.mesh.boundingBox?.getSize(new THREE.Vector3()).length() ?? Number.NaN
}

describe('bodies of the sea', () => {
  it.each(SEA_PLAN_IDS)('%s: one sound skin that moves without tearing', (plan) => {
    const ray = new THREE.Raycaster(new THREE.Vector3(0, 0, 40), new THREE.Vector3(0, 0, -1))
    for (let seed = 1; seed <= 6; seed++) {
      const genome = generateSeaGenome(seed, plan)
      const model = build(genome)
      const label = `seed ${seed}`
      const { attributes, groups } = model.mesh.geometry
      expect(pieces(model), label).toBe(1)
      expect(openEdges(model), label).toBe(0)
      for (const name of ['position', 'normal', 'color', 'coat', 'skinWeight']) {
        expect(attributes[name].array.every(Number.isFinite), `${label} ${name}`).toBe(true)
      }
      expect(model.bones.length, label).toBeLessThan(128)
      expect(groups.reduce((sum, g) => sum + g.count, 0) / 3, label).toBeLessThan(34000)
      model.mesh.updateMatrixWorld(true)
      expect(ray.intersectObject(model.mesh), label).toHaveLength(1)

      const still = extent(model)
      for (let i = 0; i < 6; i++) {
        poseCreature(model, { ...STILL, time: i * 0.7, stride: i * 1.3, pace: 1, mouth: 1 })
        const size = extent(model)
        expect(size, `${label} at ${i}`).toBeGreaterThan(still * 0.55)
        expect(size, `${label} at ${i}`).toBeLessThan(still * 1.6)
      }
    }
  })

  it('grow in every build a mixed family can hand them, with parts from the land', () => {
    for (const [i, plan] of SEA_PLAN_IDS.entries()) {
      for (let seed = 0; seed < 5; seed++) {
        const land = generateGenome(seed * 31 + i)
        const child = crossover(generateSeaGenome(seed, plan), land, seed + i)
        const { genome } = gainTrait({ ...child, bodyPlan: child.bodyPlan }, seed)
        const model = build(genome, seed % 2 === 0)
        const at = model.mesh.geometry.getAttribute('position').array
        expect(at.every(Number.isFinite), `${genome.bodyPlan} ${seed}`).toBe(true)
        expect(model.skinTriangles).toBeGreaterThan(200)
      }
    }
  })
})
