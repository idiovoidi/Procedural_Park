/**
 * BuildController
 * The rules of build mode, with no rendering: given where the player is aiming and which
 * tool they hold, work out what would be built (or removed), whether it is allowed, what
 * it costs, and then do it.
 *
 * Fences snap to the nearest cell edge; everything else snaps to a cell. The 3D layer only
 * has to turn an aim point into world x/z, draw the preview this returns, and call `commit`.
 */

import { GAME_CONFIG } from '@core/constants'
import {
  cellCentre,
  cellsBetween,
  edgeCentre,
  inBox,
  nearestCorner,
  outlineEdges,
  type Point,
  spanOf,
} from '@systems/build/area'
import { BuildHistory, type HistoryResult } from '@systems/build/BuildHistory'
import {
  type LandOffer,
  landOffer,
  landPrice,
  sideToward,
  stripShape,
  stripsBought,
} from '@systems/build/land'
import type { ResourceType } from '@systems/economy'
import type { Shape } from '@systems/layout/footprint'
import {
  type Cell,
  cellKey,
  type Edge,
  type FenceOptions,
  type PenGrid,
  type PropKind,
  worldToCell,
} from '@systems/park'
import type { BiomeType } from '@systems/terrain'

const { COSTS, REFUND_FRACTION, EDGE_PICK_FRACTION, GROUND_TYPES, MATERIALS, GROUND_MATERIALS } =
  GAME_CONFIG.ECONOMY.BUILD
const CELL = GAME_CONFIG.PARK.CELL_SIZE_M

export type BuildTool =
  | 'fence'
  | 'tallFence'
  | 'gate'
  | 'trough'
  | 'hopper'
  | 'bin'
  | 'collector'
  | 'silo'
  | 'valve'
  | 'farm'
  | 'den'
  | 'land'
  | 'toy'
  | 'shelter'
  | 'plant'
  | 'roof'
  | 'pond'
  | 'ground'
  | 'remove'

export const BUILD_TOOLS: readonly BuildTool[] = [
  'fence',
  'tallFence',
  'gate',
  'trough',
  'hopper',
  'bin',
  'collector',
  'silo',
  'valve',
  'farm',
  'den',
  'land',
  'toy',
  'shelter',
  'plant',
  'roof',
  'pond',
  'ground',
  'remove',
]

export const TOOL_LABELS: Record<BuildTool, string> = {
  fence: 'Fence',
  tallFence: 'Tall fence',
  gate: 'Gate',
  trough: 'Trough',
  hopper: 'Feeder hopper',
  bin: 'Collector bin',
  collector: 'Auto-collector',
  silo: 'Resource silo',
  valve: 'Auto-sell valve',
  farm: 'Food farm',
  den: 'Breeding den',
  land: 'Buy land',
  toy: 'Toy',
  shelter: 'Shelter',
  plant: 'Plant',
  roof: 'Roof',
  pond: 'Pond',
  ground: 'Ground',
  remove: 'Remove',
}

/** A ground type the Ground tool can lay. */
export type GroundType = (typeof GROUND_TYPES)[number]

export const GROUND_LABELS: Record<GroundType, string> = {
  wetland: 'Wetland',
  forest: 'Forest floor',
  rocky: 'Rock',
  crystal_cave: 'Crystal',
  floating_islands: 'Cloud moss',
  meadow: 'Meadow',
}

/** The part of CurrencyManager build mode needs. */
export interface Wallet {
  canAfford(amount: number): boolean
  removeMoney(amount: number, reason?: string): boolean
  addMoney(amount: number, reason?: string): void
}

/** Units of each resource (fibre, down, shards ...) a piece costs or returns. */
export type Materials = Partial<Record<ResourceType, number>>

/** The part of ResourceInventory build mode needs to spend and refund materials. */
export interface MaterialStock {
  get(type: ResourceType): number
  remove(type: ResourceType, amount: number): boolean
  add(type: ResourceType, amount: number): number
}

/** Materials a build tool costs, or nothing for a coin-only piece. */
export function materialsFor(tool: BuildTool): Materials | undefined {
  return (MATERIALS as Partial<Record<BuildTool, Materials>>)[tool]
}

/** Materials one cell of a ground type costs, or nothing when it is coin-only. */
export function groundMaterialsFor(type: string): Materials | undefined {
  return (GROUND_MATERIALS as Partial<Record<string, Materials>>)[type]
}

/** The materials a removal gives back: `REFUND_FRACTION` of each, rounded down. */
export function materialRefund(materials: Materials | undefined): Materials | undefined {
  if (!materials) return undefined
  const back: Materials = {}
  for (const [type, amount] of Object.entries(materials) as Array<[ResourceType, number]>) {
    const units = Math.floor(amount * REFUND_FRACTION)
    if (units > 0) back[type] = units
  }
  return Object.keys(back).length > 0 ? back : undefined
}

