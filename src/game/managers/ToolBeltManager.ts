import { GAME_CONFIG } from '@core/constants'
import { stockPen } from '@systems/care'
import { penLabel, type RequirementKey, type RequirementResult, scorePen } from '@systems/park'
import { temperamentNote } from '@systems/production'
import type { PenInspectorFact, PenInspectorView, ToolBeltSlot } from '@ui/components/tool-belt'
import type { GameSystems } from '../SystemsCoordinator'

/** The actions the belt can trigger: the same ones the keyboard bindings reach. */
export interface ToolBeltActions {
  bag: () => void
  feed: () => void
  lure: () => void
  crate: () => void
  collect: () => void
  stock: () => void
  shop: () => void
  photo: () => void
  build: () => void
  breed: () => void
  market: () => void
  book: () => void
  board: () => void
  maps: () => void
  trade: () => void
  arena: () => void
  staff: () => void
}

/** What the player does with their hands: along the bottom of the screen. */
const ACTIONS: ToolBeltSlot[] = [
  { id: 'bag', icon: 'bag', label: 'Food', key: 'B', about: 'Open the food bag' },
  { id: 'feed', icon: 'feed', label: 'Feed', key: 'F', about: 'Feed the nearest creature' },
  { id: 'lure', icon: 'bait', label: 'Bait', key: 'L', about: 'Drop the food in hand as bait' },
  {
    id: 'crate',
    icon: 'crate',
    label: 'Crate',
    key: 'Y',
    about: 'Crate, net and darts to catch with',
  },
  { id: 'photo', icon: 'photo', label: 'Photo', key: 'T', about: 'Take a photo' },
  {
    id: 'stock',
    icon: 'stock',
    label: 'Stock',
    key: '6',
    about: "Fill this pen's troughs from your bag",
    gap: true,
  },
  { id: 'collect', icon: 'collect', label: 'Collect', key: 'Q', about: 'Empty the bins' },
  { id: 'build', icon: 'build', label: 'Build', key: 'J', about: 'Build pens', gap: true },
]

/** The menus that run the park: along the top. */
const MENUS: ToolBeltSlot[] = [
  { id: 'market', icon: 'market', label: 'Market', key: 'U', about: 'Sell output and creatures' },
  { id: 'shop', icon: 'shop', label: 'Food shop', key: 'O', about: 'Buy food' },
  {
    id: 'breed',
    icon: 'breed',
    label: 'Breeding',
    key: 'Z',
    about: 'Pair creatures and hatch eggs',
  },
  { id: 'book', icon: 'book', label: 'Ranch', key: 'K', about: 'Your creatures, species and park' },
  { id: 'board', icon: 'board', label: 'Contracts', key: '1', about: 'What buyers are asking for' },
  {
    id: 'staff',
    icon: 'staff',
    label: 'Employees',
    key: '2',
    about: 'Hire and train people to look after your creatures',
  },
  { id: 'maps', icon: 'maps', label: 'Travel', key: '3', about: 'Travel to wild places' },
  { id: 'trade', icon: 'trade', label: 'Friends', key: '4', about: 'Trade and visit' },
  { id: 'arena', icon: 'arena', label: 'Arena', key: '5', about: 'Friendly fights' },
]

/** Number keys for the slots that have no letter. In build mode the numbers pick pieces. */
const NUMBER_KEYS = new Map(
  [...ACTIONS, ...MENUS].filter((s) => /^\d$/.test(s.key)).map((s) => [s.key, s.id])
)

/** How far ahead of the camera to look for a pen (metres), and how often to refresh (ms). */
const LOOK_AHEAD_M = [2, 5, 8]
const REFRESH_MS = 250

const CELL = GAME_CONFIG.PARK.CELL_SIZE_M

/** Warn once a bin is this full (0..1). */
const BIN_FULL_WARNING = 0.8

/**
 * ToolBeltManager
 * Gives every field action a clickable slot, lights up the mode that is on, and shows the pen
 * the player is looking into (its residents' needs and what the pen is missing).
 */
export class ToolBeltManager {
  private readonly systems: GameSystems
  private readonly actions: ToolBeltActions
  private timer: ReturnType<typeof setInterval> | null = null

  constructor(systems: GameSystems, actions: ToolBeltActions) {
    this.systems = systems
    this.actions = actions
  }

  public initialize(): void {
    const belt = this.systems.ui.getToolBelt()
    belt.setSlots(ACTIONS, MENUS)
    belt.setOnUse((id) => this.use(id))
    window.addEventListener('keydown', this.onKeyDown)
    this.refresh()
    this.timer = setInterval(() => this.refresh(), REFRESH_MS)
  }

