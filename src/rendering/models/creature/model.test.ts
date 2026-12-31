import { crossover, gainTrait, mutate } from '@systems/creatures/genome/breed'
import { deriveAnatomy } from '@systems/creatures/genome/derive'
import { generateGenome } from '@systems/creatures/genome/genome'
import { createSeededRandom } from '@systems/creatures/genome/random'
import type { BodyPlanId, Genome } from '@systems/creatures/genome/types'
import * as THREE from 'three'
import { beforeAll, describe, expect, it } from 'vitest'
import { injectCoat } from './material'
import { buildCreatureModel, type CreatureModel, showDetail } from './model'
import { type PoseInput, poseCreature } from './pose'

function build(genome: Genome): CreatureModel {
  return buildCreatureModel(genome, deriveAnatomy(genome), (family) =>
    createSeededRandom(genome.partSeeds[family])
  )
}

const grown = new Map<number, CreatureModel>()
/** The same body again for tests that only look at it, since growing one is the slow part. */
function look(genome: Genome): CreatureModel {
  const model = grown.get(genome.seed) ?? build(genome)
  grown.set(genome.seed, model)
  return model
}

/** The first `count` wild genomes of every body plan. */
function genomesByPlan(count: number): Map<BodyPlanId, Genome[]> {
  const plans = new Map<BodyPlanId, Genome[]>()
  for (let seed = 0; seed < 400; seed++) {
    const genome = generateGenome(seed)
    const list = plans.get(genome.bodyPlan) ?? []
    if (list.length < count) list.push(genome)
    plans.set(genome.bodyPlan, list)
  }
  return plans
}

const PLANS = genomesByPlan(6)
const SAMPLE = [...PLANS.values()].flat()
const STILL: PoseInput = {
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

/** How many separate pieces the triangles fall into, joining corners at the same place. */
function pieces(model: CreatureModel): number {
  const index = model.mesh.geometry.index as THREE.BufferAttribute
  const position = model.mesh.geometry.getAttribute('position')
  const at = new Map<string, number>()
  const parent: number[] = []
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]]
      i = parent[i]
    }
    return i
  }
  const node = (v: number): number => {
    const key = [position.getX(v), position.getY(v), position.getZ(v)]
      .map((n) => n.toFixed(5))
      .join()
    let id = at.get(key)
    if (id === undefined) {
      id = parent.length
      parent.push(id)
      at.set(key, id)
    }
    return id
  }
  for (let t = 0; t < model.skinTriangles; t++) {
    const [a, b, c] = [0, 1, 2].map((k) => find(node(index.getX(t * 3 + k))))
    parent[b] = a
    parent[find(c)] = find(a)
  }
  return new Set(parent.map((_, i) => find(i))).size
}

/** Edges of the skin that don't have a triangle on each side, joining corners at the same place. */
function openEdges(model: CreatureModel): number {
  const index = model.mesh.geometry.index as THREE.BufferAttribute
  const p = model.mesh.geometry.getAttribute('position').array
  const spots = new Map<string, number>()
  const spot = (i: number): number => {
    const v = index.getX(i) * 3
    const key = `${Math.round(p[v] * 1e5)},${Math.round(p[v + 1] * 1e5)},${Math.round(p[v + 2] * 1e5)}`
    const id = spots.get(key) ?? spots.size
    spots.set(key, id)
    return id
  }
  const uses = new Map<number, number>()
  for (let t = 0; t < model.skinTriangles * 3; t += 3) {
    const ids = [spot(t), spot(t + 1), spot(t + 2)]
    for (let e = 0; e < 3; e++) {
      const [a, b] = [ids[e], ids[(e + 1) % 3]]
      if (a === b) continue
      const key = Math.min(a, b) * 1e6 + Math.max(a, b)
      uses.set(key, (uses.get(key) ?? 0) + 1)
    }
  }
  return [...uses.values()].filter((n) => n % 2 === 1).length
}

// Growing the sample is the slow part, so it isn't counted against the first test that looks
beforeAll(() => {
  for (const genome of SAMPLE) look(genome)
}, 30_000)

