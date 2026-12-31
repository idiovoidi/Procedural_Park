import { GAME_CONFIG } from '@core/constants'
import { BuildPreview } from '@rendering/park/BuildPreview'
import { ParkView } from '@rendering/park/ParkView'
import type { GroundMap } from '@rendering/world/ground-map'
import {
  aimAtGround,
  BuildController,
  type BuildPlan,
  type BuildResult,
  type BuildTarget,
  type BuildTool,
  CATALOG,
  CATALOG_ITEMS,
  type CatalogItem,
  catalogItemFor,
  costLabel,
  describeMaterials,
  isDragTool,
  type Point,
  tabOf,
} from '@systems/build'
import { BuildCamera, type CameraController } from '@systems/camera'
import type { CurrencyManager } from '@systems/currency'
import type { InputManager } from '@systems/input'
import { buildZoneFootprint } from '@systems/layout/park-sites'
import type { WorldLayout } from '@systems/layout/WorldLayout'
import type { PenGrid } from '@systems/park'
import type { ResourceInventory } from '@systems/production'
import type { StatusTone } from '@ui/components/build-hud'
import type { UIManager } from '@ui/managers'
import * as THREE from 'three'
import { BuildInput, type ScreenPoint } from './BuildInput'

const { MAX_REACH_M, VIEW } = GAME_CONFIG.ECONOMY.BUILD
const CELL = GAME_CONFIG.PARK.CELL_SIZE_M
const BUILD_ZONE_ID = 'build-zone'
/** Remembers which view the player builds in. */
const VIEW_KEY = 'pp.build-view'

interface Dependencies {
  scene: THREE.Scene
  camera: CameraController
  input: InputManager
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
 * Lets the player build the hub, from above (a free pointer over the whole plot) or on foot (the
 * crosshair). In both, press, drag and release lays out a run of fence, a whole pen or an area of
 * ground, and a tap builds one piece. The rules live in BuildController, the input in BuildInput
 * and the ghost in BuildPreview; this class joins them up. ParkView, which is always on, draws
 * what is built.
 */
export class BuildModeManager {
  private readonly deps: Dependencies
  private readonly controller: BuildController
  private readonly view: ParkView
  private readonly preview: BuildPreview
  private readonly buildCamera = new BuildCamera()
  private readonly input: BuildInput
  private hubOpen = true
  /** On touch screens nothing can capture the pointer; the Build button places instead. */
  private touchMode = false
  private active = false
  private above = true
  /** The tab on show, which can differ from the piece in hand's. */
  private tab = CATALOG[0].id
  /** Where the pointer is over the view from above; null when it is elsewhere. */
  private pointer: ScreenPoint | null = null
  /** Where the current drag began on the ground. */
  private dragFrom: Point | null = null
  private cursor: Point | null = null
  private lastTarget: BuildTarget | null = null
  /** The tool to go back to when Remove is put down again. */
  private beforeRemove: BuildTool = 'fence'
  private readonly raycaster = new THREE.Raycaster()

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
    this.preview = new BuildPreview(deps.scene, deps.heightAt)
    this.syncBuildZone(true)
    deps.park.onEdit(() => this.syncBuildZone())
    this.view = new ParkView(deps.scene, deps.park, deps.heightAt, deps.ground)
    this.above = readViewChoice()

    deps.ui.getBuildHud().setCallbacks({
      onSelect: (id) => this.selectItem(CATALOG_ITEMS.find((i) => i.id === id)),
      onTab: (id) => this.showTab(id),
      onRemove: () => this.toggleRemove(),
      onUndo: () => this.undo(),
      onRedo: () => this.redo(),
      onToggleView: () => this.toggleView(),
      onDone: () => this.disable(),
    })
    // Prices, stock and unlocks move while building, and land gets dearer with each strip.
    const refresh = () => this.refreshHud()
    deps.currency.onBalanceChange(refresh)
    deps.resources.onChange(refresh)
    deps.park.onEdit(refresh)