/** Plain words for a set of materials: "3 fibre", "2 down and 1 shards". */
export function describeMaterials(materials: Materials): string {
  return (Object.entries(materials) as Array<[ResourceType, number]>)
    .filter(([, amount]) => amount > 0)
    .map(([type, amount]) => `${amount} ${type}`)
    .join(' and ')
}

/**
 * What stands on the ground around the build zone. Build mode asks it before allowing a
 * placement, so pens never grow into a building, the plaza or the railway.
 */
export interface BuildSite {
  /** Why a shape can't be built here (plain words), or null when the ground is free. */
  blockReason(shape: Shape): string | null
}

/** Footprint of a fence on a cell edge: a thin slab along the edge. */
function edgeShape(edge: Edge): Shape {
  const THICKNESS = 0.3
  return edge.axis === 'h'
    ? { type: 'rect', x: (edge.x + 0.5) * CELL, z: edge.z * CELL, w: CELL, d: THICKNESS, rot: 0 }
    : { type: 'rect', x: edge.x * CELL, z: (edge.z + 0.5) * CELL, w: THICKNESS, d: CELL, rot: 0 }
}

/** Footprint of one cell, inset a little so neighbours that merely touch don't count. */
function cellShape(cell: Cell): Shape {
  const INSET = 0.1
  return {
    type: 'rect',
    x: (cell.x + 0.5) * CELL,
    z: (cell.z + 0.5) * CELL,
    w: CELL - INSET,
    d: CELL - INSET,
    rot: 0,
  }
}

export type BuildKind = 'edge' | 'cell'

export interface BuildTarget {
  tool: BuildTool
  kind: BuildKind
  /** Set when `kind` is `edge`. */
  edge?: Edge
  /** The cell aimed at (for an edge, the cell whose side was chosen). */
  cell: Cell
  /** What `commit` would do: build something new, swap an existing piece, or take one away. */
  action: 'place' | 'replace' | 'remove'
  valid: boolean
  /** What the target is, in plain words ("fence", "trough"), for messages. */
  label: string
  /** Why it isn't allowed (or a hint), in plain language. */
  reason?: string
  /** Coins spent (0 for a removal). */
  cost: number
  /** Coins returned (from removing, or from replacing a piece). */
  refund: number
  /** Resources spent as well as coins (only when build mode has a material stock). */
  materials?: Materials
  /** Resources returned by a removal or replacement. */
  materialRefund?: Materials
  /** Set for the land tool: the strip a purchase adds to the build zone. */
  land?: LandOffer
  /** Which layer of the cell a removal takes. */
  layer?: 'prop' | 'roof' | 'water' | 'ground'
}

/**
 * What a drag would do: every piece it would place or take away, the pieces it has to skip, and
 * the total. `valid` is false when nothing can be built or the total can't be paid.
 */
export interface BuildPlan {
  tool: BuildTool
  action: 'place' | 'remove'
  /** Pieces that would be built or removed. */
  targets: BuildTarget[]
  /** Pieces that can't be (outside the zone, taken, blocked): skipped, and shown in red. */
  blocked: BuildTarget[]
  valid: boolean
  /** Why nothing would happen, in plain language. */
  reason?: string
  /** What it is, in plain words: "14 fences", "6 cells of rock". */
  label: string
  /** Width and depth in cells of a fenced rectangle, for the "4 × 3 pen" readout. */
  size: { w: number; d: number } | null
  cost: number
  refund: number
  materials?: Materials
  materialRefund?: Materials
}

export interface BuildResult {
  ok: boolean
  message: string
  target: BuildTarget | null
}

const PROP_TOOLS: Partial<Record<BuildTool, PropKind>> = {
  trough: 'trough',
  hopper: 'hopper',
  bin: 'bin',
  collector: 'collector',
  silo: 'silo',
  valve: 'valve',
  farm: 'farm',
  den: 'den',
  toy: 'toy',
  shelter: 'shelter',
  plant: 'plant',
}

/** Tools a drag lays out: fences as an outline, the rest as a filled rectangle. */
const FENCE_TOOLS: readonly BuildTool[] = ['fence', 'tallFence']
const AREA_TOOLS: readonly BuildTool[] = ['ground', 'pond', 'roof', 'plant']

/** Does dragging with this tool cover more than one piece? (The rest place one at a time.) */
export function isDragTool(tool: BuildTool): boolean {
  return FENCE_TOOLS.includes(tool) || AREA_TOOLS.includes(tool) || tool === 'remove'
}

