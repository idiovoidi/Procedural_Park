import { deriveAnatomy } from '@systems/creatures/genome/derive'
import { generateGenome } from '@systems/creatures/genome/genome'
import { createSeededRandom } from '@systems/creatures/genome/random'
import type { Genome } from '@systems/creatures/genome/types'
import * as THREE from 'three'
import { afterEach, describe, expect, it } from 'vitest'
import { STUFF } from './light-bake'
import { type CreatureLight, setCreatureLight } from './light-setting'
import { injectCoat } from './material'
import { buildCreatureModel, type CreatureModel } from './model'

const wild = (fits: (genome: Genome) => boolean): Genome => {
  for (let seed = 0; seed < 400; seed++) {
    const genome = generateGenome(seed)
    if (fits(genome)) return genome
  }
  throw new Error('no such creature')
}

const build = (genome: Genome): CreatureModel =>
  buildCreatureModel(genome, deriveAnatomy(genome), (family) =>
    createSeededRandom(genome.partSeeds[family])
  )

type Corner = { open: number; thin: number; stuff: number; skin: boolean; up: number; x: number }

function corners(model: CreatureModel): Corner[] {
  const { position, normal, light } = model.mesh.geometry.attributes
  return Array.from({ length: position.count }, (_, i) => ({
    open: light.getX(i),
    thin: light.getY(i),
    stuff: Math.round(light.getZ(i) * 255),
    skin: light.getW(i) > 0.5,
    up: normal.getY(i),
    x: position.getX(i),
  }))
}

const mean = (list: Corner[], of: 'open' | 'thin') =>
  list.reduce((sum, c) => sum + c[of], 0) / list.length

const shaderAt = (level: CreatureLight) => {
  setCreatureLight(level)
  const shader = {
    vertexShader: THREE.ShaderLib.standard.vertexShader,
    fragmentShader: THREE.ShaderLib.standard.fragmentShader,
  }
  injectCoat(shader)
  return shader
}

afterEach(() => setCreatureLight(2))

describe('what the skin knows for its light', () => {
  const walker = corners(build(wild((g) => g.bodyPlan === 'quadruped' && !g.scales)))

  it('is more open to the sky on the back than between the legs and in folds', () => {
    const skin = walker.filter((c) => c.skin)
    const back = skin.filter((c) => c.up > 0.9)
    const belly = skin.filter((c) => c.up < -0.8 && Math.abs(c.x) < 0.05)
    expect(mean(back, 'open')).toBeGreaterThan(0.85)
    expect(mean(back, 'open')).toBeGreaterThan(mean(belly, 'open') + 0.03)
    // Where legs and neck meet the body
    expect(skin.filter((c) => c.open < 0.6).length).toBeGreaterThan(20)
  })

  it('is thin in wings and ears and thick in the trunk', () => {
    const bat = corners(
      build(wild((g) => g.bodyPlan === 'winged_biped' && g.wings.type === 'membrane'))
    )
    const parts = bat.filter((c) => !c.skin && c.stuff === STUFF.skin)
    expect(parts.filter((c) => c.thin > 0.8).length).toBeGreaterThan(100)
    expect(
      mean(
        walker.filter((c) => c.skin && c.up > 0.9),
        'thin'
      )
    ).toBeLessThan(0.25)
  })

  it('knows eyes, horn and stone from skin', () => {
    const horned = corners(
      build(wild((g) => g.archetype === 'terrestrial' && g.horns.type !== 'none'))
    )
    const kinds = new Set(horned.map((c) => c.stuff))
    expect(kinds).toContain(STUFF.eye)
    expect(kinds).toContain(STUFF.horn)
    expect(horned.filter((c) => c.skin).every((c) => c.stuff === STUFF.skin)).toBe(true)
    const stone = corners(build(wild((g) => g.archetype === 'crystalline')))
    expect(stone.filter((c) => c.skin).every((c) => c.stuff === STUFF.gem)).toBe(true)
  })
})

describe('the light on the skin', () => {
  it("still fits three.js's shader", () => {
    const { vertexShader, fragmentShader } = shaderAt(2)
    expect(vertexShader).toContain('#define CREATURE_LIGHT 2')
    expect(fragmentShader).toContain('#define RE_Direct RE_Direct_Creature')
    // Names of three.js's own that the skin's light leans on
    const { shadowmap_vertex, skinnormal_vertex, lights_physical_pars_fragment } = THREE.ShaderChunk
    expect(shadowmap_vertex).toContain('vec3 shadowWorldNormal')
    expect(shadowmap_vertex).toContain(
      'vDirectionalShadowCoord[ i ] = directionalShadowMatrix[ i ]'
    )
    expect(skinnormal_vertex).toContain('mat4 skinMatrix')
    for (const name of [
      'D_GGX',
      'V_GGX_SmithCorrelated',
      'DFGApprox',
      'computeSpecularOcclusion',
    ]) {
      expect(lights_physical_pars_fragment).toContain(`${name}(`)
    }
    expect(THREE.ShaderChunk.lights_physical_fragment).toContain('float geometryRoughness')
    expect(THREE.ShaderChunk.lights_fragment_begin).toContain('iblIrradiance')
  })

  it('reaches every living creature when the graphics level changes, and no dead ones', () => {
    const model = build(wild((g) => g.bodyPlan === 'winged_biped'))
    const materials = model.mesh.material as THREE.Material[]
    const before = materials.map((m) => [m.version, m.customProgramCacheKey()])
    setCreatureLight(1)
    materials.forEach((material, i) => {
      expect(material.version).toBeGreaterThan(before[i][0] as number)
      expect(material.customProgramCacheKey()).not.toBe(before[i][1])
    })
    for (const material of materials) material.dispose()
    const { version } = materials[0]
    setCreatureLight(0)
    expect(materials[0].version).toBe(version)
  })
})