    this.input = new BuildInput({
      isAbove: () => this.above,
      onPress: () => {
        this.track()
        this.dragFrom = this.cursor
      },
      onRelease: () => this.release(),
      onCancel: () => {
        const dragging = this.dragFrom !== null
        this.dragFrom = null
        return dragging
      },
      onRemoveAt: () => this.removeAtCursor(),
      onPointer: (at) => {
        this.pointer = at
      },
      onTurn: (radians) => this.buildCamera.turn(radians),
      onZoom: (factor) => this.buildCamera.zoom(factor),
      onPan: (dx, dy) => {
        const scale = this.buildCamera.metresPerPixel(window.innerHeight)
        this.buildCamera.move(-dx * scale, dy * scale)
      },
      onStep: (direction) => this.stepPiece(direction),
      onPick: (index) => this.selectItem(CATALOG.find((t) => t.id === this.tab)?.items[index]),
      onTab: (index) => CATALOG[index] && this.showTab(CATALOG[index].id, true),
      onRemoveTool: () => this.toggleRemove(),
      onUndo: () => this.undo(),
      onRedo: () => this.redo(),
      onToggleView: () => this.toggleView(),
      onLeave: () => this.disable(),
    })
    // A controller's buttons arrive as named actions.
    const whenBuilding = (act: () => void) => () => {
      if (this.active) act()
    }
    deps.input.on(
      'build.place',
      whenBuilding(() => this.placeAtAim())
    )
    deps.input.on(
      'build.remove',
      whenBuilding(() => this.removeAtCursor())
    )
    deps.input.on(
      'build.undo',
      whenBuilding(() => this.undo())
    )
    deps.input.on(
      'build.previousTool',
      whenBuilding(() => this.stepPiece(-1))
    )
    deps.input.on(
      'build.nextTool',
      whenBuilding(() => this.stepPiece(1))
    )
    deps.input.on(
      'build.toggleView',
      whenBuilding(() => this.toggleView())
    )
  }

  // ---- State ------------------------------------------------------------------------------------

  public isActive(): boolean {
    return this.active
  }

  /** Building with the view from above (rather than on foot, or not at all). */
  public isAbove(): boolean {
    return this.active && this.above
  }

  /** The ground point being aimed at, or null. */
  public getCursor(): Point | null {
    return this.active ? this.cursor : null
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
  }

  /** Cut the grass under what is built again, after the park's ground was laid afresh. */
  public refreshGround(): void {
    this.view.refreshGround()
  }

  public setTouchMode(on: boolean): void {
    this.touchMode = on
    this.deps.ui.getBuildHud().setTouch(on)
  }

  public toggle(): void {
    if (this.active) this.disable()
    else if (!this.hubOpen) this.deps.ui.showToast('🔨 You can only build at home')
    else this.enable()
  }

  public enable(): void {
    if (this.active) return
    this.active = true
    const { camera, input, ui } = this.deps
    // Building is done on foot or from above: leave the automatic ride.
    if (camera.getMode() === 'ride') camera.setMode('freeroam')
    input.setBuilding(true)
    this.input.start()
    this.preview.setVisible(true)
    this.enterView()
    this.refreshHud()
    ui.getBuildHud().show()
    document.body.classList.add('building')
  }

  public disable(): void {
    if (!this.active) return
    this.active = false
    const { camera, input, ui } = this.deps
    this.input.stop()
    input.setBuilding(false)
    input.setContext('game')
    camera.setViewDriver(null)
    this.preview.setVisible(false)
    this.controller.clearHistory()
    this.dragFrom = null
    this.cursor = null
    this.pointer = null
    this.lastTarget = null
    ui.getBuildHud().hide()
    document.body.classList.remove('building', 'build-above')
  }

  // ---- The two views ----------------------------------------------------------------------------

  private toggleView(): void {
    this.above = !this.above
    saveViewChoice(this.above)
    this.dragFrom = null
    this.enterView()
    this.refreshHud()
  }