  public dispose(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    window.removeEventListener('keydown', this.onKeyDown)
  }

  private use(id: string): void {
    this.actions[id as keyof ToolBeltActions]?.()
    this.refresh()
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || this.systems.build.isActive()) return
    if (e.target instanceof HTMLElement && e.target.matches('input, textarea, select')) return
    if (/^[1-9]$/.test(e.key) && this.systems.capture.getEncounter()?.pressNumber(e.key)) return
    const id = NUMBER_KEYS.get(e.key)
    if (id) this.use(id)
  }

  public refresh(): void {
    const { ui, build } = this.systems
    const belt = ui.getToolBelt()
    const active = new Set<string>()
    if (build.isActive()) active.add('build')
    if (this.systems.capture.getEncounter()?.isOut()) active.add('crate')
    if (ui.getFoodInventory().isOpen()) active.add('bag')
    if (ui.getFoodStore().isOpen()) active.add('shop')
    if (ui.getMarketPanel().isOpen()) active.add('market')
    if (ui.getBreedingPanel().isOpen()) active.add('breed')
    if (ui.getRanchBook().isOpen()) active.add('book')
    if (ui.getContractBoard().isOpen()) active.add('board')
    if (ui.getMapPanel().isOpen()) active.add('maps')
    if (ui.getTradePanel().isOpen()) active.add('trade')
    if (ui.getArenaPanel().isOpen()) active.add('arena')
    if (ui.getStaffPanel().isOpen()) active.add('staff')
    belt.setActive(active)
    // The food in hand is what Feed and Bait will use.
    belt.setPicture('bag', 'bag', this.systems.food.getSelectedFood()?.icon ?? null)
    belt.setPen(this.inspect())
  }

  /**
   * Empty the collector bins of the pen being looked into (every pen if none is) into the
   * inventory, so the output can be sold.
   */
  public collect(): void {
    const { production, park, ui } = this.systems
    const looked = this.lookedAtPen()
    const pens = looked ? [looked] : park.getPens()
    const total: Record<string, number> = {}
    for (const pen of pens) {
      for (const [type, units] of Object.entries(production.collect(pen.id))) {
        total[type] = (total[type] ?? 0) + (units ?? 0)
      }
    }
    const parts = Object.entries(total)
      .filter(([, n]) => n > 0)
      .map(([type, n]) => `${n} ${type}`)
    ui.showToast(
      parts.length > 0
        ? `🧺 Collected ${parts.join(', ')}`
        : looked
          ? '🧺 Nothing to collect here yet'
          : '🧺 Nothing to collect yet'
    )
    this.refresh()
  }

  /**
   * Put food from the player's bag into the pen being looked into: troughs first, then the
   * feeder hoppers. Only foods its residents eat well are used.
   */
  public stock(): void {
    const { ui, food, care, roster } = this.systems
    const pen = this.lookedAtPen()
    if (!pen) {
      ui.showToast('🥣 Look into a pen to stock it')
      return
    }
    const residents = roster.getByPen(pen.id)
    if (residents.length === 0) {
      ui.showToast('🥣 Nobody lives here yet')
      return
    }
    if (care.getTroughCapacity(pen.id) === 0) {
      ui.showToast('🥣 This pen needs a trough first')
      return
    }

    const stocked = stockPen(care, residents, pen.id, food)
    const parts = Object.entries(stocked.fromBag).map(([id, n]) => `${n} ${id}`)
    ui.showToast(
      parts.length > 0
        ? `🥣 Stocked ${penLabel(pen.id)}: ${parts.join(', ')}`
        : '🥣 Nothing to stock: buy food they like in the food shop, or the pen is full'
    )
    this.refresh()
  }

  /** Warnings about the pen's output: no bin to hold it, or a bin about to overflow. */
  private outputProblems(penId: string, residents: number): string[] {
    const { production, park, care } = this.systems
    if (residents === 0) return []
    const keeper = this.systems.staff
    if (keeper.isUnpaid(penId)) return ['Keeper unpaid: not working']
    const farms = park.getPen(penId)?.props.farm ?? 0
    if (farms > 0 && !care.getFarmFood(penId)) {
      return ['Farm idle: nobody here eats berries or fish well']
    }
    const capacity = production.getBinCapacity(penId)
    if (capacity === 0) return ['No bin: what they make is wasted']
    const collector = (park.getPen(penId)?.props.collector ?? 0) > 0
    if (!collector && production.getBinTotal(penId) >= capacity * BIN_FULL_WARNING) {
      return ['Bin nearly full: collect it (Q)']
    }
    return []
  }

  private lookedAtPen() {
    const { camera, park, maps } = this.systems
    // The ranch's pens are only in reach at the hub.
    if (!maps.isAtHub()) return null
    // From above, it is the pen under the pointer.
    if (this.systems.build.isAbove()) {
      const at = this.systems.build.getCursor()
      return at ? (park.getPenAtWorld(at.x, at.z) ?? null) : null
    }
    const cam = camera.camera
    const dir = cam.getWorldDirection(cam.position.clone())
    const points = [
      { x: cam.position.x, z: cam.position.z },
      ...LOOK_AHEAD_M.map((d) => ({
        x: cam.position.x + dir.x * d,
        z: cam.position.z + dir.z * d,
      })),
    ]
    for (const p of points) {
      const pen = park.getPenAtWorld(p.x, p.z)
      if (pen) return pen
    }
    return null
  }

  /** The pen under the camera or just ahead of it, described for the inspector. */
  private inspect(): PenInspectorView | null {
    const { roster } = this.systems
    const pen = this.lookedAtPen()
    if (!pen) return null

    const residents = roster.getByPen(pen.id)
    const report = scorePen(
      pen,
      residents.map((c) => ({ id: c.id, genome: c.genome }))
    )
    const quality = new Map(report.occupants.map((o) => [o.creatureId, o]))

    return {
      title: penLabel(pen.id),
      summary: `${pen.cells.length * CELL * CELL} m², ${ENCLOSURE_WORDS[pen.enclosure]}`,
      facts: this.facts(pen.id, report.freeAreaM2),
      problems: [
        ...penProblems(report.occupants.map((o) => o.requirements)),
        ...this.outputProblems(pen.id, residents.length),
      ],
      rows: residents.map((c) => ({
        name: c.name,
        fullness: c.fullness,
        happiness: c.happiness,
        quality: quality.get(c.id)?.quality ?? 0,
        temperament: temperamentNote(c.genome.temperament, {
          props: pen.props,
          residents: residents.length,
        }),
      })),
    }
  }

  /** The pen's stores and free space, with how full each is. */
  private facts(penId: string, freeM2: number): PenInspectorFact[] {
    const { production, care } = this.systems
    const facts: PenInspectorFact[] = [{ label: 'Free space', value: `${Math.round(freeM2)} m²` }]
    const store = (label: string, have: number, capacity: number, emptyIsBad: boolean) => {
      if (capacity <= 0) return
      const share = (have / capacity) * 100
      facts.push({
        label,
        value: `${Math.floor(have)}/${capacity}`,
        share,
        // A trough running dry and a bin filling up are the two things to act on.
        tone: emptyIsBad
          ? share > 25
            ? 'good'
            : 'bad'
          : share >= BIN_FULL_WARNING * 100
            ? 'bad'
            : 'plain',
      })
    }
    store('Trough', care.getTroughTotal(penId), care.getTroughCapacity(penId), true)
    store('Hopper', care.getHopperTotal(penId), care.getHopperCapacity(penId), true)
    store('Bin', production.getBinTotal(penId), production.getBinCapacity(penId), false)
    const farmFood = care.getFarmFood(penId)
    if (farmFood) {
      facts.push({ label: 'Farm', value: `+${care.getFarmOutput(penId)} ${farmFood}/min` })
    }
    return facts
  }
}