describe('creature model', () => {
  it('covers every body plan', () => {
    expect(PLANS.size).toBe(8)
  })

  it('grows one unbroken skin over the whole body', () => {
    for (const genome of SAMPLE) {
      expect(pieces(look(genome)), `seed ${genome.seed} ${genome.bodyPlan}`).toBe(1)
    }
  })

  it('builds sound, fully bound meshes within budget', () => {
    let triangles = 0
    for (const genome of SAMPLE) {
      const label = `seed ${genome.seed} ${genome.bodyPlan}`
      const { mesh, bones, detail } = look(genome)
      const { index, attributes, groups } = mesh.geometry
      if (!index) throw new Error('no index')
      for (const name of ['position', 'normal', 'color', 'coat', 'lip', 'skinWeight']) {
        expect(attributes[name].array.every(Number.isFinite), `${label} ${name}`).toBe(true)
      }
      const count = attributes.position.count
      const { skinIndex, skinWeight, normal } = attributes
      for (let v = 0; v < count; v += 7) {
        const total =
          skinWeight.getX(v) + skinWeight.getY(v) + skinWeight.getZ(v) + skinWeight.getW(v)
        expect(total, label).toBeCloseTo(1, 4)
        expect(Math.max(skinIndex.getX(v), skinIndex.getY(v), skinIndex.getZ(v))).toBeLessThan(
          bones.length
        )
        expect(Math.hypot(normal.getX(v), normal.getY(v), normal.getZ(v)), label).toBeCloseTo(1, 3)
      }
      expect(Math.max(...index.array.slice(0, 9999)), label).toBeLessThan(count)
      // Close up; the plainer body for far away is a run of the same index that isn't drawn then
      const drawn = groups.reduce((sum, group) => sum + group.count, 0) / 3
      expect(drawn, label).toBeLessThan(26000)
      triangles += drawn
      expect(detail.far.count, label).toBeLessThanOrEqual(detail.near.count)
      // One draw call for the body, one more for thin parts such as wing skin
      expect((mesh.material as THREE.Material[]).length).toBeLessThanOrEqual(2)
    }
    expect(triangles / SAMPLE.length).toBeLessThan(13000)
  })

  it('gives the same genome the same body every time', () => {
    for (const plan of PLANS.values()) {
      const [a, b] = [build(plan[0]), build(structuredClone(plan[0]))]
      const read = (m: CreatureModel, name: string) => m.mesh.geometry.getAttribute(name).array
      for (const name of ['position', 'color', 'skinIndex']) {
        expect(read(a, name)).toEqual(read(b, name))
      }
    }
  })

  it('builds saved creatures of every torso shape and body type', () => {
    const torsos = [
      'sphere',
      'ellipsoid',
      'capsule',
      'box',
      'crystal',
      'cloud',
      'segmented',
      'sculpted',
    ] as const
    const types = ['chubby', 'sleek', 'muscular', 'lanky', 'compact', 'bulky'] as const
    for (const plan of PLANS.values()) {
      for (const [i, torsoShape] of torsos.entries()) {
        const genome = { ...plan[0], torsoShape, bodyType: types[i % types.length] }
        const { mesh } = build(genome)
        expect(mesh.geometry.getAttribute('position').count).toBeGreaterThan(500)
      }
    }
  })

  it('grows bodies for bred lines, mutations and traits neither parent had', () => {
    let line = SAMPLE
    for (let generation = 0; generation < 3; generation++) {
      line = line.map((parent, i) => {
        const mate = line[(i * 7 + 5) % line.length]
        const child = mutate(crossover(parent, mate, i + generation * 100), 0.4, i)
        return generation === 2 ? gainTrait(child, i).genome : child
      })
    }
    for (const genome of line) {
      const model = build(genome)
      const position = model.mesh.geometry.getAttribute('position').array
      expect(position.every(Number.isFinite), genome.bodyPlan).toBe(true)
      expect(model.skinTriangles, genome.bodyPlan).toBeGreaterThan(200)
      // Insects have one pair of big compound eyes, which are part of the skin
      const eyes = genome.head.present && genome.bodyPlan !== 'hexapod' ? genome.head.eyeCount : 0
      expect(model.rig.eyes, genome.bodyPlan).toHaveLength(eyes)
    }
  })

  it('holds creatures by the middle of the body, inside the skin', () => {
    const ray = new THREE.Raycaster(new THREE.Vector3(0, 0, 20), new THREE.Vector3(0, 0, -1))
    for (const genome of SAMPLE) {
      const { mesh, floor } = look(genome)
      mesh.updateMatrixWorld(true)
      expect(floor).toBeLessThan(0)
      expect(ray.intersectObject(mesh), `seed ${genome.seed} ${genome.bodyPlan}`).toHaveLength(1)
    }
  })

  it('grows as many eyes as the genome has', () => {
    let checked = 0
    for (const genome of SAMPLE) {
      if (!genome.head.present || genome.bodyPlan === 'hexapod') continue
      const { rig } = look(genome)
      expect(rig.eyes, `seed ${genome.seed} ${genome.bodyPlan}`).toHaveLength(genome.head.eyeCount)
      checked++
    }
    expect(checked).toBeGreaterThan(20)
  })

  it("wears the genome's own colours", () => {
    const hsl = { h: 0, s: 0, l: 0 }
    for (const genome of [...(PLANS.get('quadruped') ?? []), ...(PLANS.get('swimmer') ?? [])]) {
      const { mesh, skinTriangles } = look(genome)
      const { color } = mesh.geometry.attributes
      const index = mesh.geometry.index as THREE.BufferAttribute
      // The accent shows too, on limbs, so ask for a good share rather than all of it
      let own = 0
      for (let t = 0; t < skinTriangles; t++) {
        const v = index.getX(t * 3)
        new THREE.Color(color.getX(v), color.getY(v), color.getZ(v)).getHSL(hsl)
        const away = Math.abs(hsl.h - genome.palette.baseHue)
        if (Math.min(away, 1 - away) < 0.05) own++
      }
      expect(own / skinTriangles, `seed ${genome.seed}`).toBeGreaterThan(0.35)
    }
  })

  it('never opens the skin, even where plates stand apart', () => {
    const armoured = Array.from({ length: 260 }, (_, seed) => generateGenome(seed)).filter(
      (g) => g.scales || (g.archetype === 'crystalline' && g.bodyPlan === 'quadruped')
    )
    expect(armoured.length).toBeGreaterThan(8)
    const insects = (PLANS.get('hexapod') ?? []).slice(0, 3)
    for (const genome of [...armoured.slice(0, 9), ...insects]) {
      expect(openEdges(look(genome)), `seed ${genome.seed} ${genome.bodyPlan}`).toBe(0)
    }
  })

  it('draws a plainer body far away, without the corners that show the relief', () => {
    for (const plan of PLANS.values()) {
      const model = look(plan[0])
      const { near, far } = model.detail
      const [body] = model.mesh.geometry.groups
      if (plan[0].bodyPlan !== 'cluster') expect(far.count).toBeLessThan(near.count)
      showDetail(model, false)
      expect([body.start, body.count]).toEqual([far.start, far.count])
      showDetail(model, true)
      expect([body.start, body.count]).toEqual([near.start, near.count])
    }
  })

  it("fits three.js's standard shader", () => {
    const shader = {
      vertexShader: THREE.ShaderLib.standard.vertexShader,
      fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    }
    injectCoat(shader)
    expect(shader.vertexShader).toContain('vCoat = coat')
    for (const part of ['cPattern()', 'roughnessFactor = mix', 'cGrad', 'uRim.rgb']) {
      expect(shader.fragmentShader).toContain(part)
    }
    expect(() => injectCoat({ vertexShader: 'void main() {}', fragmentShader: '' })).toThrow()
  })
})