  private enterView(): void {
    const { camera, input } = this.deps
    document.body.classList.toggle('build-above', this.above)
    this.preview.setGrid(this.above)
    this.pointer = null
    if (!this.above) {
      camera.setViewDriver(null)
      input.setContext('game')
      return
    }
    input.exitPointerLock()
    input.setContext('build')
    // Start over whatever the player is looking at, facing the same way.
    const eyes = camera.getPlayerPosition()
    const yaw = camera.getYaw()
    const calm = document.documentElement.classList.contains('reduce-motion')
    this.buildCamera.start(
      camera.camera,
      eyes.x - Math.sin(yaw) * 6,
      eyes.z - Math.cos(yaw) * 6,
      yaw,
      !calm
    )
    camera.setViewDriver((view, dt) => this.driveCamera(view, dt))
  }

  private driveCamera(view: THREE.PerspectiveCamera, dt: number): void {
    const { input, heightAt } = this.deps
    const held = (...keys: string[]) => keys.some((k) => input.isKeyDown(k))
    const axis = (plus: boolean, minus: boolean) => Number(plus) - Number(minus)
    const stick = input.getVirtualMove()
    const look = input.getVirtualLookRate()

    const speed = this.buildCamera.getDistance() * VIEW.MOVE_PER_S * dt * (held('Shift') ? 2 : 1)
    this.buildCamera.move(
      (axis(held('d', 'ArrowRight'), held('a', 'ArrowLeft')) + stick.x) * speed,
      (axis(held('w', 'ArrowUp'), held('s', 'ArrowDown')) + stick.y) * speed
    )
    this.buildCamera.turn((axis(held('q'), held('e')) - look.x) * VIEW.TURN_RAD_PER_S * dt)
    this.buildCamera.zoom(Math.exp(-look.y * VIEW.ZOOM_PER_S * dt))
    const focus = this.buildCamera.getFocus()
    this.buildCamera.update(dt, view, heightAt(focus.x, focus.z))
  }

  // ---- Pieces -----------------------------------------------------------------------------------

  /** Pick a tool by name, as the balance tools and tests do. */
  public selectTool(tool: BuildTool): void {
    if (tool === 'remove') {
      this.controller.setTool(tool)
      this.refreshHud()
      return
    }
    this.selectItem(catalogItemFor(tool, this.controller.getGroundType()) ?? undefined)
  }

  private selectItem(item: CatalogItem | undefined): void {
    if (!item) return
    this.controller.setTool(item.tool)
    if (item.ground) this.controller.setGroundType(item.ground)
    this.tab = tabOf(item.id)?.id ?? this.tab
    this.dragFrom = null
    this.refreshHud()
  }

  /** Show a tab. By key, its first piece comes to hand too, since nothing was clicked yet. */
  private showTab(id: string, pick = false): void {
    this.tab = id
    if (pick) this.selectItem(CATALOG.find((t) => t.id === id)?.items[0])
    this.refreshHud()
  }

  private stepPiece(direction: 1 | -1): void {
    const now = this.itemInHand()
    const at = now ? CATALOG_ITEMS.indexOf(now) : -1
    const n = CATALOG_ITEMS.length
    this.selectItem(CATALOG_ITEMS[(at + direction + n) % n])
  }

  private toggleRemove(): void {
    const tool = this.controller.getTool()
    if (tool === 'remove') {
      this.selectTool(this.beforeRemove)
      return
    }
    this.beforeRemove = tool
    this.selectTool('remove')
  }

  private itemInHand(): CatalogItem | null {
    return catalogItemFor(this.controller.getTool(), this.controller.getGroundType())
  }

  private undo(): void {
    this.dragFrom = null
    const { ok, message } = this.controller.undo()
    this.deps.ui.showToast(ok ? message : `⚠️ ${message}`)
    this.refreshHud()
  }

  private redo(): void {
    this.dragFrom = null
    const { ok, message } = this.controller.redo()
    this.deps.ui.showToast(ok ? message : `⚠️ ${message}`)
    this.refreshHud()
  }