const ENCLOSURE_WORDS = { fenced: 'fenced', tall: 'tall fence', roofed: 'roofed' } as const

/**
 * What the pen is missing for the creatures in it, each said once in the words of the worst-off
 * resident ("Needs a roofed enclosure, pen is tall"), instead of "needs better enclosure".
 */
export function penProblems(
  occupants: ReadonlyArray<Record<RequirementKey, RequirementResult>>
): string[] {
  const worst = new Map<RequirementKey, RequirementResult>()
  for (const requirements of occupants) {
    for (const [key, r] of Object.entries(requirements) as Array<
      [RequirementKey, RequirementResult]
    >) {
      if (r.score >= 0.6) continue
      const known = worst.get(key)
      if (!known || r.score < known.score) worst.set(key, r)
    }
  }
  return [...worst].map(([key, r]) => PROBLEM_WORDS[key](r.detail))
}

const PROBLEM_WORDS: Record<RequirementKey, (detail: string) => string> = {
  space: (d) => `Too small: ${d}`,
  water: (d) => `Not enough water: ${d}`,
  enclosure: (d) => d,
  enrichment: () => 'Wants more toys, shelters or plants',
  biome: (d) =>
    `Wrong ground: ${d.replace(/^0% .*/, 'none of it suits').replace('preferred ground', 'of it suits')}`,
  company: () => "Some of them can't share a pen",
}
