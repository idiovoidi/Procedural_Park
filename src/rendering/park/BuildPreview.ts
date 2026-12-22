/**
 * BuildPreview
 * What build mode draws in the world before anything is built: the grid lines of the build zone
 * and its edge, and a see-through shape for every piece the current drag would place, skip or
 * take away. It is told what to show and owns no rules.
 */

import { GAME_CONFIG } from '@core/constants'
import type { BuildPlan, BuildTarget } from '@systems/build'
import { zoneOutline } from '@systems/build/zoneOutline'
import type { GridBounds } from '@systems/park'
import * as THREE from 'three'

const CELL = GAME_CONFIG.PARK.CELL_SIZE_M

const COLORS = { place: 0xd8f58a, blocked: 0xff5a3c, remove: 0xffa63d } as const
const FENCE_HEIGHT: Partial<Record<BuildTarget['tool'], number>> = { tallFence: 3, gate: 1.05 }
const FLAT: ReadonlySet<BuildTarget['tool']> = new Set(['pond', 'ground'])
const ROOF_Y = 3.4
/** Lines sit just above the ground, clear of laid tiles and most of the grass. */
const LINE_Y = 0.14
const EDGE_WIDTH_M = 0.16

type HeightAt = (x: number, z: number) => number

export class BuildPreview {
  private readonly group = new THREE.Group()
  private readonly heightAt: HeightAt
  private readonly solid: THREE.InstancedMesh
  private readonly edge: THREE.Mesh
  private readonly grid: THREE.LineSegments
  private readonly matrix = new THREE.Matrix4()
  private readonly color = new THREE.Color()
  private gridOn = false

  constructor(scene: THREE.Scene, heightAt: HeightAt) {
    this.heightAt = heightAt
    this.group.name = 'BuildPreview'
    this.solid = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
        fog: false,
        toneMapped: false,
      }),
      GAME_CONFIG.ECONOMY.BUILD.VIEW.MAX_PREVIEW_PIECES
    )
    this.solid.count = 0
    this.solid.frustumCulled = false
    this.solid.renderOrder = 5
    // Instance colours have to exist before the first draw for the shader to use them.
    this.solid.setColorAt(0, this.color.set(COLORS.place))

    const line = (opacity: number, color: number) =>
      new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false })
    // A ribbon rather than a line: one-pixel lines vanish into the grass from above.
    this.edge = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshBasicMaterial({
        color: 0xf6c945,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        fog: false,
        toneMapped: false,
      })
    )
    this.grid = new THREE.LineSegments(new THREE.BufferGeometry(), line(0.5, 0xf3eedb))
    this.edge.renderOrder = 4
    this.grid.renderOrder = 3
    this.group.add(this.edge, this.grid, this.solid)
    this.group.visible = false
    scene.add(this.group)
  }

  public setVisible(visible: boolean): void {
    this.group.visible = visible
    if (!visible) this.show(null)
  }

  /** Cell lines are for the view from above; on foot they would clutter the park. */
  public setGrid(on: boolean): void {
    this.gridOn = on
    this.grid.visible = on
  }

  /** Redraw the zone's edge and its cell lines, following the ground. */
  public setBounds(bounds: GridBounds): void {
    const at = (x: number, z: number) => new THREE.Vector3(x, this.heightAt(x, z) + LINE_Y, z)
    this.edge.geometry.dispose()
    this.edge.geometry = ribbon(zoneOutline(bounds, CELL / 2).map((p) => at(p.x, p.z)))
    const lines: THREE.Vector3[] = []
    for (let z = bounds.minZ; z <= bounds.maxZ + 1; z++) {
      for (let x = bounds.minX; x <= bounds.maxX + 1; x++) {
        const here = at(x * CELL, z * CELL)
        if (x <= bounds.maxX) lines.push(here, at((x + 1) * CELL, z * CELL))
        if (z <= bounds.maxZ) lines.push(here, at(x * CELL, (z + 1) * CELL))
      }
    }
    this.grid.geometry.dispose()
    this.grid.geometry = new THREE.BufferGeometry().setFromPoints(lines)
    this.grid.visible = this.gridOn
  }

  /** Show what a plan would do, or nothing. */
  public show(plan: BuildPlan | null): void {
    let count = 0
    const add = (target: BuildTarget, color: number) => {
      if (count >= this.solid.instanceMatrix.count) return
      this.place(target)
      this.solid.setMatrixAt(count, this.matrix)
      this.solid.setColorAt(count, this.color.set(color))
      count++
    }
    if (plan) {
      const color =
        plan.action === 'remove' ? COLORS.remove : plan.valid ? COLORS.place : COLORS.blocked
      for (const t of plan.targets) add(t, color)
      for (const t of plan.blocked) add(t, COLORS.blocked)
    }
    this.solid.count = count
    this.solid.instanceMatrix.needsUpdate = true
    if (this.solid.instanceColor) this.solid.instanceColor.needsUpdate = true
  }

  /** Set the matrix to the box that stands for a piece. */
  private place(target: BuildTarget): void {
    const set = (x: number, z: number, w: number, h: number, d: number, lift = 0) =>
      this.matrix.makeScale(w, h, d).setPosition(x, this.heightAt(x, z) + lift + h / 2, z)

    if (target.land) {
      const { strip } = target.land
      const w = (strip.maxX - strip.minX + 1) * CELL
      const d = (strip.maxZ - strip.minZ + 1) * CELL
      set(strip.minX * CELL + w / 2, strip.minZ * CELL + d / 2, w, 0.25, d)
      return
    }
    if (target.kind === 'edge' && target.edge) {
      const e = target.edge
      const alongX = e.axis === 'h'
      const h = FENCE_HEIGHT[target.tool] ?? 1.25
      const x = alongX ? (e.x + 0.5) * CELL : e.x * CELL
      const z = alongX ? e.z * CELL : (e.z + 0.5) * CELL
      set(x, z, alongX ? CELL : 0.24, h, alongX ? 0.24 : CELL)
      return
    }
    const x = (target.cell.x + 0.5) * CELL
    const z = (target.cell.z + 0.5) * CELL
    const roof = target.tool === 'roof' || target.layer === 'roof'
    const flat =
      FLAT.has(target.tool) ||
      target.layer === 'water' ||
      target.layer === 'ground' ||
      !target.valid
    const size = CELL * (flat || roof ? 0.96 : 0.8)
    set(x, z, size, roof ? 0.15 : flat ? 0.12 : 0.9, size, roof ? ROOF_Y : 0)
  }

  public dispose(): void {
    this.group.removeFromParent()
    for (const o of [this.solid, this.edge, this.grid]) {
      o.geometry.dispose()
      ;(o.material as THREE.Material).dispose()
    }
    this.solid.dispose()
  }
}

/** A flat strip along a closed loop of points. */
function ribbon(points: THREE.Vector3[]): THREE.BufferGeometry {
  const quads: number[] = []
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length]
    const length = Math.hypot(b.x - a.x, b.z - a.z)
    if (length === 0) return
    const nx = ((b.z - a.z) / length) * (EDGE_WIDTH_M / 2)
    const nz = (-(b.x - a.x) / length) * (EDGE_WIDTH_M / 2)
    const corner = (p: THREE.Vector3, side: 1 | -1) => [p.x + nx * side, p.y, p.z + nz * side]
    quads.push(...corner(a, 1), ...corner(b, 1), ...corner(b, -1))
    quads.push(...corner(a, 1), ...corner(b, -1), ...corner(a, -1))
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(quads, 3))
  return geometry
}