  private refreshHud(): void {
    if (!this.active) return
    const { currency, resources, ui } = this.deps
    const c = this.controller
    const balance = currency.getBalance()
    const price = (item: CatalogItem) => ({
      coins: c.toolCost(item.tool),
      materials: c.toolMaterials(item.tool, item.ground),
    })
    const hand = this.itemInHand()
    const removing = c.getTool() === 'remove'
    const needs = hand ? price(hand).materials : undefined

    ui.getBuildHud().render({
      tabs: CATALOG.map(({ id, label }) => ({ id, label })),
      tab: this.tab,
      items: (CATALOG.find((t) => t.id === this.tab)?.items ?? []).map((item) => {
        const { coins, materials } = price(item)
        const stocked = Object.entries(materials ?? {}).every(
          ([type, n]) => resources.get(type as keyof typeof materials) >= (n ?? 0)
        )
        return {
          id: item.id,
          icon: item.ground ?? item.tool,
          label: item.label,
          cost: item.ground === 'meadow' ? 'free' : costLabel(coins, materials),
          affordable: balance >= (coins ?? 0) && stocked,
          lock: c.toolLock(item.tool),
        }
      }),
      active: removing ? 'remove' : (hand?.id ?? ''),
      title: removing ? 'Remove' : (hand?.label ?? ''),
      about: removing
        ? 'Click a piece, or drag a box round several. Half the price comes back.'
        : ((hand && c.toolLock(hand.tool)) ?? hand?.about ?? ''),
      stock: needs
        ? `You have ${Object.keys(needs)
            .map((type) => `${resources.get(type as keyof typeof needs)} ${type}`)
            .join(' and ')}.`
        : '',
      canUndo: c.canUndo(),
      canRedo: c.canRedo(),
      above: this.above,
    })
  }

  // ---- Aiming and building ------------------------------------------------------------------------

  /** Keeps the map's build-zone outline and the drawn grid in step with the zone as it grows. */
  private syncBuildZone(force = false): void {
    const { park, layout } = this.deps
    const bounds = park.getBounds()
    const next = buildZoneFootprint(bounds)
    const current = layout.get(BUILD_ZONE_ID)?.shape
    const changed = JSON.stringify(current) !== JSON.stringify(next.shape)
    if (changed) layout.add(next)
    if (!changed && !force) return
    this.preview.setBounds(bounds)
    this.buildCamera.setLimits({
      minX: bounds.minX * CELL,
      maxX: (bounds.maxX + 1) * CELL,
      minZ: bounds.minZ * CELL,
      maxZ: (bounds.maxZ + 1) * CELL,
    })
  }

  /** The world point being aimed at on the ground, or null: under the pointer, or the crosshair. */
  public getAimPoint(): { x: number; z: number } | null {
    const { camera, heightAt, input } = this.deps
    const eye = camera.camera
    if (!this.isAbove()) {
      const dir = eye.getWorldDirection(new THREE.Vector3())
      const floorY = heightAt(eye.position.x + dir.x * 3, eye.position.z + dir.z * 3)
      return aimAtGround(eye.position, dir, floorY, MAX_REACH_M)
    }
    // A controller has no pointer: it aims with the middle of the view.
    const stick = input.getVirtualMove()
    if (stick.x !== 0 || stick.y !== 0) this.pointer = null
    const at = this.pointer
    if (!at && !input.isPadConnected()) return null
    const ndc = at
      ? new THREE.Vector2((at.x / window.innerWidth) * 2 - 1, 1 - (at.y / window.innerHeight) * 2)
      : new THREE.Vector2(0, 0)
    this.raycaster.setFromCamera(ndc, eye)
    const { origin, direction } = this.raycaster.ray
    const focus = this.buildCamera.getFocus()
    const reach = VIEW.MAX_DISTANCE_M * 3
    const first = aimAtGround(origin, direction, heightAt(focus.x, focus.z), reach)
    // Once more at the height found, so a slope doesn't put the piece beside the pointer.
    return first && aimAtGround(origin, direction, heightAt(first.x, first.z), reach)
  }

  private track(): void {
    const at = this.getAimPoint()
    this.cursor = at && { x: at.x, z: at.z }
  }

