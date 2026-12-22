/**
 * ParkView
 * Draws the hub build grid: fences, gates, props, roofs, laid ground, ponds and a tint over
 * every closed pen.
 *
 * It owns no game state. Whenever the grid is edited it works out what should stand where and
 * draws every piece of one kind together, so a big ranch costs a handful of draws. It also trims
 * the park's grass under what is built, on the ground map it is given.
 */

import { GAME_CONFIG } from '@core/constants'
import { getScenery, type Scenery, whenScenery } from '@rendering/scene/scenery-loader'
import type { GroundMap } from '@rendering/world/ground-map'
import type { Shape } from '@systems/layout/footprint'
import type { PenGrid, PropKind } from '@systems/park'
import * as THREE from 'three'
import type { FencePiece } from './pieces'
import { buildTile, type TileKind, tileMaterial } from './tiles'

const CELL = GAME_CONFIG.PARK.CELL_SIZE_M
const ROOF_Y = 3.4
/** Heights above the terrain of the flat overlays, so they stack without flickering. */
const GROUND_Y = 0.02
const PEN_Y = 0.04
const WATER_Y = 0.03
/** How tall grass stands (0..1) inside a pen, and on each kind of laid ground. */
const PEN_GRASS = 0.3
const TILE_GRASS: Partial<Record<TileKind, number>> = { meadow: 0.5, wetland: 0.3, forest: 0.1 }

interface Look {
  geometry: () => THREE.BufferGeometry
  material: () => THREE.Material
  shadow: boolean
  order?: number
}

interface Layer {
  /** Where every piece stands, as text: unchanged layers are left alone. */
  key: string
  mesh: THREE.InstancedMesh
  count: number
}

interface Spot {
  x: number
  z: number
  lift: number
  yaw: number
}

type HeightAt = (x: number, z: number) => number

export class ParkView {
  public readonly group = new THREE.Group()

  private readonly grid: PenGrid
  private readonly heightAt: HeightAt
  private readonly ground: GroundMap | null
  private readonly layers = new Map<string, Layer>()
  private readonly geometries = new Map<string, THREE.BufferGeometry>()
  private readonly unsubscribe: () => void
  private trimmed = ''
  private disposed = false

  private readonly pen = new THREE.MeshBasicMaterial({
    color: 0x8fe08a,
    transparent: true,
    opacity: 0.07,
    depthWrite: false,
  })
  private readonly pane = new THREE.MeshStandardMaterial({
    color: 0xbcd6dc,
    transparent: true,
    opacity: 0.2,
    roughness: 0.05,
    envMapIntensity: 2,
    depthWrite: false,
  })

  constructor(
    scene: THREE.Scene,
    grid: PenGrid,
    heightAt: HeightAt,
    ground: GroundMap | null = null
  ) {
    this.grid = grid
    this.heightAt = heightAt
    this.ground = ground
    this.group.name = 'ParkView'
    scene.add(this.group)
    this.unsubscribe = grid.onEdit(() => this.sync())
    whenScenery(() => this.refreshGround())
  }

  /** Number of pieces currently drawn (for tests and debugging). */
  public pieceCount(): number {
    return [...this.layers.values()].reduce((sum, layer) => sum + layer.count, 0)
  }

  /** What a kind of piece is drawn with. */
  private look(name: string, scenery: Scenery): Look {
    const [group, kind] = name.split(':')
    switch (group) {
      case 'fence':
        return {
          geometry: () => scenery.buildFencePiece(kind as FencePiece),
          material: scenery.surfaceMaterial,
          shadow: true,
        }
      case 'prop':
        if (kind === 'plant') {
          return {
            geometry: () => scenery.propGeometry('bush', 0),
            material: scenery.plantMaterial,
            shadow: true,
          }
        }
        return {
          geometry: () => scenery.buildPropPiece(kind as PropKind),
          material: scenery.surfaceMaterial,
          shadow: true,
        }
      case 'roof':
        return kind === 'frame'
          ? { geometry: scenery.buildRoofFrame, material: scenery.surfaceMaterial, shadow: true }
          : {
              geometry: () => new THREE.PlaneGeometry(CELL, CELL).rotateX(-Math.PI / 2),
              material: () => this.pane,
              shadow: false,
              order: 4,
            }
      case 'pen':
        return {
          geometry: () => new THREE.PlaneGeometry(CELL, CELL).rotateX(-Math.PI / 2),
          material: () => this.pen,
          shadow: false,
          order: 3,
        }
      default: {
        const open = [...name.split(':')[2]].map((c) => c === '1') as [
          boolean,
          boolean,
          boolean,
          boolean,
        ]
        return {
          geometry: () => buildTile(open),
          material: () => tileMaterial(kind as TileKind),
          shadow: false,
          order: group === 'water' ? 2 : 1,
        }
      }
    }
  }

