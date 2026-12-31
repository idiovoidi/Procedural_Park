import { GAME_CONFIG } from '@core/constants'
import type { CreatureInstance } from '@systems/creatures'
import { generateSpeciesName } from '@systems/creatures/genome'
import { formatClock, getRarityTier, timeOfDay } from '@systems/economy'
import type { PromptView } from '@ui/components/park-prompt'
import type { GameSystems } from '../SystemsCoordinator'
import type { GlobeManager } from './GlobeManager'

const REFRESH_MS = 200
const { CREATURE_INFO_DISTANCE, FEED_CREATURE_RANGE_M } = GAME_CONFIG
const { CAPTURE_RANGE_M, CRATE_COST } = GAME_CONFIG.ECONOMY.CAPTURE

/** What the "what next" hint looks at. */
export interface GuideState {
  riding: boolean
  atHub: boolean
  foodPicked: boolean
  pens: number
  owned: number
  /** Troughs across the park. */
  troughs: number
  bins: number
}

/**
 * The next step for a park that is just starting, or null once it has a creature living in a pen
 * with food and a bin. Keys are written [J].
 */
export function nextStep(s: GuideState): string | null {
  if (s.owned > 0 && s.pens > 0 && s.troughs > 0 && s.bins > 0) return null
  if (s.riding) return 'You are on the park train. Press [C] to hop off and start your park.'
  if (!s.atHub) return null
  if (s.pens === 0) return 'Press [J] to build your first pen: drag out a box of fence.'
  if (s.troughs === 0 || s.bins === 0) {
    return `Your pen needs a ${s.troughs === 0 ? 'trough for food' : 'bin for what they make'}. Press [J], then Food or Output.`
  }
  if (!s.foodPicked) return 'Press [B] and pick a food, then go and meet a wild creature.'
  return 'Walk up to a wild creature and press [F] to feed it. Once it trusts you, press [Y].'
}

/**
 * HudManager
 * Keeps the park sign's clock and the prompt above the belt current: the wild creature ahead with
 * what can be done about it, or the next step for a park that is just starting.
 */
export class HudManager {
  private readonly systems: GameSystems
  private readonly globe: GlobeManager
  private timer: ReturnType<typeof setInterval> | null = null

  constructor(systems: GameSystems, globe: GlobeManager) {
    this.systems = systems
    this.globe = globe
  }

  public initialize(): void {
    this.systems.ui.setOnPromptUse(() => this.globe.use())
    this.refresh()
    this.timer = setInterval(() => this.refresh(), REFRESH_MS)
  }

  public dispose(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  private refresh(): void {
    const { ui, simClock, build } = this.systems
    const time = timeOfDay(simClock.getTick())
    // Ten-minute steps: a clock that flickers every second is a distraction.
    ui.setClock(
      formatClock({ hour: time.hour, minute: Math.floor(time.minute / 10) * 10 }),
      time.night
    )
    ui.showPrompt(
      build.isActive()
        ? null
        : (this.atGlobe() ??
            this.atStone() ??
            this.creatureAhead() ??
            this.nearTravellers() ??
            this.hint())
    )
  }

  /** Looking at a globe from close by: how to use it. */
  private atGlobe(): PromptView | null {
    if (!this.globe.getUsable()) return null
    const { input, maps } = this.systems
    return {
      kind: 'use',
      key: input.isPadConnected() ? 'B' : 'E',
      text: maps.isAtHub() ? 'Choose a world to explore' : 'Go home, or on to another world',
    }
  }

  /** Beside a story stone in the Kinlands. */
  private atStone(): PromptView | null {
    const text = this.systems.kinlands.prompt()
    return text ? { kind: 'use', key: this.systems.input.isPadConnected() ? 'B' : 'E', text } : null
  }

  /** A herd going past in the Kinlands. */
  private nearTravellers(): PromptView | null {
    const text = this.systems.kinlands.passing()
    return text ? { kind: 'use', key: this.systems.input.isPadConnected() ? 'B' : 'E', text } : null
  }

  private hint(): PromptView | null {
    const { camera, maps, food, park, roster } = this.systems
    const pens = park.getPens()
    const text = nextStep({
      riding: camera.getMode() === 'ride',
      atHub: maps.isAtHub(),
      foodPicked: Boolean(food.getSelectedFood()),
      pens: pens.length,
      owned: roster.count(),
      troughs: pens.reduce((n, p) => n + p.props.trough, 0),
      bins: pens.reduce((n, p) => n + p.props.bin, 0),
    })
    return text ? { kind: 'hint', text, keys: [] } : null
  }

  private creatureAhead(): PromptView | null {
    const { creatures, camera, capture, food, currency, ui } = this.systems
    if (!ui.isCreatureInfoShown() || camera.getMode() === 'ride') return null
    const from = camera.getPlayerPosition()
    let nearest: CreatureInstance | null = null
    let distance: number = CREATURE_INFO_DISTANCE
    for (const c of creatures.getAllCreatures()) {
      if (!creatures.isPresent(c)) continue
      const d = from.distanceTo(c.group.position)
      if (d < distance) {
        nearest = c
        distance = d
      }
    }
    if (!nearest) return null

    const system = capture.getSystem()
    const trust = Math.min(100, (system.getTrust(nearest) / system.getRequiredTrust(nearest)) * 100)
    const picked = food.getSelectedFood()
    return {
      kind: 'creature',
      name: generateSpeciesName(nearest.genome),
      rarity: getRarityTier(nearest.genome.rarity).name,
      distance: Math.round(distance),
      trust: Math.round(trust),
      actions: [
        picked && picked.quantity > 0
          ? {
              key: 'F',
              label: `Feed ${picked.name.toLowerCase()}`,
              ready: distance < FEED_CREATURE_RANGE_M,
            }
          : { key: 'B', label: 'Pick a food', ready: true },
        {
          key: 'Y',
          label: `Crate (${CRATE_COST} coins)`,
          ready: trust >= 100 && distance <= CAPTURE_RANGE_M && currency.getBalance() >= CRATE_COST,
        },
        { key: 'T', label: 'Photo', ready: true },
      ],
    }
  }
}