const refundFor = (cost: number): number => Math.floor(cost * REFUND_FRACTION)

/** The cell edge nearest a point, and how far away it is (in cells). */
export function nearestEdge(x: number, z: number): { edge: Edge; cell: Cell; distance: number } {
  const cell = worldToCell(x, z)
  const u = x / CELL - cell.x // 0..1 across the cell, west to east
  const v = z / CELL - cell.z // 0..1 across the cell, north to south
  const sides: Array<{ edge: Edge; distance: number }> = [
    { edge: { x: cell.x, z: cell.z, axis: 'h' }, distance: v }, // north
    { edge: { x: cell.x, z: cell.z + 1, axis: 'h' }, distance: 1 - v }, // south
    { edge: { x: cell.x, z: cell.z, axis: 'v' }, distance: u }, // west
    { edge: { x: cell.x + 1, z: cell.z, axis: 'v' }, distance: 1 - u }, // east
  ]
  sides.sort((a, b) => a.distance - b.distance)
  return { edge: sides[0].edge, cell, distance: sides[0].distance }
}

function fenceOptionsFor(tool: BuildTool): FenceOptions {
  if (tool === 'gate') return { gate: true, tall: false }
  if (tool === 'tallFence') return { tall: true }
  return {}
}

/** The tool whose cost applies to a fence that is already built. */
function toolForFence(fence: { gate: boolean; tall: boolean }): 'gate' | 'tallFence' | 'fence' {
  if (fence.gate) return 'gate'
  return fence.tall ? 'tallFence' : 'fence'
}

export class BuildController {
  private readonly grid: PenGrid
  private readonly wallet: Wallet
  private readonly site: BuildSite | null
  private readonly stock: MaterialStock | null
  private tool: BuildTool = 'fence'
  private groundType: GroundType = GROUND_TYPES[0]
  /** Why a tool can't be placed yet (the park tier hasn't opened it), or null. */
  private lock: ((tool: BuildTool) => string | null) | null = null
  /** Undo and redo for this visit to build mode. */
  private readonly history: BuildHistory

  /**
   * Without a `stock`, every piece costs coins only (used by tests and tools that don't model
   * resources). With one, pieces listed in `MATERIALS` also spend resources from it.
   */
  constructor(
    grid: PenGrid,
    wallet: Wallet,
    site: BuildSite | null = null,
    stock: MaterialStock | null = null
  ) {
    this.grid = grid
    this.wallet = wallet
    this.site = site
    this.stock = stock
    this.history = new BuildHistory(grid, wallet, stock)
  }

  public getTool(): BuildTool {
    return this.tool
  }

  /**
   * Gate tools behind the park tier. The callback says why a tool can't be placed yet, or
   * returns null. Only placing is gated: pieces already built keep working and can be removed.
   */
  public setLock(lock: ((tool: BuildTool) => string | null) | null): void {
    this.lock = lock
  }

  /** Why a tool can't be placed yet, or null when it is open (always null without a lock). */
  public toolLock(tool: BuildTool): string | null {
    return this.lock?.(tool) ?? null
  }

  public setTool(tool: BuildTool): void {
    if (BUILD_TOOLS.includes(tool)) this.tool = tool
  }

  /** The ground type the Ground tool lays. */
  public getGroundType(): GroundType {
    return this.groundType
  }

  public setGroundType(type: GroundType): void {
    if ((GROUND_TYPES as readonly string[]).includes(type)) this.groundType = type
  }

  /** Step the Ground tool on to the next ground type (wrapping round), and return it. */
  public cycleGroundType(): GroundType {
    const i = GROUND_TYPES.indexOf(this.groundType)
    this.groundType = GROUND_TYPES[(i + 1) % GROUND_TYPES.length]
    return this.groundType
  }

  /**
   * Coins a tool's next piece costs, for the build bar: land gets dearer with every strip
   * bought, so its price comes from the zone as it stands. Null for the remove tool.
   */
  public toolCost(tool: BuildTool): number | null {
    if (tool === 'remove') return null
    if (tool === 'land') return landPrice(stripsBought(this.grid.getBounds()))
    return COSTS[tool as keyof typeof COSTS]
  }

  /**
   * Materials a tool's next piece costs, for the build bar and the market's warning: the
   * Ground tool's depend on the ground type in hand. Undefined for coin-only tools, and when
   * build mode has no material stock (then nothing costs materials).
   */
  public toolMaterials(
    tool: BuildTool,
    ground: GroundType = this.groundType
  ): Materials | undefined {
    if (tool === 'remove' || tool === 'land') return undefined
    const materials = tool === 'ground' ? groundMaterialsFor(ground) : materialsFor(tool)
    return this.priced(materials)
  }