  private sync(): void {
    // Until the pieces have downloaded there is nothing to draw them with
    const scenery = getScenery()
    if (!scenery || this.disposed) return
    const wanted = new Map<string, Spot[]>()
    const want = (name: string, spot: Spot) => {
      const spots = wanted.get(name)
      if (spots) spots.push(spot)
      else wanted.set(name, [spot])
    }
    const trims: Array<{ shape: Shape; grass: number; earth?: number }> = []
    const cellShape = (x: number, z: number, size: number): Shape => ({
      type: 'rect',
      x: (x + 0.5) * CELL,
      z: (z + 0.5) * CELL,
      w: size,
      d: size,
      rot: 0,
    })

    for (const { x, z, axis, gate, tall } of this.grid.getFences()) {
      const alongX = axis === 'h'
      want(`fence:${gate ? 'gate' : tall ? 'tall' : 'fence'}`, {
        x: alongX ? (x + 0.5) * CELL : x * CELL,
        z: alongX ? z * CELL : (z + 0.5) * CELL,
        lift: 0,
        yaw: alongX ? 0 : Math.PI / 2,
      })
    }

    for (const pen of this.grid.getPens()) {
      for (const { x, z } of pen.cells) {
        want('pen:floor', { x: (x + 0.5) * CELL, z: (z + 0.5) * CELL, lift: PEN_Y, yaw: 0 })
        trims.push({ shape: cellShape(x, z, CELL), grass: PEN_GRASS })
      }
    }

    const b = this.grid.getBounds()
    const plain = this.grid.getDefaultGround()
    for (let z = b.minZ; z <= b.maxZ; z++) {
      for (let x = b.minX; x <= b.maxX; x++) {
        const at = { x: (x + 0.5) * CELL, z: (z + 0.5) * CELL }
        // Which sides have nothing of the same kind beside them: north, east, south, west
        const sides = (same: (cell: { x: number; z: number }) => boolean) =>
          [
            { x, z: z - 1 },
            { x: x + 1, z },
            { x, z: z + 1 },
            { x: x - 1, z },
          ]
            .map((cell) => (same(cell) ? '0' : '1'))
            .join('')
        const ground = this.grid.getGround({ x, z })
        if (ground !== plain) {
          const open = sides((cell) => this.grid.getGround(cell) === ground)
          want(`ground:${ground}:${open}`, { ...at, lift: GROUND_Y, yaw: 0 })
          trims.push({ shape: cellShape(x, z, CELL - 0.5), grass: TILE_GRASS[ground] ?? 0 })
        }
        const water = this.grid.getWater({ x, z })
        if (water !== 'none') {
          const open = sides((cell) => this.grid.getWater(cell) === water)
          want(`water:${water}:${open}`, { ...at, lift: WATER_Y, yaw: 0 })
          trims.push({ shape: cellShape(x, z, CELL - 0.4), grass: 0 })
        }
        if (this.grid.hasRoof({ x, z })) {
          want('roof:frame', { ...at, lift: ROOF_Y, yaw: 0 })
          want('roof:pane', { ...at, lift: ROOF_Y + 0.05, yaw: 0 })
        }
        for (const kind of this.grid.getProps({ x, z })) {
          // Turn each piece one of four ways, the same way every time, so rows don't look stamped
          const turn = (((x * 7 + z * 13) % 4) + 4) % 4
          want(`prop:${kind}`, { ...at, lift: 0, yaw: (turn * Math.PI) / 2 })
          if (kind !== 'plant') {
            trims.push({ shape: cellShape(x, z, CELL * 0.6), grass: 0, earth: 0.75 })
          }
        }
      }
    }

    for (const [name, layer] of this.layers) {
      if (!wanted.has(name)) this.drop(name, layer)
    }
    for (const [name, spots] of wanted) this.draw(name, spots, scenery)
    this.trim(trims)
  }

  /** Cut the grass for this park again, after another park (a friend's) stood on the same ground. */
  public refreshGround(): void {
    this.trimmed = ''
    this.sync()
  }

  private draw(name: string, spots: Spot[], scenery: Scenery): void {
    const key = JSON.stringify(spots)
    const before = this.layers.get(name)
    if (before?.key === key) return
    if (before) this.drop(name, before)

    const look = this.look(name, scenery)
    let geometry = this.geometries.get(name)
    if (!geometry) {
      geometry = look.geometry()
      this.geometries.set(name, geometry)
    }
    const mesh = new THREE.InstancedMesh(geometry, look.material(), spots.length)
    const m = new THREE.Matrix4()
    spots.forEach((spot, i) => {
      m.makeRotationY(spot.yaw)
      m.setPosition(spot.x, this.heightAt(spot.x, spot.z) + spot.lift, spot.z)
      mesh.setMatrixAt(i, m)
    })
    mesh.name = name
    mesh.castShadow = look.shadow
    mesh.receiveShadow = name !== 'pen:floor'
    mesh.renderOrder = look.order ?? 0
    mesh.computeBoundingSphere()
    this.group.add(mesh)
    this.layers.set(name, { key, mesh, count: spots.length })
  }

  private drop(name: string, layer: Layer): void {
    this.group.remove(layer.mesh)
    layer.mesh.dispose()
    this.layers.delete(name)
  }

  /** Cut the grass under what is built, and let it grow back where something was taken away. */
  private trim(trims: Array<{ shape: Shape; grass: number; earth?: number }>): void {
    const key = JSON.stringify(trims)
    if (!this.ground || key === this.trimmed) return
    this.trimmed = key
    this.ground.restore()
    for (const { shape, grass, earth } of trims) {
      this.ground.stamp(shape, 'grass', grass, 0.35)
      if (earth) this.ground.stamp(shape, 'earth', earth, 0.7)
    }
    this.ground.commit()
  }

  public dispose(): void {
    this.disposed = true
    this.unsubscribe()
    for (const [name, layer] of this.layers) this.drop(name, layer)
    this.group.removeFromParent()
    for (const [name, geometry] of this.geometries) {
      // The shrub belongs to the plant library
      if (name !== 'prop:plant') geometry.dispose()
    }
    this.geometries.clear()
    this.pen.dispose()
    this.pane.dispose()
  }
}
