import { GAME_CONFIG } from '@core/constants'
import { disposeThreeObject } from '@core/utils/disposal'
import { creatureModelsReady, spawnCreatureAt } from '@systems/creatures/builder'
import { deriveAnatomy } from '@systems/creatures/genome/derive'
import { generateGenome } from '@systems/creatures/genome/genome'
import { createSeededRandom } from '@systems/creatures/genome/random'
import * as THREE from 'three'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { isShellFurEnabled, setShellFurEnabled } from './fur-setting'
import { buildCreatureModel } from './model'
import {
  createShellFur,
  injectShellFur,
  shellLayers,
  shellsForDistance,
  wantsShellFur,
} from './shell-fur'

const FUR = GAME_CONFIG.SHELL_FUR

beforeAll(() => creatureModelsReady)
afterEach(() => setShellFurEnabled(false))

/** Wild genomes whose creature grows shell fur. */
function furrySeeds(count: number): number[] {
  const seeds: number[] = []
  for (let seed = 0; seeds.length < count && seed < 5000; seed++) {
    if (wantsShellFur(deriveAnatomy(generateGenome(seed)))) seeds.push(seed)
  }
  return seeds
}

function findShells(root: THREE.Object3D): THREE.Mesh | undefined {
  return root.getObjectByName('shell-fur') as THREE.Mesh | undefined
}

describe('shell fur', () => {
  it('is off unless the setting turns it on', () => {
    expect(isShellFurEnabled()).toBe(false)
    setShellFurEnabled(true)
    expect(isShellFurEnabled()).toBe(true)
  })

  it('grows only on furry, opaque bodies', () => {
    const furry = { furTufts: true, archetype: 'terrestrial' } as const
    expect(wantsShellFur(furry)).toBe(true)
    expect(wantsShellFur({ ...furry, furTufts: false })).toBe(false)
    expect(wantsShellFur({ ...furry, archetype: 'ethereal' })).toBe(false)
    expect(wantsShellFur({ ...furry, archetype: 'crystalline' })).toBe(false)
  })

  it('is a small share of wild creatures', () => {
    let furry = 0
    const rolls = 2000
    for (let seed = 0; seed < rolls; seed++) {
      if (wantsShellFur(deriveAnatomy(generateGenome(seed)))) furry++
    }
    expect(furry).toBeGreaterThan(0)
    expect(furry / rolls).toBeLessThan(0.1)
  })

  it('draws fewer shells further away and none past the cutoff', () => {
    expect(shellsForDistance(0)).toBe(FUR.SHELLS)
    expect(shellsForDistance(FUR.NEAR_M)).toBe(FUR.SHELLS)
    expect(shellsForDistance(FUR.NEAR_M + 1)).toBe(FUR.FAR_SHELLS)
    expect(shellsForDistance(FUR.FAR_M + 0.01)).toBe(0)
    expect(shellsForDistance(Number.POSITIVE_INFINITY)).toBe(0)
    expect(shellsForDistance(Number.NaN)).toBe(0)
  })

  it('orders shells so the distant half still spans the whole fur length', () => {
    const layers = Array.from(shellLayers(8))
    expect([...layers].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8].map((i) => i / 8))
    const far = layers.slice(0, 4)
    expect(Math.min(...far)).toBeLessThanOrEqual(0.125)
    expect(Math.max(...far)).toBeGreaterThanOrEqual(0.875)
  })

  it("fits three.js's standard shader", () => {
    const shader = {
      vertexShader: THREE.ShaderLib.standard.vertexShader,
      fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    }
    injectShellFur(shader)
    expect(shader.vertexShader).toContain('attribute float shellLayer')
    expect(shader.vertexShader).toContain('shellLayer * furLength * furShare')
    expect(shader.fragmentShader).toContain('if (vFurShare < 0.05) discard')
    expect(shader.fragmentShader).toContain('discard')
    // The push comes after `transformed` exists, the cut before any colour work.
    expect(shader.vertexShader.indexOf('#include <begin_vertex>')).toBeLessThan(
      shader.vertexShader.indexOf('vShellLayer = shellLayer')
    )
    expect(() => injectShellFur({ vertexShader: 'void main() {}', fragmentShader: '' })).toThrow()
  })

  it('builds nothing while off, then one instanced mesh on the body when turned on', () => {
    const [seed] = furrySeeds(1)
    const genome = generateGenome(seed)
    const model = buildCreatureModel(genome, deriveAnatomy(genome), (family) =>
      createSeededRandom(genome.partSeeds[family])
    )
    const fur = createShellFur(model)

    fur.update(1)
    expect(fur.mesh).toBeNull()

    setShellFurEnabled(true)
    fur.update(1)
    const mesh = fur.mesh
    expect(mesh).not.toBeNull()
    if (!mesh) return
    const geometry = mesh.geometry as THREE.InstancedBufferGeometry
    const body = model.mesh
    expect(mesh.parent).toBe(body)
    expect(geometry.isInstancedBufferGeometry).toBe(true)
    expect(geometry.instanceCount).toBe(FUR.SHELLS)
    // The shells reuse the body's vertices rather than copying them.
    expect(geometry.getAttribute('position')).toBe(body.geometry.getAttribute('position'))
    expect(mesh.castShadow).toBe(false)
    // They move with the same bones, and only the skin grows fur, not eyes, claws or horns.
    expect(mesh.skeleton).toBe(body.skeleton)
    expect(geometry.index?.count).toBe(model.skinTriangles * 3)

    fur.update(FUR.NEAR_M + 1)
    expect(geometry.instanceCount).toBe(FUR.FAR_SHELLS)
    fur.update(FUR.FAR_M + 1)
    expect(mesh.visible).toBe(false)
    fur.update(1)
    expect(mesh.visible).toBe(true)

    setShellFurEnabled(false)
    fur.update(1)
    expect(mesh.visible).toBe(false)
  })

  it('appears on furry creatures near the camera, and disposes cleanly', () => {
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera()
    const seeds = furrySeeds(5)
    expect(seeds.length).toBe(5)

    for (const seed of seeds) {
      const creature = spawnCreatureAt(scene, new THREE.Vector3(), generateGenome(seed))
      camera.position.copy(creature.group.position).add(new THREE.Vector3(0, 0, 4))
      creature.update(0.016, 0, camera)
      expect(findShells(creature.group), `seed ${seed} while off`).toBeUndefined()

      setShellFurEnabled(true)
      creature.update(0.016, 0.016, camera)
      const shells = findShells(creature.group)
      expect(shells?.visible, `seed ${seed}`).toBe(true)
      setShellFurEnabled(false)
      creature.update(0.016, 0.032, camera)
      expect(shells?.visible, `seed ${seed}`).toBe(false)

      expect(() => disposeThreeObject(creature.group)).not.toThrow()
    }
  })

  it('is long on the body, short on the face and gone at the feet', () => {
    for (const seed of furrySeeds(4)) {
      const genome = generateGenome(seed)
      const { furShare, mesh, floor, size } = buildCreatureModel(
        genome,
        deriveAnatomy(genome),
        (family) => createSeededRandom(genome.partSeeds[family])
      )
      const position = mesh.geometry.getAttribute('position')
      expect(Math.max(...furShare), `seed ${seed}`).toBeGreaterThan(0.95)
      const faces = furShare.filter((share) => share > 0.2 && share < 0.35)
      expect(faces.length, `seed ${seed}`).toBeGreaterThan(50)
      for (let v = 0; v < furShare.length; v++) {
        if (position.getY(v) - floor < 0.05 * size) expect(furShare[v]).toBeLessThan(0.25)
      }
    }
  })
})