  /** Describe what the current tool would do at a world position. Changes nothing. */
  public preview(x: number, z: number): BuildTarget | null {
    const target = this.evaluate(x, z)
    return target?.valid ? this.withAffordability(target) : target
  }

  /** What the current tool would do at a world position, before asking whether it can be paid. */
  private evaluate(x: number, z: number): BuildTarget | null {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null
    if (this.tool === 'remove') return this.previewRemove(x, z)
    if (this.tool === 'land') return this.previewLand(x, z)

    if (this.tool === 'fence' || this.tool === 'tallFence' || this.tool === 'gate') {
      return this.previewFence(x, z)
    }
    if (this.tool === 'roof') return this.previewRoof(x, z)
    if (this.tool === 'pond') return this.previewPond(x, z)
    if (this.tool === 'ground') return this.previewGround(x, z)
    return this.previewProp(x, z)
  }

  /** Build or remove at a world position, charging or refunding coins. */
  public commit(x: number, z: number): BuildResult {
    const target = this.preview(x, z)
    if (!target) return { ok: false, message: 'Aim at the ground', target: null }
    if (!target.valid) return { ok: false, message: target.reason ?? 'Cannot build here', target }

    const paid = this.pay(target, `Built ${target.label}`)
    if (paid !== null) {
      return { ok: false, message: paid, target: { ...target, valid: false, reason: paid } }
    }
    this.applyAll([target], target.label, target)

    const verb =
      target.action === 'remove' ? 'Removed' : target.tool === 'land' ? 'Bought' : 'Built'
    return { ok: true, message: `${verb} ${target.label}`, target }
  }

  // ---- Previews ---------------------------------------------------------------------------

  private previewFence(x: number, z: number): BuildTarget {
    const { edge, cell } = nearestEdge(x, z)
    return this.previewEdge(edge, cell)
  }

  private previewEdge(edge: Edge, cell: Cell): BuildTarget {
    const options = fenceOptionsFor(this.tool)
    const cost = COSTS[this.tool as 'fence' | 'tallFence' | 'gate']
    const existing = this.grid.getFence(edge)

    const base = {
      tool: this.tool,
      kind: 'edge' as const,
      edge,
      cell,
      cost,
      label: TOOL_LABELS[this.tool].toLowerCase(),
    }
    if (!this.grid.canPlaceFence(edge, options)) {
      return {
        ...base,
        action: 'place',
        valid: false,
        reason: existing ? 'Already built' : 'Outside the build zone',
        refund: 0,
      }
    }
    const blocked = this.site?.blockReason(edgeShape(edge))
    if (blocked) {
      return { ...base, action: 'place', valid: false, reason: blocked, refund: 0 }
    }
    const refund = existing ? refundFor(COSTS[toolForFence(existing)]) : 0
    return {
      ...base,
      action: existing ? 'replace' : 'place',
      valid: true,
      refund,
    }
  }

  private previewProp(x: number, z: number): BuildTarget | null {
    const cell = worldToCell(x, z)
    const base = {
      tool: this.tool,
      kind: 'cell' as const,
      cell,
      action: 'place' as const,
      cost: COSTS[this.tool as keyof typeof COSTS],
      refund: 0,
      label: TOOL_LABELS[this.tool].toLowerCase(),
      materials: this.priced(materialsFor(this.tool)),
    }
    const locked = this.toolLock(this.tool)
    if (locked) return { ...base, valid: false, reason: locked }
    if (!this.grid.inBounds(cell))
      return { ...base, valid: false, reason: 'Outside the build zone' }
    const blocked = this.site?.blockReason(cellShape(cell))
    if (blocked) return { ...base, valid: false, reason: blocked }
    if (!this.grid.getPenAt(cell)) {
      return { ...base, valid: false, reason: 'Place this inside a closed pen' }
    }
    if (this.grid.getProps(cell).length > 0)
      return { ...base, valid: false, reason: 'Cell is taken' }
    if (this.grid.getWater(cell) !== 'none') {
      return { ...base, valid: false, reason: "Can't build on water" }
    }
    return { ...base, valid: true }
  }

  /** Dig water: open ground becomes a shallow pond, a shallow pond becomes deep water. */
  private previewPond(x: number, z: number): BuildTarget | null {
    const cell = worldToCell(x, z)
    const water = this.grid.getWater(cell)
    const base = {
      tool: this.tool,
      kind: 'cell' as const,
      cell,
      action: 'place' as const,
      cost: COSTS.pond,
      refund: 0,
      label: water === 'none' ? 'pond' : 'deep water',
    }
    if (!this.grid.inBounds(cell))
      return { ...base, valid: false, reason: 'Outside the build zone' }
    const blocked = this.site?.blockReason(cellShape(cell))
    if (blocked) return { ...base, valid: false, reason: blocked }
    if (this.grid.getProps(cell).length > 0) {
      return { ...base, valid: false, reason: 'Cell is taken' }
    }
    if (water === 'deep') return { ...base, valid: false, reason: 'Already deep water' }
    return { ...base, valid: true }
  }