describe('creature pose', () => {
  const lowest = (model: CreatureModel): number => {
    model.mesh.updateMatrixWorld(true)
    model.mesh.skeleton.update()
    model.mesh.computeBoundingBox()
    return model.mesh.boundingBox?.min.y ?? Number.NaN
  }

  it('moves every creature without a bone going astray', () => {
    for (const genome of SAMPLE) {
      const model = build(genome)
      model.mesh.updateMatrixWorld(true)
      const still = new THREE.Box3().setFromObject(model.mesh).getSize(new THREE.Vector3()).length()
      for (let i = 0; i < 6; i++) {
        poseCreature(model, {
          ...STILL,
          time: i * 0.7,
          stride: i,
          pace: 1,
          mouth: 1,
          blink: 1,
          lookYaw: 0.9,
          flap: i / 6,
        })
      }
      model.mesh.updateMatrixWorld(true)
      model.mesh.skeleton.update()
      model.mesh.computeBoundingBox()
      const size = model.mesh.boundingBox?.getSize(new THREE.Vector3()).length() ?? Number.NaN
      expect(size, `seed ${genome.seed} ${genome.bodyPlan}`).toBeGreaterThan(still * 0.6)
      expect(size, `seed ${genome.seed} ${genome.bodyPlan}`).toBeLessThan(still * 1.6)
    }
  })

  it('keeps walking feet on the ground', () => {
    const walkers = [...(PLANS.get('quadruped') ?? []), ...(PLANS.get('biped') ?? [])]
    for (const genome of walkers) {
      const model = build(genome)
      for (let i = 0; i < 8; i++) {
        poseCreature(model, { ...STILL, pace: 1, stride: (i / 8) * Math.PI * 2 })
        const gap = (lowest(model) - model.floor) / model.size
        expect(Math.abs(gap), `seed ${genome.seed} at ${i}/8`).toBeLessThan(0.075)
      }
    }
  })

  it('closes the lids when it blinks', () => {
    const model = build((PLANS.get('quadruped') ?? [])[0])
    poseCreature(model, STILL)
    const open = model.rig.eyes.map((e) => model.bones[e.upper].quaternion.clone())
    poseCreature(model, { ...STILL, blink: 1 })
    model.rig.eyes.forEach((e, i) => {
      expect(model.bones[e.upper].quaternion.angleTo(open[i])).toBeGreaterThan(0.4)
    })
  })
})
