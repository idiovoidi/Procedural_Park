import { deriveAnatomy } from '@systems/creatures/genome/derive'
import { generateGenome } from '@systems/creatures/genome/genome'
import { createSeededRandom } from '@systems/creatures/genome/random'
import type { Genome } from '@systems/creatures/genome/types'
import type { Anatomy } from '@systems/creatures/types'
import type * as THREE from 'three'
import { beforeAll, describe, expect, it } from 'vitest'
import { stubCanvasDocument } from '../../../test-utils/stub-canvas'
import { getHeadRadii } from './head'
import { makePalette } from './palette'
import { getHeadPosition } from './sockets'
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

  it('cuts the neck skin the skull hides, and only skin the skull covers', () => {
    for (const genome of genomes) {
      const anatomy = deriveAnatomy(genome)
      const { shell, mesh } = torsoOf(genome, anatomy)
      const head = getHeadPosition(anatomy, shell.bounds)
      const r = getHeadRadii(anatomy)
      const p = mesh.geometry.getAttribute('position')
      const index = mesh.geometry.getIndex()?.array ?? []
      const inSkull = (v: number) => {
        const x = (p.getX(v) + mesh.position.x - head.x) / r.rx
        const y = (p.getY(v) + mesh.position.y - head.y) / r.ry
        const z = (p.getZ(v) + mesh.position.z - head.z) / r.rz
        return x * x + y * y + z * z
      }
      // Edges keyed by position (UV seam copies share one), counted over every triangle
      const at = (v: number) => `${p.getX(v)},${p.getY(v)},${p.getZ(v)}`
      const edges = new Map<string, { uses: number; ends: [number, number] }>()
      for (let t = 0; t < index.length; t += 3) {
        // No triangle left wholly deep inside the skull
        expect(
          Math.max(inSkull(index[t]), inSkull(index[t + 1]), inSkull(index[t + 2]))
        ).toBeGreaterThan(0.8)
        for (let e = 0; e < 3; e++) {
          const a = index[t + e]
          const b = index[t + ((e + 1) % 3)]
          const key = at(a) < at(b) ? `${at(a)}|${at(b)}` : `${at(b)}|${at(a)}`
          const edge = edges.get(key) ?? { uses: 0, ends: [a, b] }
          edge.uses++
          edges.set(key, edge)
        }
      }
      let open = 0
      for (const { uses, ends } of edges.values()) {
        if (uses % 2 === 0) continue
        open++
        // The cut's edge is under the skull, so no hole shows
        expect(inSkull(ends[0]), `seed ${genome.seed}`).toBeLessThan(1)
        expect(inSkull(ends[1]), `seed ${genome.seed}`).toBeLessThan(1)
      }
      expect(open, `seed ${genome.seed}`).toBeGreaterThan(0)
    }
  })
})