  /** Lay the Ground tool's current ground type on a cell. */
  private previewGround(x: number, z: number): BuildTarget | null {
    const cell = worldToCell(x, z)
    const type = this.groundType
    const label = `${GROUND_LABELS[type].toLowerCase()} ground`
    const base = {
      tool: this.tool,
      kind: 'cell' as const,
      cell,
      action: 'place' as const,
      cost: COSTS.ground,
      refund: 0,
      label,
    }
    if (!this.grid.inBounds(cell))
      return { ...base, valid: false, reason: 'Outside the build zone' }
    const blocked = this.site?.blockReason(cellShape(cell))
    if (blocked) return { ...base, valid: false, reason: blocked }
    if (this.grid.getWater(cell) !== 'none') {
      return { ...base, valid: false, reason: 'Fill in the water first' }
    }
    const current = this.grid.getGround(cell)
    if (current === type) {
      return { ...base, valid: false, reason: `Already ${GROUND_LABELS[type].toLowerCase()}` }
    }
    // Laid ground that is replaced returns part of its cost, and going back to the park's own
    // ground is free (it only takes the laid ground up).
    const laid = current !== this.grid.getDefaultGround()
    const toDefault = type === this.grid.getDefaultGround()
    return {
      ...base,
      cost: toDefault ? 0 : COSTS.ground,
      action: laid ? 'replace' : 'place',
      valid: true,
      refund: laid ? refundFor(COSTS.ground) : 0,
      materials: toDefault ? undefined : this.priced(groundMaterialsFor(type)),
      materialRefund: laid ? this.priced(materialRefund(groundMaterialsFor(current))) : undefined,
    }
  }

  private previewRoof(x: number, z: number): BuildTarget | null {
    const cell = worldToCell(x, z)
    const base = {
      tool: this.tool,
      kind: 'cell' as const,
      cell,
      action: 'place' as const,
      cost: COSTS.roof,
      refund: 0,
      label: 'roof',
      materials: this.priced(materialsFor('roof')),
    }
    if (!this.grid.inBounds(cell))
      return { ...base, valid: false, reason: 'Outside the build zone' }
    const blocked = this.site?.blockReason(cellShape(cell))
    if (blocked) return { ...base, valid: false, reason: blocked }
    if (this.grid.hasRoof(cell)) return { ...base, valid: false, reason: 'Already roofed' }
    return { ...base, valid: true }
  }

  private previewRemove(x: number, z: number): BuildTarget | null {
    const { edge, cell, distance } = nearestEdge(x, z)

    // Aiming at an edge that holds a fence removes the fence.
    if (distance <= EDGE_PICK_FRACTION) {
      const fence = this.removeFenceTarget(edge, cell)
      if (fence) return fence
    }
    // Otherwise whatever is on top in the cell: a prop, its roof, water, then laid ground.
    return (
      this.removalsAt(cell)[0] ?? {
        tool: this.tool,
        cell,
        kind: 'cell',
        action: 'remove',
        cost: 0,
        valid: false,
        reason: 'Nothing to remove here',
        refund: 0,
        label: 'nothing',
      }
    )
  }

  private removeFenceTarget(edge: Edge, cell: Cell): BuildTarget | null {
    const fence = this.grid.getFence(edge)
    if (!fence) return null
    const kind = toolForFence(fence)
    return {
      tool: this.tool,
      cell,
      kind: 'edge',
      edge,
      action: 'remove',
      valid: true,
      cost: 0,
      refund: refundFor(COSTS[kind]),
      label: TOOL_LABELS[kind].toLowerCase(),
    }
  }

  /** What could be taken away from a cell, top layer first. */
  private removalsAt(cell: Cell): BuildTarget[] {
    const found: BuildTarget[] = []
    const add = (
      layer: NonNullable<BuildTarget['layer']>,
      label: string,
      coins: number,
      materials?: Materials
    ) =>
      found.push({
        tool: this.tool,
        cell,
        kind: 'cell',
        action: 'remove',
        valid: true,
        cost: 0,
        refund: refundFor(coins),
        materialRefund: this.priced(materialRefund(materials)),
        label,
        layer,
      })

    for (const prop of [...this.grid.getProps(cell)].reverse()) {
      add('prop', TOOL_LABELS[prop].toLowerCase(), COSTS[prop], materialsFor(prop))
    }
    if (this.grid.hasRoof(cell)) add('roof', 'roof', COSTS.roof, materialsFor('roof'))
    // Water goes one level at a time.
    const water = this.grid.getWater(cell)
    if (water !== 'none') add('water', water === 'deep' ? 'deep water' : 'pond', COSTS.pond)
    const ground = this.grid.getGround(cell)
    if (ground !== this.grid.getDefaultGround()) {
      const name = GROUND_LABELS[ground as GroundType]?.toLowerCase() ?? ground
      add('ground', `${name} ground`, COSTS.ground, groundMaterialsFor(ground))
    }
    return found
  }

