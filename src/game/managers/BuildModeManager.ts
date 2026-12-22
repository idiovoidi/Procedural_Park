import { GAME_CONFIG } from '@core/constants'
import { ParkView } from '@rendering/park/ParkView'
import type { GroundMap } from '@rendering/world/ground-map'
import {
  aimAtGround,
  BUILD_TOOLS,
  BuildController,
  type BuildResult,
  type BuildTarget,
  type BuildTool,
  costLabel,
  describeMaterials,
  GROUND_LABELS,
  TOOL_LABELS,
} from '@systems/build'
import { zoneOutline } from '@systems/build/zoneOutline'
import type { CameraController } from '@systems/camera'
import type { CurrencyManager } from '@systems/currency'
import { buildZoneFootprint } from '@systems/layout/park-sites'
import type { WorldLayout } from '@systems/layout/WorldLayout'
import type { PenGrid } from '@systems/park'
import type { ResourceInventory } from '@systems/production'
import type { UIManager } from '@ui/managers'
import * as THREE from 'three'

const { MAX_REACH_M } = GAME_CONFIG.ECONOMY.BUILD
const CELL = GAME_CONFIG.PARK.CELL_SIZE_M

const BUILD_ZONE_ID = 'build-zone'
const GHOST_COLORS = { place: 0x44ff88, invalid: 0xff4455, remove: 0xffaa33 }

/** Digit key for each tool slot: 1..9, then 0. Tools past the tenth have no key (click them). */
const slotKey = (index: number): string => (index < 10 ? String((index + 1) % 10) : '')

interface Dependencies {
  scene: THREE.Scene
  camera: CameraController
  park: PenGrid
  currency: CurrencyManager
  /** Carried resources; some pieces cost materials from it as well as coins. */
  resources: ResourceInventory
  ui: UIManager
  heightAt: (x: number, z: number) => number
  /** Everything on the ground; build placements must stay clear of it. */
  layout: WorldLayout
  /** The hub's ground, so grass is cut where things are built. */
  ground?: GroundMap | null
}

/**
 * BuildModeManager
 * Lets the player build the hub in first person: aim with the crosshair, see a coloured
 * ghost of what would be built, click to build and right-click to remove. The rules live in
 * BuildController; this class only turns camera, keys and clicks into calls to it, and draws
 * the ghost. The built park itself is drawn by ParkView, which is always on.
 */
export class BuildModeManager {
  private readonly deps: Dependencies
  private readonly controller: BuildController
  private readonly view: ParkView
  private hubOpen = true
  /** On touch screens nothing can capture the pointer; the Build button places instead. */
  private touchMode = false
  private readonly ghost: THREE.Mesh
  /** Faint line round the build zone, shown only in build mode. */
  private readonly zoneLine: THREE.LineLoop
  private active = false
  private lastTarget: BuildTarget | null = null

