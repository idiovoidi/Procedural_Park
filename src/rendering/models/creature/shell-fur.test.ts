import { GAME_CONFIG } from '@core/constants'
import { disposeThreeObject } from '@core/utils/disposal'
import { spawnCreatureAt } from '@systems/creatures/builder'
import { deriveAnatomy } from '@systems/creatures/genome/derive'
import { generateGenome } from '@systems/creatures/genome/genome'
import { createSeededRandom } from '@systems/creatures/genome/random'
import * as THREE from 'three'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { stubCanvasDocument } from '../../../test-utils/stub-canvas'
import { getHeadRadii } from './head'
import { makePalette } from './palette'
import {
  createShellFur,
  furCutFor,
  furRadius,
  injectShellFur,
  isShellFurEnabled,
  setShellFurEnabled,
  shellLayers,
  shellsForDistance,
  wantsShellFur,
} from './shell-fur'
import { buildTorso } from './torso'

const FUR = GAME_CONFIG.SHELL_FUR

beforeAll(stubCanvasDocument)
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

  it('grows only on furry, opaque, soft bodies', () => {
    const furry = { furTufts: true, archetype: 'terrestrial', torsoShape: 'sculpted' } as const
    expect(wantsShellFur(furry)).toBe(true)
    expect(wantsShellFur({ ...furry, torsoShape: 'capsule' })).toBe(true)
    expect(wantsShellFur({ ...furry, furTufts: false })).toBe(false)
    expect(wantsShellFur({ ...furry, torsoShape: 'box' })).toBe(false)
    expect(wantsShellFur({ ...furry, torsoShape: 'cloud' })).toBe(false)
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
    expect(shader.vertexShader).toContain('transformed += furDir')
    expect(shader.vertexShader).toContain('uniform vec3 furScale')
    expect(shader.fragmentShader).toContain('if (vFurCut > 0.5) discard')
    expect(shader.fragmentShader).toContain('discard')
    // The push comes after `transformed` exists, the cut before any colour work.
    expect(shader.vertexShader.indexOf('#include <begin_vertex>')).toBeLessThan(
      shader.vertexShader.indexOf('vShellLayer = shellLayer')
    )
    expect(() => injectShellFur({ vertexShader: 'void main() {}', fragmentShader: '' })).toThrow()
  })

  it('builds nothing while off, then one instanced mesh on the body when turned on', () => {
    const [seed] = furrySeeds(1)
    const creature = spawnCreatureAt(new THREE.Scene(), new THREE.Vector3(), generateGenome(seed))
    const torso = creature.group.children[0]
    const fur = createShellFur(torso)
    expect(fur).not.toBeNull()
    if (!fur) return

    fur.update(1)
    expect(fur.mesh).toBeNull()

    setShellFurEnabled(true)
    fur.update(1)
    const mesh = fur.mesh
    expect(mesh).not.toBeNull()
    if (!mesh) return
    const geometry = mesh.geometry as THREE.InstancedBufferGeometry
    const body = mesh.parent as THREE.Mesh
    expect(body.isMesh).toBe(true)
    expect(geometry.isInstancedBufferGeometry).toBe(true)
    expect(geometry.instanceCount).toBe(FUR.SHELLS)
    // The shells reuse the body's vertices rather than copying them.
    expect(geometry.getAttribute('position')).toBe(body.geometry.getAttribute('position'))
    expect(mesh.castShadow).toBe(false)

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

  it('grows no fur from skin inside the skull, so none pokes out through the head', () => {
    setShellFurEnabled(true)
    const camera = new THREE.PerspectiveCamera()
    let checked = 0
    for (let seed = 0; checked < 6 && seed < 5000; seed++) {
      const genome = generateGenome(seed)
      const anatomy = deriveAnatomy(genome)
      if (!wantsShellFur(anatomy) || !anatomy.hasHead) continue
      const creature = spawnCreatureAt(new THREE.Scene(), new THREE.Vector3(), genome)
      camera.position.set(0, 0, 3)
      creature.update(0.016, 0, camera)
      const shells = findShells(creature.group)
      expect(shells, `seed ${seed}`).toBeDefined()
      if (!shells) continue
      const body = shells.parent as THREE.Mesh
      const torso = body.parent as THREE.Object3D
      const head = creature.group.children[1]
      const radii = getHeadRadii(anatomy)
      const toCreature = new THREE.Matrix4().multiplyMatrices(torso.matrix, body.matrix)
      const position = shells.geometry.getAttribute('position')
      const cut = shells.geometry.getAttribute('furCut')
      const v = new THREE.Vector3()
      let inside = 0
      for (let i = 0; i < position.count; i++) {
        v.fromBufferAttribute(position, i).applyMatrix4(toCreature).sub(head.position)
        const e = (v.x / radii.rx) ** 2 + (v.y / radii.ry) ** 2 + (v.z / radii.rz) ** 2
        expect(cut.getX(i), `seed ${seed} vertex ${i}`).toBe(e < 1 ? 1 : 0)
        if (e < 1) inside++
      }
      // The body's front meets the head on most creatures, so some skin is always cut
      if (inside > 0) checked++
      disposeThreeObject(creature.group)
    }
    expect(checked).toBe(6)
  })

  it('sizes the fur from the body alone, so a neck does not make it longer', () => {
    const genome = generateGenome(
      furrySeeds(200).find((s) => deriveAnatomy(generateGenome(s)).torsoShape === 'sculpted') ?? 0
    )
    const anatomy = deriveAnatomy(genome)
    expect(anatomy.torsoShape).toBe('sculpted')
    setShellFurEnabled(true)
    const lengths = [true, false].map((hasHead) => {
      const { object, bounds } = buildTorso(
        createSeededRandom(genome.partSeeds.body),
        { ...anatomy, hasHead },
        makePalette(genome.palette)
      )
      const fur = createShellFur(object, { bounds })
      fur?.update(1)
      const uniforms = (fur?.mesh?.material as THREE.Material).userData.shellFur
      expect(uniforms.furLength.value).toBeCloseTo(FUR.LENGTH * furRadius(bounds), 9)
      return uniforms.furLength.value as number
    })
    expect(lengths[0]).toBe(lengths[1])
  })

  it('pushes stretched bodies out by the mesh scale', () => {
    const torso = new THREE.Group()
    const body = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 8), new THREE.MeshStandardMaterial())
    body.scale.set(0.5, 1, 2)
    torso.add(body)
    setShellFurEnabled(true)
    const fur = createShellFur(torso, { bounds: { hx: 0.5, hy: 1, hz: 2, shape: 'ellipsoid' } })
    fur?.update(1)
    const uniforms = (fur?.mesh?.material as THREE.Material).userData.shellFur
    expect(uniforms.furScale.value.toArray()).toEqual([0.5, 1, 2])
    expect(uniforms.furLength.value).toBeCloseTo(FUR.LENGTH, 9)
  })

  it('marks no vertex without a skull', () => {
    const geometry = new THREE.SphereGeometry(1, 6, 6)
    const cut = furCutFor(geometry.getAttribute('position'), new THREE.Matrix4(), null)
    expect(cut.every((c) => c === 0)).toBe(true)
  })
})