  private withAffordability(target: BuildTarget): BuildTarget {
    // A replacement's refund comes back at the same time, so only the net amount must be on hand.
    const net = target.cost - target.refund
    if (net > 0 && !this.wallet.canAfford(net)) {
      return { ...target, valid: false, reason: `Need ${net} coins` }
    }
    const short = this.shortOf(target.materials)
    if (short) return { ...target, valid: false, reason: `Needs ${describeMaterials(short)}` }
    return target
  }

  // ---- Materials ---------------------------------------------------------------------------

  /** Materials only count when build mode has a stock to take them from. */
  private priced(materials: Materials | undefined): Materials | undefined {
    return this.stock && materials ? materials : undefined
  }

  /** The materials the player lacks for a piece (the full amount of each), or null. */
  private shortOf(materials: Materials | undefined): Materials | null {
    if (!materials || !this.stock) return null
    const short: Materials = {}
    for (const [type, amount] of Object.entries(materials) as Array<[ResourceType, number]>) {
      if (this.stock.get(type) < amount) short[type] = amount
    }
    return Object.keys(short).length > 0 ? short : null
  }

  /** Take every material, or none of them. */
  private spendMaterials(materials: Materials | undefined): boolean {
    if (!materials || !this.stock) return true
    if (this.shortOf(materials)) return false
    const taken: Materials = {}
    for (const [type, amount] of Object.entries(materials) as Array<[ResourceType, number]>) {
      if (!this.stock.remove(type, amount)) {
        this.giveMaterials(taken)
        return false
      }
      taken[type] = amount
    }
    return true
  }

  private giveMaterials(materials: Materials | undefined): void {
    if (!materials || !this.stock) return
    for (const [type, amount] of Object.entries(materials) as Array<[ResourceType, number]>) {
      this.stock.add(type, amount)
    }
  }

  /** Aim just past an edge of the build zone to buy the strip of land beyond it. */
  private previewLand(x: number, z: number): BuildTarget | null {
    const cell = worldToCell(x, z)
    const bounds = this.grid.getBounds()
    const base = {
      tool: this.tool,
      kind: 'cell' as const,
      cell,
      action: 'place' as const,
      cost: 0,
      refund: 0,
      label: 'land',
    }
    if (this.grid.inBounds(cell)) {
      return { ...base, valid: false, reason: 'Aim just past the edge of the build zone' }
    }
    const side = sideToward(bounds, cell)
    if (!side) return { ...base, valid: false, reason: 'Walk closer to the build zone' }
    const offer = landOffer(bounds, side)
    if (!offer) return { ...base, valid: false, reason: "The park can't grow any further this way" }
    const withOffer = { ...base, cost: offer.cost, land: offer }
    const blocked = this.site?.blockReason(stripShape(offer.strip))
    if (blocked) return { ...withOffer, valid: false, reason: blocked }
    return { ...withOffer, valid: true }
  }

  // ---- Applying ---------------------------------------------------------------------------

  private apply(target: BuildTarget): void {
    const { tool, cell, edge } = target

    if (tool === 'land' && target.land) {
      const { side } = target.land
      this.grid.expandBounds({ [side]: GAME_CONFIG.ECONOMY.BUILD.LAND.STRIP_CELLS })
      return
    }

    if (target.action === 'remove') {
      if (target.kind === 'edge' && edge) {
        this.grid.removeFence(edge)
      } else {
        this.removeLayer(cell, target.layer)
      }
      return
    }

    if (edge && (tool === 'fence' || tool === 'tallFence' || tool === 'gate')) {
      this.grid.addFence(edge, fenceOptionsFor(tool))
    } else if (tool === 'roof') {
      this.grid.setRoof(cell, true)
    } else if (tool === 'pond') {
      this.grid.setWater(cell, this.grid.getWater(cell) === 'none' ? 'shallow' : 'deep')
    } else if (tool === 'ground') {
      this.grid.setGround(cell, this.groundType as BiomeType)
    } else {
      const kind = PROP_TOOLS[tool]
      if (kind) this.grid.addProp(cell, kind)
    }
  }
  private removeLayer(cell: Cell, layer: BuildTarget['layer']): void {
    if (layer === 'prop') {
      const last = this.grid.getProps(cell).at(-1)
      if (last) this.grid.removeProp(cell, last)
    } else if (layer === 'roof') {
      this.grid.setRoof(cell, false)
    } else if (layer === 'water') {
      this.grid.setWater(cell, this.grid.getWater(cell) === 'deep' ? 'shallow' : 'none')
    } else if (layer === 'ground') {
      this.grid.setGround(cell, this.grid.getDefaultGround())
    }
  }

