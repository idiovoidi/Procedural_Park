import { deriveAnatomy } from '@systems/creatures/genome/derive'
import { generateGenome } from '@systems/creatures/genome/genome'
import { createSeededRandom } from '@systems/creatures/genome/random'
import type { Genome } from '@systems/creatures/genome/types'
import type { Anatomy } from '@systems/creatures/types'
import type * as THREE from 'three'
import { beforeAll, describe, expect, it } from 'vitest'
import { stubCanvasDocument } from '../../../test-utils/stub-canvas'
import { makePalette } from './palette'
import { buildTorso } from './torso'

beforeAll(stubCanvasDocument)

/** The first few wild genomes with a sculpted body and a head. */
function sculptedWithHeads(count: number): Genome[] {
  const found: Genome[] = []
  for (let seed = 0; found.length < count && seed < 5000; seed++) {
    const genome = generateGenome(seed)
    const anatomy = deriveAnatomy(genome)
    if (anatomy.torsoShape === 'sculpted' && anatomy.hasHead) found.push(genome)
  }
  return found
}

function torsoOf(genome: Genome, anatomy: Anatomy) {
  const shell = buildTorso(
    createSeededRandom(genome.partSeeds.body),
    anatomy,
    makePalette(genome.palette)
  )
  const mesh = shell.object.children[0] as THREE.Mesh
  return { shell, mesh, positions: Array.from(mesh.geometry.getAttribute('position').array) }
}

describe('sculpted torso', () => {
  const genomes = sculptedWithHeads(12)

  it('finds sculpted creatures with heads among wild rolls', () => {
    expect(genomes.length).toBe(12)
  })

  it('grows a neck without moving the body, so every part sits where it did', () => {
    for (const genome of genomes) {
      const anatomy = deriveAnatomy(genome)
      const necked = torsoOf(genome, anatomy)
      const neckless = torsoOf(genome, { ...anatomy, hasHead: false })
      expect(necked.shell.bounds, `seed ${genome.seed}`).toEqual(neckless.shell.bounds)
      expect(necked.mesh.position.toArray()).toEqual(neckless.mesh.position.toArray())
      expect(necked.positions, `seed ${genome.seed}`).not.toEqual(neckless.positions)
    }
  })

  it('builds the same skin every time for the same creature', () => {
    const genome = genomes[0]
    const anatomy = deriveAnatomy(genome)
    expect(torsoOf(genome, anatomy).positions).toEqual(torsoOf(genome, anatomy).positions)
  })
})