  /** What letting go now would do. */
  private currentPlan(): BuildPlan | null {
    if (!this.cursor) return null
    const drag = this.dragFrom && isDragTool(this.controller.getTool())
    return this.controller.previewDrag(
      drag && this.dragFrom ? this.dragFrom : this.cursor,
      this.cursor
    )
  }

  private release(): void {
    if (!this.dragFrom) return
    this.track()
    const plan = this.currentPlan()
    this.dragFrom = null
    if (plan) this.commit(plan)
  }

  private commit(plan: BuildPlan): boolean {
    const pensBefore = this.deps.park.getPens().length
    const { ok, message } = this.controller.commitPlan(plan)
    const closed = ok && this.deps.park.getPens().length > pensBefore
    this.deps.ui.showToast(
      !ok ? `⚠️ ${message}` : closed ? `🔨 ${message}. The pen is closed.` : `🔨 ${message}`
    )
    this.refreshHud()
    return ok
  }

  /** Build (or remove, with the remove tool) at whatever is aimed at. */
  public placeAtAim(): BuildResult | null {
    const point = this.getAimPoint()
    if (!point) return null
    const result = this.controller.commit(point.x, point.z)
    this.deps.ui.showToast(result.ok ? `🔨 ${result.message}` : `⚠️ ${result.message}`)
    this.refreshHud()
    return result
  }

  /** Right-click: take away the piece under the pointer without putting down the one in hand. */
  private removeAtCursor(): void {
    const previous = this.controller.getTool()
    this.controller.setTool('remove')
    this.placeAtAim()
    this.controller.setTool(previous)
    this.refreshHud()
  }

  /** Called every frame while the game is running. */
  public update(): void {
    if (!this.active) return
    this.track()
    const plan = this.currentPlan()
    this.lastTarget = plan?.targets[0] ?? plan?.blocked[0] ?? null
    this.preview.show(plan)
    this.showStatus(plan)
  }

  private showStatus(plan: BuildPlan | null): void {
    const hud = this.deps.ui.getBuildHud()
    hud.moveStatus(this.above ? this.pointer : null)
    const [text, tone] = this.describe(plan)
    hud.setStatus(text, tone)
  }

  private describe(plan: BuildPlan | null): [string, StatusTone] {
    // Clicks only build once the mouse is captured, so say so instead of silently doing nothing.
    if (!this.above && !document.pointerLockElement && !this.touchMode) {
      return ['Click the view to aim with the mouse', 'neutral']
    }
    if (!plan) return [this.above ? '' : 'Aim at the ground', 'neutral']
    const size = plan.size ? `${plan.size.w} × ${plan.size.d} pen: ` : ''
    if (!plan.valid) return [`${size}${plan.reason ?? 'Cannot build here'}`, 'bad']

    const parts: string[] = []
    const net = plan.cost - plan.refund
    if (plan.action === 'remove') {
      parts.push(`Remove ${plan.label}`)
      if (plan.refund > 0) parts.push(`+🪙 ${plan.refund}`)
      if (plan.materialRefund) parts.push(`+${describeMaterials(plan.materialRefund)}`)
    } else {
      parts.push(plan.targets.length > 1 || size ? `${size}${plan.label}` : `Build ${plan.label}`)
      if (net > 0) parts.push(`🪙 ${net}`)
      if (net < 0) parts.push(`+🪙 ${-net}`)
      if (plan.materials) parts.push(describeMaterials(plan.materials))
      if (plan.blocked.length > 0) parts.push(`(${plan.blocked.length} won't fit)`)
    }
    return [parts.join('  '), 'good']
  }

  public dispose(): void {
    this.disable()
    this.view.dispose()
    this.preview.dispose()
  }
}

function readViewChoice(): boolean {
  try {
    return localStorage.getItem(VIEW_KEY) !== 'walk'
  } catch {
    return true
  }
}

function saveViewChoice(above: boolean): void {
  try {
    localStorage.setItem(VIEW_KEY, above ? 'above' : 'walk')
  } catch {
    // Private browsing: the choice lasts until the page closes.
  }
}