  // ---- Paying -----------------------------------------------------------------------------

  /** Take the price of a piece or a plan and hand back its refund, or say why it can't be paid. */
  private pay(
    price: Pick<BuildTarget, 'cost' | 'refund' | 'materials' | 'materialRefund'>,
    reason: string
  ): string | null {
    // What comes back pays for what goes out, so only the difference has to be on hand.
    const net = price.cost - price.refund
    if (!this.spendMaterials(price.materials)) {
      return `Needs ${describeMaterials(price.materials ?? {})}`
    }
    if (net > 0 && !this.wallet.removeMoney(net, reason)) {
      this.giveMaterials(price.materials)
      return 'Not enough coins'
    }
    if (net < 0) this.wallet.addMoney(-net, 'Build refund')
    this.giveMaterials(price.materialRefund)
    return null
  }

  /** Make the edits as one change to the grid, and remember them for undo (land can't be undone). */
  private applyAll(
    targets: readonly BuildTarget[],
    label: string,
    price: Pick<BuildTarget, 'cost' | 'refund' | 'materials' | 'materialRefund'>
  ): void {
    const edit = () => {
      for (const target of targets) this.apply(target)
    }
    if (targets.some((t) => t.land)) {
      edit()
      return
    }
    const cells = new Map<string, Cell>()
    for (const t of targets) if (t.kind === 'cell') cells.set(cellKey(t.cell), t.cell)
    this.history.record(
      { edges: targets.flatMap((t) => (t.edge ? [t.edge] : [])), cells: [...cells.values()] },
      {
        label,
        coins: price.cost - price.refund,
        spent: price.materials,
        returned: price.materialRefund,
      },
      edit
    )
  }

  // ---- Drags ------------------------------------------------------------------------------

  /**
   * What dragging from one world point to another would do. Fences follow the outline of the
   * rectangle (or a straight line), ground, ponds, roofs and plants fill it, and Remove clears
   * what is inside it. Other tools, and a drag too short to cover anything, act on the last
   * point alone. Changes nothing.
   */
  public previewDrag(from: Point, to: Point): BuildPlan | null {
    if (![from.x, from.z, to.x, to.z].every(Number.isFinite)) return null
    const bounds = this.grid.getBounds()
    if (FENCE_TOOLS.includes(this.tool)) {
      const a = nearestCorner(from, bounds)
      const b = nearestCorner(to, bounds)
      const edges = outlineEdges(a, b)
      if (edges.length === 0) return this.single(to)
      const { w, d } = spanOf(a, b)
      return this.plan(
        edges.flatMap((edge) => {
          // A gate or a tall fence already standing in the line does the job: leave it be.
          const standing = this.grid.getFence(edge)
          if (standing && (this.tool === 'fence' || standing.gate || standing.tall)) return []
          return [this.previewEdge(edge, { x: edge.x, z: edge.z })]
        }),
        w > 0 && d > 0 ? { w, d } : null
      )
    }
    if (AREA_TOOLS.includes(this.tool)) {
      const cells = cellsBetween(from, to, bounds)
      if (cells.length <= 1) return this.single(to)
      return this.plan(this.areaTargets(cells))
    }
    if (this.tool === 'remove') {
      const targets = this.removalsInside(from, to)
      if (targets.length > 0) return this.plan(targets)
    }
    return this.single(to)
  }

  /** Build or clear everything in a plan, as one step that one undo takes back. */
  public commitPlan(plan: BuildPlan): { ok: boolean; message: string } {
    if (!plan.valid) return { ok: false, message: plan.reason ?? 'Cannot build here' }
    const land = plan.targets[0]?.land
    const failed = this.pay(plan, `Built ${plan.label}`)
    if (failed !== null) return { ok: false, message: failed }
    this.applyAll(plan.targets, plan.label, plan)
    const verb = plan.action === 'remove' ? 'Removed' : land ? 'Bought' : 'Built'
    const skipped = plan.blocked.length > 0 ? ` (${plan.blocked.length} didn't fit)` : ''
    return { ok: true, message: `${verb} ${plan.label}${skipped}` }
  }

  public undo(): HistoryResult {
    return this.history.undo()
  }

