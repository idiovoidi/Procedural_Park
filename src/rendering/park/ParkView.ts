/**
 * ParkView
 * Draws the hub build grid: fences, gates, props, roofs, laid ground, ponds and a tint over
 * every closed pen.
 *
 * It owns no game state. Whenever the grid is edited it works out which pieces *should*
 * exist, removes the ones that no longer should, and creates the ones that are new, keyed
 * so unchanged pieces are left alone. Geometry and materials are shared and never rebuilt.
 */

import { GAME_CONFIG } from '@core/constants'
import { type Edge, edgeKey, type PenGrid, type PropKind } from '@systems/park'
import type { BiomeType } from '@systems/terrain'
import * as THREE from 'three'

const CELL = GAME_CONFIG.PARK.CELL_SIZE_M

const FENCE_H = 1.2
const TALL_FENCE_H = 3
const GATE_H = 1.05
const THICKNESS = 0.14
const ROOF_Y = 3.4
/** Heights above the terrain of the flat overlays, so they stack without flickering. */
const GROUND_Y = 0.02
const PEN_Y = 0.04
const WATER_Y = 0.06

/** Colour of each ground type when laid on a cell. */
const GROUND_COLORS: Record<BiomeType, number> = {
  meadow: 0x7cb342,
  forest: 0x3e5f2a,
  rocky: 0x8a8580,
  wetland: 0x55603a,
  crystal_cave: 0x7a5fb0,
  floating_islands: 0xbfd8e8,
}

interface Piece {
  signature: string
  object: THREE.Object3D
}

type HeightAt = (x: number, z: number) => number

const mat = (color: number, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.05, ...extra })

export class ParkView {
  public readonly group = new THREE.Group()

  private readonly grid: PenGrid
  private readonly heightAt: HeightAt
  private readonly pieces = new Map<string, Piece>()
  private readonly unsubscribe: () => void

  private readonly materials = {
    fence: mat(0x8a6a43),
    tall: mat(0x6b5a8c),
    gate: mat(0xe0b341, { emissive: 0x3a2a00 }),
    trough: mat(0x6b4a2b),
    hopper: mat(0xc9a24a, { metalness: 0.3, roughness: 0.6 }),
    bin: mat(0x4f78a8, { metalness: 0.4, roughness: 0.5 }),
    silo: mat(0x9aa3ad, { metalness: 0.5, roughness: 0.45 }),
    farm: mat(0x6aa84f, { roughness: 0.9 }),
    valve: mat(0xd9534f, { metalness: 0.3, roughness: 0.5, emissive: 0x2a0a08 }),
    collector: mat(0x3fb7a0, { metalness: 0.5, roughness: 0.4, emissive: 0x0a2a24 }),
    den: mat(0xd77fb0, { emissive: 0x3a1030 }),
    toy: mat(0xf08a3c),
    shelter: mat(0xb08a5a),
    plant: mat(0x4fa84f),
    roof: mat(0x2c3138, { transparent: true, opacity: 0.55 }),
    shallow: new THREE.MeshStandardMaterial({
      color: 0x4fa3c7,
      roughness: 0.15,
      metalness: 0.1,
      transparent: true,
      opacity: 0.8,
    }),
    deep: new THREE.MeshStandardMaterial({
      color: 0x1d4f7a,
      roughness: 0.1,
      metalness: 0.15,
      transparent: true,
      opacity: 0.9,
    }),
    pen: new THREE.MeshBasicMaterial({
      color: 0x6fd36f,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    }),
  }

  private readonly groundMaterials = new Map<BiomeType, THREE.MeshStandardMaterial>()

