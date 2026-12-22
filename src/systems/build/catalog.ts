/**
 * Build catalogue
 * The pieces as the player browses them: grouped into tabs, each with one line on what it does.
 * The Ground tool is listed once per ground type, so every ground can be picked directly.
 */

import { GAME_CONFIG } from '@core/constants'
import {
  type BuildTool,
  GROUND_LABELS,
  type GroundType,
  TOOL_LABELS,
} from '@systems/build/BuildController'

const { ECONOMY } = GAME_CONFIG

export interface CatalogItem {
  /** Unique in the catalogue: the tool, or "ground:forest" for a ground type. */
  id: string
  tool: BuildTool
  ground?: GroundType
  label: string
  /** What it is for, in one plain sentence. */
  about: string
}

export interface CatalogTab {
  id: string
  label: string
  items: CatalogItem[]
}

const piece = (tool: BuildTool, about: string): CatalogItem => ({
  id: tool,
  tool,
  label: TOOL_LABELS[tool],
  about,
})

const ground = (type: GroundType): CatalogItem => ({
  id: `ground:${type}`,
  tool: 'ground',
  ground: type,
  label: GROUND_LABELS[type],
  about:
    type === 'meadow'
      ? "The park's own ground. Lay it to take other ground up again."
      : 'Creatures are happier on ground they like. Drag to cover an area.',
})

export const CATALOG: readonly CatalogTab[] = [
  {
    id: 'fences',
    label: 'Fences',
    items: [
      piece('fence', 'Holds walkers and slitherers. Drag out a box to fence a whole pen at once.'),
      piece('tallFence', 'Holds hoverers and drifters too, once every side of the pen is tall.'),
      piece('gate', 'A way in. Click a fence to swap that panel for a gate.'),
      piece('roof', 'Holds flyers once every cell of the pen is roofed. Drag to cover an area.'),
    ],
  },
  {
    id: 'ground',
    label: 'Ground',
    items: [
      piece('pond', 'Water for swimmers. Drag to dig, and go over it again to make it deep.'),
      ...ECONOMY.BUILD.GROUND_TYPES.map(ground),
    ],
  },
  {
    id: 'food',
    label: 'Food',
    items: [
      piece('trough', 'Feeds everyone in the pen. Holds 20 servings.'),
      piece('hopper', 'Holds 80 servings and keeps the troughs topped up.'),
      piece('farm', 'Grows a little berry or fish for this pen every minute.'),
    ],
  },
  {
    id: 'home',
    label: 'Home',
    items: [
      piece('shelter', 'Somewhere to hide. Shy creatures want one.'),
      piece('toy', 'Something to do. Playful creatures want one.'),
      piece('plant', 'Makes any pen a little more interesting. Drag to plant a row.'),
      piece('den', 'Two adults living in this pen can lay one egg at a time.'),
    ],
  },
  {
    id: 'output',
    label: 'Output',
    items: [
      piece(
        'bin',
        `Stores what the pen makes, up to ${ECONOMY.PRODUCTION.BIN_CAPACITY_UNITS} units. Without one it is wasted.`
      ),
      piece('collector', "Empties this pen's bins into your bag every minute."),
      piece(
        'silo',
        `Lets you carry ${ECONOMY.PRODUCTION.SILO_CAPACITY} more of every resource, park-wide.`
      ),
      piece(
        'valve',
        'Sells your output by itself while the price is good. Set how good in the market.'
      ),
    ],
  },
  {
    id: 'land',
    label: 'Land',
    items: [
      piece(
        'land',
        'Point just past the edge of the zone to add a strip there. The next one costs more.'
      ),
    ],
  },
]

/** Every item in tab order, for stepping through with the wheel or a controller. */
export const CATALOG_ITEMS: readonly CatalogItem[] = CATALOG.flatMap((t) => t.items)

/** The catalogue item for a tool in hand (and the ground type, for the Ground tool). */
export function catalogItemFor(tool: BuildTool, type?: GroundType): CatalogItem | null {
  if (tool === 'ground') return CATALOG_ITEMS.find((i) => i.ground === type) ?? null
  return CATALOG_ITEMS.find((i) => i.tool === tool) ?? null
}

/** The tab an item is on. */
export function tabOf(itemId: string): CatalogTab | null {
  return CATALOG.find((t) => t.items.some((i) => i.id === itemId)) ?? null
}