  public redo(): HistoryResult {
    return this.history.redo()
  }

  public canUndo(): boolean {
    return this.history.canUndo()
  }

  public canRedo(): boolean {
    return this.history.canRedo()
  }

  /** Forget the undo steps (on leaving build mode, or when another park is loaded). */
  public clearHistory(): void {
    this.history.clear()
  }

  /** A plan for the one piece under a point. */
  private single(at: Point): BuildPlan | null {
    const target = this.evaluate(at.x, at.z)
    return target ? this.plan([target]) : null
  }

  private areaTargets(cells: readonly Cell[]): BuildTarget[] {
    let targets = cells.flatMap((cell) => {
      const { x, z } = cellCentre(cell)
      return this.evaluate(x, z) ?? []
    })
    if (this.tool === 'pond') {
      // One drag digs one level: finish the shallow water before making any of it deep.
      const shallow = targets.filter((t) => t.valid && this.grid.getWater(t.cell) === 'none')
      if (shallow.length > 0) targets = shallow
    }
    // Cells that already have what is being laid are done, not in the way.
    return targets.filter((t) => t.valid || !this.alreadyDone(t.cell))
  }

  private alreadyDone(cell: Cell): boolean {
    if (this.tool === 'roof') return this.grid.hasRoof(cell)
    if (this.tool === 'ground') return this.grid.getGround(cell) === this.groundType
    if (this.tool === 'pond') return this.grid.getWater(cell) !== 'none'
    return this.grid.getProps(cell).includes('plant')
  }

  /**
   * What a Remove drag clears: the fences, props and roofs inside the box. Only when there are
   * none does it take up water, and only then laid ground, so clearing a pen's furniture
   * doesn't also strip its floor.
   */
  private removalsInside(from: Point, to: Point): BuildTarget[] {
    const cells = cellsBetween(from, to, this.grid.getBounds()).filter((c) =>
      inBox(cellCentre(c), from, to)
    )
    const layers = cells.flatMap((c) => this.removalsAt(c))
    const fences = this.grid.getFences().flatMap((f) => {
      const edge: Edge = { x: f.x, z: f.z, axis: f.axis }
      if (!inBox(edgeCentre(edge), from, to)) return []
      return this.removeFenceTarget(edge, { x: f.x, z: f.z }) ?? []
    })
    const built = layers.filter((t) => t.layer === 'prop' || t.layer === 'roof')
    if (fences.length + built.length > 0) return [...fences, ...built]
    const water = layers.filter((t) => t.layer === 'water')
    return water.length > 0 ? water : layers
  }

  /** Add up a set of pieces and check the total can be paid. */
  private plan(all: readonly BuildTarget[], size: BuildPlan['size'] = null): BuildPlan {
    const targets = all.filter((t) => t.valid)
    const blocked = all.filter((t) => !t.valid)
    const sum = (key: 'cost' | 'refund') => targets.reduce((n, t) => n + t[key], 0)
    const total = (key: 'materials' | 'materialRefund'): Materials | undefined => {
      const all: Materials = {}
      for (const t of targets) {
        for (const [type, n] of Object.entries(t[key] ?? {}) as Array<[ResourceType, number]>) {
          all[type] = (all[type] ?? 0) + n
        }
      }
      return Object.keys(all).length > 0 ? all : undefined
    }
    const plan: BuildPlan = {
      tool: this.tool,
      action: this.tool === 'remove' ? 'remove' : 'place',
      targets,
      blocked,
      valid: targets.length > 0,
      label: describePieces(targets),
      size,
      cost: sum('cost'),
      refund: sum('refund'),
      materials: total('materials'),
      materialRefund: total('materialRefund'),
    }
    if (targets.length === 0) {
      return { ...plan, reason: blocked[0]?.reason ?? 'Already built' }
    }
    const net = plan.cost - plan.refund
    if (net > 0 && !this.wallet.canAfford(net)) {
      return { ...plan, valid: false, reason: `Need ${net} coins` }
    }
    const short = this.shortOf(plan.materials)
    if (short) return { ...plan, valid: false, reason: `Needs ${describeMaterials(short)}` }
    return plan
  }
}

/** "fence" for one piece, "14 fences" or "9 pieces" for more. */
function describePieces(targets: readonly BuildTarget[]): string {
  const labels = new Set(targets.map((t) => t.label))
  if (targets.length === 1) return targets[0].label
  if (labels.size !== 1) return `${targets.length} pieces`
  const [label] = labels
  if (/ground$/.test(label)) return `${targets.length} cells of ${label.replace(/ ground$/, '')}`
  if (/water$/.test(label)) return `${targets.length} cells of ${label}`
  return `${targets.length} ${label}s`
}