  constructor(deps: Dependencies) {
    this.deps = deps
    this.controller = new BuildController(
      deps.park,
      deps.currency,
      {
        // The build zone itself is where building is allowed; everything else is an obstacle.
        blockReason: (shape) => deps.layout.blockReason(shape, 0, [BUILD_ZONE_ID]),
      },
      deps.resources
    )
    this.zoneLine = new THREE.LineLoop(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: 0xfff3c4, transparent: true, opacity: 0.55 })
    )
    this.zoneLine.visible = false
    this.zoneLine.renderOrder = 1
    deps.scene.add(this.zoneLine)
    this.syncBuildZone()
    deps.park.onEdit(() => this.syncBuildZone())
    this.view = new ParkView(deps.scene, deps.park, deps.heightAt, deps.ground)

    this.ghost = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.45, depthWrite: false })
    )
    this.ghost.visible = false
    this.ghost.renderOrder = 2
    deps.scene.add(this.ghost)

    const hud = deps.ui.getBuildHud()
    this.refreshHudTools()
    // Land gets dearer with each strip bought: keep the Buy land slot's price current.
    let landCost = this.controller.toolCost('land')
    deps.park.onEdit(() => {
      const next = this.controller.toolCost('land')
      if (next !== landCost) {
        landCost = next
        this.refreshHudTools()
      }
    })
    hud.setOnSelect((id) => this.selectTool(id as BuildTool))

    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('mousedown', this.onMouseDown)
    window.addEventListener('contextmenu', this.onContextMenu)
    window.addEventListener('wheel', this.onWheel, { passive: true })
  }

  /** Lists the tools in the build HUD; the Ground slot names the ground type it lays. */
  private refreshHudTools(): void {
    const hud = this.deps.ui.getBuildHud()
    hud.setTools(
      BUILD_TOOLS.map((tool, i) => ({
        id: tool,
        key: slotKey(i),
        label:
          tool === 'ground'
            ? `Ground: ${GROUND_LABELS[this.controller.getGroundType()]}`
            : `${TOOL_LABELS[tool]}${this.controller.toolLock(tool) ? ' 🔒' : ''}`,
        cost: costLabel(this.controller.toolCost(tool), this.controller.toolMaterials(tool)),
      }))
    )
    hud.setActive(this.controller.getTool())
  }

  /** Keeps the map's build-zone outline in step with the grid as the zone grows. */
  private syncBuildZone(): void {
    const next = buildZoneFootprint(this.deps.park.getBounds())
    const current = this.deps.layout.get(BUILD_ZONE_ID)?.shape
    if (JSON.stringify(current) !== JSON.stringify(next.shape)) {
      this.deps.layout.add(next)
      this.drawZoneLine()
    } else if (!this.zoneLine.geometry.getAttribute('position')) {
      this.drawZoneLine()
    }
  }

  /** Lays the zone outline just above the ground, following the terrain. */
  private drawZoneLine(): void {
    const { heightAt } = this.deps
    const points = zoneOutline(this.deps.park.getBounds(), CELL / 2).map(
      (p) => new THREE.Vector3(p.x, heightAt(p.x, p.z) + 0.15, p.z)
    )
    this.zoneLine.geometry.dispose()
    this.zoneLine.geometry = new THREE.BufferGeometry().setFromPoints(points)
  }

  public isActive(): boolean {
    return this.active
  }

  /** What the last frame's aim would build or remove (null when not aiming at ground). */
  public getLastTarget(): BuildTarget | null {
    return this.lastTarget
  }

  public getController(): BuildController {
    return this.controller
  }

  /** False while on an expedition: the ranch is out of reach, so it is hidden and not editable. */
  public setHubOpen(open: boolean): void {
    this.hubOpen = open
    this.view.group.visible = open
    if (!open) this.disable()
    else {
      // A friend's park may have stood here meanwhile
      this.syncBuildZone()
      this.view.refreshGround()
    }
    this.zoneLine.visible = this.active && open
  }

  public setTouchMode(on: boolean): void {
    this.touchMode = on
  }

  public toggle(): void {
    if (this.active) this.disable()
    else if (!this.hubOpen) this.deps.ui.showToast('🔨 You can only build at the hub')
    else this.enable()
  }

  public enable(): void {
    if (this.active) return
    this.active = true
    const { camera, ui } = this.deps
    // Building is a first-person activity: leave the automatic ride.
    if (camera.getMode() === 'ride') camera.setMode('freeroam')
    // The park tier may have opened tools since the bar was last drawn.
    this.refreshHudTools()
    ui.getBuildHud().show()
    this.zoneLine.visible = true
    ui.showToast('🔨 Build mode: click to build, right-click to remove')
  }

  public disable(): void {
    if (!this.active) return
    this.active = false
    this.ghost.visible = false
    this.zoneLine.visible = false
    this.lastTarget = null
    this.deps.ui.getBuildHud().hide()
  }

  /**
   * Pick a tool. Picking the Ground tool while it is already in hand steps on to the next
   * ground type (wetland, forest floor, rock ...), so one slot covers them all.
   */
  public selectTool(tool: BuildTool): void {
    if (tool === 'ground' && this.controller.getTool() === 'ground') {
      const type = this.controller.cycleGroundType()
      this.refreshHudTools()
      this.deps.ui.showToast(`🔨 Ground: ${GROUND_LABELS[type]} (pick Ground again to change)`)
      return
    }
    this.controller.setTool(tool)
    this.deps.ui.getBuildHud().setActive(this.controller.getTool())
  }

  /** Shows the strip of land a purchase would add as a flat slab. Returns false for other tools. */
  private drawLandGhost(target: BuildTarget): boolean {
    if (!target.land) return false
    const { strip } = target.land
    const w = (strip.maxX - strip.minX + 1) * CELL
    const d = (strip.maxZ - strip.minZ + 1) * CELL
    const cx = strip.minX * CELL + w / 2
    const cz = strip.minZ * CELL + d / 2
    this.ghost.scale.set(w, 0.2, d)
    this.ghost.position.set(cx, this.deps.heightAt(cx, cz) + 0.1, cz)
    this.ghost.visible = true
    return true
  }

  /** The world point the crosshair is aimed at on the ground, or null. */
  public getAimPoint(): { x: number; z: number } | null {
    const { camera } = this.deps
    const origin = camera.camera.position
    const dir = camera.camera.getWorldDirection(new THREE.Vector3())
    const floorY = this.deps.heightAt(origin.x + dir.x * 3, origin.z + dir.z * 3)
    return aimAtGround(origin, dir, floorY, MAX_REACH_M)
  }

  /** Build (or remove, with the remove tool) at whatever the crosshair is aimed at. */
  public placeAtAim(): BuildResult | null {
    const point = this.getAimPoint()
    if (!point) return null
    const result = this.controller.commit(point.x, point.z)
    this.deps.ui.showToast(result.ok ? `🔨 ${result.message}` : `⚠️ ${result.message}`)
    return result
  }

  /** Called every frame while the game is running. */
  public update(): void {
    if (!this.active) return

    const point = this.getAimPoint()
    const target = point ? this.controller.preview(point.x, point.z) : null
    this.lastTarget = target
    this.updateGhost(target)
    this.updateStatus(target)
  }

  private updateStatus(target: BuildTarget | null): void {
    const hud = this.deps.ui.getBuildHud()
    // Clicks only build once the mouse is captured, so say so instead of silently doing nothing.
    if (!document.pointerLockElement && !this.touchMode) {
      hud.setStatus('Click the game view to capture the mouse, then click to build', 'neutral')
      return
    }
    if (!target) {
      hud.setStatus('Aim at the ground', 'neutral')
      return
    }
    if (!target.valid) {
      hud.setStatus(target.reason ?? 'Cannot build here', 'bad')
      return
    }
    const parts: string[] = []
    if (target.action === 'remove') {
      parts.push(`Remove ${target.label}`)
      if (target.refund > 0) parts.push(`+🪙 ${target.refund}`)
      if (target.materialRefund) parts.push(`+${describeMaterials(target.materialRefund)}`)
    } else {
      parts.push(`${target.action === 'replace' ? 'Replace with' : 'Build'} ${target.label}`)
      const net = target.cost - target.refund
      if (net > 0) parts.push(`-🪙 ${net}`)
      if (target.materials) parts.push(`-${describeMaterials(target.materials)}`)
    }
    hud.setStatus(parts.join('  '), 'good')
  }

  private updateGhost(target: BuildTarget | null): void {
    if (!target) {
      this.ghost.visible = false
      return
    }
    const { heightAt } = this.deps
    const color = !target.valid
      ? GHOST_COLORS.invalid
      : target.action === 'remove'
        ? GHOST_COLORS.remove
        : GHOST_COLORS.place
    ;(this.ghost.material as THREE.MeshBasicMaterial).color.setHex(color)
    if (this.drawLandGhost(target)) return

    if (target.kind === 'edge' && target.edge) {
      const e = target.edge
      const alongX = e.axis === 'h'
      const height = target.tool === 'tallFence' ? 3 : target.tool === 'gate' ? 1.05 : 1.2
      const cx = alongX ? (e.x + 0.5) * CELL : e.x * CELL
      const cz = alongX ? e.z * CELL : (e.z + 0.5) * CELL
      this.ghost.scale.set(alongX ? CELL : 0.22, height, alongX ? 0.22 : CELL)
      this.ghost.position.set(cx, heightAt(cx, cz) + height / 2, cz)
    } else {
      const cx = (target.cell.x + 0.5) * CELL
      const cz = (target.cell.z + 0.5) * CELL
      const isRoof = target.tool === 'roof'
      const isFlat = target.tool === 'pond' || target.tool === 'ground'
      const height = isRoof ? 0.15 : isFlat ? 0.12 : 0.9
      this.ghost.scale.set(CELL * 0.9, height, CELL * 0.9)
      this.ghost.position.set(cx, heightAt(cx, cz) + (isRoof ? 3.4 : height / 2), cz)
    }
    this.ghost.visible = true
  }

  // ---- Input ----------------------------------------------------------------------------------

  private onKeyDown = (e: KeyboardEvent): void => {
    if (!this.active || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
    if (e.key < '0' || e.key > '9' || e.key.length !== 1) return
    const index = (Number(e.key) + 9) % 10 // '1' -> 0 ... '9' -> 8, '0' -> 9 (the tenth tool)
    const tool = BUILD_TOOLS[index]
    if (tool) this.selectTool(tool)
  }

  private onMouseDown = (e: MouseEvent): void => {
    // Only act on clicks in the 3D view with the mouse captured. The first click into the
    // game just captures the pointer, so it must not also build.
    if (!this.active || !document.pointerLockElement) return
    if (!(e.target instanceof HTMLCanvasElement)) return

    if (e.button === 0) {
      this.placeAtAim()
    } else if (e.button === 2) {
      const previous = this.controller.getTool()
      this.controller.setTool('remove')
      this.placeAtAim()
      this.controller.setTool(previous)
    }
  }

  /** Mouse wheel steps through the tools while the mouse is captured. */
  private onWheel = (e: WheelEvent): void => {
    if (!this.active || !document.pointerLockElement || e.deltaY === 0) return
    const current = BUILD_TOOLS.indexOf(this.controller.getTool())
    const step = e.deltaY > 0 ? 1 : -1
    const next = (current + step + BUILD_TOOLS.length) % BUILD_TOOLS.length
    this.selectTool(BUILD_TOOLS[next])
  }

  private onContextMenu = (e: MouseEvent): void => {
    if (this.active && e.target instanceof HTMLCanvasElement) e.preventDefault()
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('mousedown', this.onMouseDown)
    window.removeEventListener('contextmenu', this.onContextMenu)
    window.removeEventListener('wheel', this.onWheel)
    this.view.dispose()
    this.ghost.removeFromParent()
    this.ghost.geometry.dispose()
    ;(this.ghost.material as THREE.Material).dispose()
    this.zoneLine.removeFromParent()
    this.zoneLine.geometry.dispose()
    ;(this.zoneLine.material as THREE.Material).dispose()
  }
}