  private readonly geometries = {
    fenceX: new THREE.BoxGeometry(CELL, FENCE_H, THICKNESS),
    fenceZ: new THREE.BoxGeometry(THICKNESS, FENCE_H, CELL),
    tallX: new THREE.BoxGeometry(CELL, TALL_FENCE_H, THICKNESS),
    tallZ: new THREE.BoxGeometry(THICKNESS, TALL_FENCE_H, CELL),
    gateX: new THREE.BoxGeometry(CELL, GATE_H, THICKNESS * 1.6),
    gateZ: new THREE.BoxGeometry(THICKNESS * 1.6, GATE_H, CELL),
    trough: new THREE.BoxGeometry(CELL * 0.6, 0.4, CELL * 0.3),
    hopper: new THREE.CylinderGeometry(CELL * 0.14, CELL * 0.3, 1.1, 8),
    bin: new THREE.CylinderGeometry(CELL * 0.22, CELL * 0.26, 0.9, 10),
    collector: new THREE.OctahedronGeometry(CELL * 0.22),
    silo: new THREE.CylinderGeometry(CELL * 0.3, CELL * 0.3, 1.6, 12),
    farm: new THREE.BoxGeometry(CELL * 0.7, 0.25, CELL * 0.7),
    valve: new THREE.TorusGeometry(CELL * 0.2, 0.06, 8, 16),
    den: new THREE.SphereGeometry(CELL * 0.38, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    toy: new THREE.SphereGeometry(CELL * 0.17, 10, 8),
    shelter: new THREE.ConeGeometry(CELL * 0.4, 1.1, 5),
    plant: new THREE.ConeGeometry(CELL * 0.22, 0.9, 6),
    roof: new THREE.BoxGeometry(CELL, 0.12, CELL),
    penCell: new THREE.PlaneGeometry(CELL * 0.98, CELL * 0.98),
    tile: new THREE.PlaneGeometry(CELL, CELL),
  }

  constructor(scene: THREE.Scene, grid: PenGrid, heightAt: HeightAt) {
    this.grid = grid
    this.heightAt = heightAt
    this.group.name = 'ParkView'
    scene.add(this.group)
    this.unsubscribe = grid.onEdit(() => this.sync())
    this.sync()
  }

  /** Number of pieces currently drawn (for tests and debugging). */
  public pieceCount(): number {
    return this.pieces.size
  }

  private sync(): void {
    const wanted = new Map<string, { signature: string; make: () => THREE.Object3D }>()

    for (const fence of this.grid.getFences()) {
      const edge: Edge = { x: fence.x, z: fence.z, axis: fence.axis }
      const kind = fence.gate ? 'gate' : fence.tall ? 'tall' : 'fence'
      wanted.set(`e:${edgeKey(edge)}`, {
        signature: kind,
        make: () => this.makeFence(edge, kind),
      })
    }

    for (const pen of this.grid.getPens()) {
      for (const cell of pen.cells) {
        wanted.set(`pen:${cell.x},${cell.z}`, {
          signature: 'pen',
          make: () => this.makePenCell(cell.x, cell.z),
        })
      }
    }

    const b = this.grid.getBounds()
    for (let z = b.minZ; z <= b.maxZ; z++) {
      for (let x = b.minX; x <= b.maxX; x++) {
        const cell = { x, z }
        const ground = this.grid.getGround(cell)
        if (ground !== this.grid.getDefaultGround()) {
          wanted.set(`g:${x},${z}`, {
            signature: ground,
            make: () => this.makeGround(x, z, ground),
          })
        }
        const water = this.grid.getWater(cell)
        if (water !== 'none') {
          wanted.set(`w:${x},${z}`, { signature: water, make: () => this.makeWater(x, z, water) })
        }
        if (this.grid.hasRoof(cell)) {
          wanted.set(`r:${x},${z}`, { signature: 'roof', make: () => this.makeRoof(x, z) })
        }
        this.grid.getProps(cell).forEach((kind, i) => {
          wanted.set(`p:${x},${z}:${i}`, {
            signature: kind,
            make: () => this.makeProp(x, z, kind, i),
          })
        })
      }
    }

    for (const [key, piece] of this.pieces) {
      const want = wanted.get(key)
      if (!want || want.signature !== piece.signature) {
        this.group.remove(piece.object)
        this.pieces.delete(key)
      }
    }
    for (const [key, want] of wanted) {
      if (this.pieces.has(key)) continue
      const object = want.make()
      this.group.add(object)
      this.pieces.set(key, { signature: want.signature, object })
    }
  }

  private makeFence(edge: Edge, kind: 'fence' | 'tall' | 'gate'): THREE.Mesh {
    const alongX = edge.axis === 'h'
    const geometry = alongX
      ? kind === 'tall'
        ? this.geometries.tallX
        : kind === 'gate'
          ? this.geometries.gateX
          : this.geometries.fenceX
      : kind === 'tall'
        ? this.geometries.tallZ
        : kind === 'gate'
          ? this.geometries.gateZ
          : this.geometries.fenceZ
    const height = kind === 'tall' ? TALL_FENCE_H : kind === 'gate' ? GATE_H : FENCE_H

    const cx = alongX ? (edge.x + 0.5) * CELL : edge.x * CELL
    const cz = alongX ? edge.z * CELL : (edge.z + 0.5) * CELL
    const mesh = new THREE.Mesh(geometry, this.materials[kind === 'tall' ? 'tall' : kind])
    mesh.position.set(cx, this.heightAt(cx, cz) + height / 2, cz)
    mesh.castShadow = true
    mesh.receiveShadow = true
    return mesh
  }

  private makePenCell(x: number, z: number): THREE.Mesh {
    const cx = (x + 0.5) * CELL
    const cz = (z + 0.5) * CELL
    const mesh = new THREE.Mesh(this.geometries.penCell, this.materials.pen)
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(cx, this.heightAt(cx, cz) + PEN_Y, cz)
    mesh.renderOrder = 1
    return mesh
  }

  private makeGround(x: number, z: number, biome: BiomeType): THREE.Mesh {
    let material = this.groundMaterials.get(biome)
    if (!material) {
      material = mat(GROUND_COLORS[biome] ?? GROUND_COLORS.meadow, { roughness: 0.95 })
      this.groundMaterials.set(biome, material)
    }
    return this.flatTile(x, z, material, GROUND_Y)
  }

  private makeWater(x: number, z: number, level: 'shallow' | 'deep'): THREE.Mesh {
    const mesh = this.flatTile(x, z, this.materials[level], WATER_Y)
    mesh.renderOrder = 2
    return mesh
  }

  private flatTile(x: number, z: number, material: THREE.Material, lift: number): THREE.Mesh {
    const cx = (x + 0.5) * CELL
    const cz = (z + 0.5) * CELL
    const mesh = new THREE.Mesh(this.geometries.tile, material)
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(cx, this.heightAt(cx, cz) + lift, cz)
    mesh.receiveShadow = true
    return mesh
  }

  private makeRoof(x: number, z: number): THREE.Mesh {
    const cx = (x + 0.5) * CELL
    const cz = (z + 0.5) * CELL
    const mesh = new THREE.Mesh(this.geometries.roof, this.materials.roof)
    mesh.position.set(cx, this.heightAt(cx, cz) + ROOF_Y, cz)
    return mesh
  }

  private makeProp(x: number, z: number, kind: PropKind, index: number): THREE.Mesh {
    const cx = (x + 0.5) * CELL
    const cz = (z + 0.5) * CELL
    const y = this.heightAt(cx, cz)
    const mesh = new THREE.Mesh(this.geometries[kind], this.materials[kind])
    const lift: Record<PropKind, number> = {
      trough: 0.2,
      hopper: 0.55,
      bin: 0.45,
      collector: 0.7,
      silo: 0.8,
      valve: 0.6,
      farm: 0.12,
      den: 0,
      toy: CELL * 0.17,
      shelter: 0.55,
      plant: 0.45,
    }
    mesh.position.set(cx + index * 0.001, y + lift[kind], cz)
    mesh.castShadow = true
    return mesh
  }

  public dispose(): void {
    this.unsubscribe()
    this.group.removeFromParent()
    this.pieces.clear()
    for (const g of Object.values(this.geometries)) g.dispose()
    for (const m of Object.values(this.materials)) m.dispose()
    for (const m of this.groundMaterials.values()) m.dispose()
    this.groundMaterials.clear()
  }
}
