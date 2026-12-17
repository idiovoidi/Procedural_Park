import { GAME_CONFIG } from '@core/constants'
import { GROUND_LABELS, shortAfterSale, TOOL_LABELS } from '@systems/build'
import { getRarityTier, RESOURCE_BY_ARCHETYPE } from '@systems/economy'
import { creatureValue } from '@systems/market'
import { RESOURCE_TYPES } from '@systems/production'
import type { MarketView } from '@ui/components/market-panel'
import type { GameSystems } from '../SystemsCoordinator'

const RESOURCE_DISPLAY: Record<string, { label: string; icon: string }> = {
  fibre: { label: 'Fibre', icon: '🌿' },
  down: { label: 'Down', icon: '🪶' },
  brine: { label: 'Brine', icon: '🐚' },
  essence: { label: 'Essence', icon: '✨' },
  shards: { label: 'Shards', icon: '💠' },
}

const { WARN_MS } = GAME_CONFIG.ECONOMY.BUILD.MATERIAL_SALE

/**
 * MarketUIManager
 * Connects the market panel to the market, resources, roster and currency: builds the view
 * the panel shows, redraws it while it is open, and turns button clicks into sales.
 */
export class MarketUIManager {
  private systems: GameSystems
  /** The last stock warning: a second sale of that resource soon after goes ahead. */
  private warned: { type: string; at: number } | null = null

  constructor(systems: GameSystems) {
    this.systems = systems
  }

  public initialize(): void {
    const { ui, market, resources, roster, currency } = this.systems
    const panel = ui.getMarketPanel()

    panel.setCallbacks({
      onSellResource: (type, units) => {
        const resource = type as (typeof RESOURCE_TYPES)[number]
        if (this.warnBeforeSale([resource], (r) => (r === resource ? units : 0))) return
        const quote = market.sellResource(resource, units)
        if (quote) ui.showToast(`🪙 +${quote.coins} for ${quote.units} ${type}`)
      },
      onSellAllResources: () => {
        if (this.warnBeforeSale(RESOURCE_TYPES, (r) => resources.get(r))) return
        const sold = market.sellAllResources()
        const coins = sold.reduce((sum, q) => sum + q.coins, 0)
        if (sold.length > 0) ui.showToast(`🪙 +${coins} from selling everything`)
      },
      onNudgeFloor: (direction) => {
        const { autoSell } = this.systems
        autoSell.setFloor(
          autoSell.getFloor() + direction * GAME_CONFIG.ECONOMY.PRODUCTION.AUTO_SELL.FLOOR_STEP
        )
      },
      onSellCreature: (id) => {
        const sale = market.sellCreature(id)
        if (sale) ui.showToast(`🪙 +${sale.coins}: sold ${sale.name}`)
      },
    })

    // Redraw whenever anything the panel shows changes.
    const refresh = () => this.refresh()
    market.onChange(refresh)
    this.systems.autoSell.onChange(refresh)
    resources.onChange(refresh)
    roster.onChange(refresh)
    currency.onBalanceChange(refresh)
    refresh()
  }

  /**
   * Building materials 2: if a sale would leave too little of a resource for the piece in
   * hand in build mode (a roof needs fibre), the first click only warns, and a second click
   * on a sale of that resource within WARN_MS goes ahead. Returns true when it warned
   * instead of selling.
   */
  private warnBeforeSale(
    types: readonly (typeof RESOURCE_TYPES)[number][],
    unitsOf: (type: (typeof RESOURCE_TYPES)[number]) => number
  ): boolean {
    const controller = this.systems.build.getController()
    const tool = controller.getTool()
    const materials = controller.toolMaterials(tool)
    const short = types.find(
      (t) => shortAfterSale(materials, t, this.systems.resources.get(t), unitsOf(t)) > 0
    )
    if (!short) return false
    const now = Date.now()
    if (this.warned?.type === short && now - this.warned.at < WARN_MS) {
      this.warned = null
      return false
    }
    this.warned = { type: short, at: now }
    const need = materials?.[short] ?? 0
    const piece =
      tool === 'ground'
        ? `${GROUND_LABELS[controller.getGroundType()].toLowerCase()} ground`
        : TOOL_LABELS[tool].toLowerCase()
    this.systems.ui.showToast(`⚠️ Your ${piece} needs ${need} ${short}. Sell again to sell anyway.`)
    return true
  }

  public toggle(): void {
    this.systems.ui.getMarketPanel().toggle()
    this.refresh()
  }

  private refresh(): void {
    // Always render: while closed this only updates the balance for the next time it opens.
    this.systems.ui.getMarketPanel().render(this.buildView())
  }

  private buildView(): MarketView {
    const { market, resources, roster, currency } = this.systems
    return {
      balance: currency.getBalance(),
      resources: RESOURCE_TYPES.map((type) => ({
        type,
        label: RESOURCE_DISPLAY[type].label,
        icon: RESOURCE_DISPLAY[type].icon,
        owned: resources.get(type),
        capacity: Math.round(resources.getCapacity(type)),
        unitPrice: market.getUnitPrice(type),
        demand: market.getDemand(type),
      })),
      creatures: roster.list().map((c) => ({
        id: c.id,
        name: c.name,
        description: `${c.genome.archetype} · ${getRarityTier(c.genome.rarity).name} · ${c.ageStage} · makes ${RESOURCE_BY_ARCHETYPE[c.genome.archetype]}`,
        value: creatureValue(c),
      })),
      autoSell: {
        available: this.systems.autoSell.isAvailable(),
        floor: this.systems.autoSell.getFloor(),
      },
    }
  }
}
