import { GAME_CONFIG } from '@core/constants'
import type { CreatureInstance } from '@systems/creatures'
import type { GameSystems } from '../SystemsCoordinator'

/**
 * FoodSystemManager
 * Wires the food inventory, store and currency to the UI, and handles feeding
 */
export class FoodSystemManager {
  private systems: GameSystems
  /** Something was bought in the shop. */
  public onBought: () => void = () => {}

  constructor(systems: GameSystems) {
    this.systems = systems
  }

  /**
   * Initialize food system
   */
  public initialize(): void {
    const { ui, food, currency } = this.systems

    // Update UI with initial inventory
    ui.updateFoodInventory(food.getInventory())

    // Setup food selection callback
    ui.setOnFoodSelect((foodId) => {
      if (foodId) {
        food.selectFood(foodId)
        ui.showToast(`Selected ${food.getSelectedFood()?.name}`)
      } else {
        food.deselectFood()
        ui.showToast('Food deselected')
      }
    })

    // Initialize currency display
    ui.updateCurrency(currency.getBalance())

    // Setup currency balance change callback
    currency.onBalanceChange((balance) => {
      ui.updateCurrency(balance)
      ui.getFoodStore().tell('balance', (shop) => shop.updateBalance(balance))
    })

    // Setup store
    this.initializeStore()
  }

  /**
   * Initialize store system
   */
  private initializeStore(): void {
    const { ui, food, currency } = this.systems

    // Load store items
    import('@systems/food/store-data').then(({ STORE_ITEMS }) => {
      ui.getFoodStore().tell('items', (shop) => {
        shop.loadItems(STORE_ITEMS)
        shop.updateBalance(currency.getBalance())
      })
    })

    // Setup purchase callback
    const buy = (itemId: string, price: number): boolean => {
      const result = currency.purchase(price, itemId)

      if (result.success) {
        food.addFood(itemId, 1)
        ui.showToast(result.message)
        ui.updateFoodInventory(food.getInventory())
        this.onBought()
        return true
      } else {
        ui.showToast(result.message)
        return false
      }
    }
    ui.getFoodStore().tell('purchase', (shop) => shop.setOnPurchase(buy))
  }

  /**
   * Toggle food inventory
   */
  public toggleInventory(): void {
    this.systems.ui.toggleFoodInventory()
    this.systems.ui.updateFoodInventory(this.systems.food.getInventory())
  }

  /**
   * Toggle food store
   */
  public toggleStore(): void {
    this.systems.ui.toggleFoodStore()
  }

  /** Open the store, as walking up to its counter does. */
  public openStore(): void {
    this.systems.ui.openFoodStore()
  }

  /**
   * Feed nearest creature
   */
  public feedNearestCreature(): void {
    const { food, creatures, camera, photo, ui, currency } = this.systems

    const selectedFood = food.getSelectedFood()
    if (!selectedFood) {
      ui.showToast('❌ No food selected! Press B to open food inventory')
      return
    }

    if (selectedFood.quantity === 0) {
      ui.showToast(`❌ Out of ${selectedFood.name}`)
      return
    }

    // Find nearest creature
    const allCreatures = creatures.getAllCreatures().filter((c) => creatures.isPresent(c))
    let nearestCreature = null
    let nearestDistance = Infinity

    for (const creature of allCreatures) {
      const distance = camera.camera.position.distanceTo(creature.group.position)
      if (distance < nearestDistance && distance < GAME_CONFIG.FEED_CREATURE_RANGE_M) {
        nearestDistance = distance
        nearestCreature = creature
      }
    }

    // A pen resident closer than any wild creature is fed by hand instead.
    const resident = this.systems.residents.nearest(
      camera.camera.position,
      GAME_CONFIG.FEED_CREATURE_RANGE_M
    )
    if (resident && resident.distance < nearestDistance) {
      this.feedResident(resident.creatureId, resident.instance)
      return
    }

    if (!nearestCreature) {
      ui.showToast(`❌ No creature nearby (get within ${GAME_CONFIG.FEED_CREATURE_RANGE_M}m)`)
      return
    }

    // Check cooldown
    if (!food.canFeedCreature(nearestCreature)) {
      const cooldown = food.getFeedingCooldown(nearestCreature)
      ui.showToast(`⏳ Wait ${cooldown}s before feeding again`)
      return
    }

    // Feed the creature
    const result = food.feedCreature(nearestCreature, camera.camera, (c) =>
      photo.generateCreatureName(c)
    )

    if (result) {
      // Feeding a wild creature also builds its trust, which is what lets it be crated
      this.systems.capture.onFed(nearestCreature, result.foodUsed.id)

      // Show feedback based on reaction
      const reactionEmojis = {
        loved: '😍',
        liked: '😊',
        neutral: '😐',
        disliked: '😕',
      }

      const emoji = reactionEmojis[result.creatureReaction]
      const message = `${emoji} ${result.creatureName} ${result.creatureReaction} the ${result.foodUsed.name}!`

      if (result.bonusApplied) {
        ui.showToast(`${message} (Posing!)`)
      } else {
        ui.showToast(message)
      }

      // Award currency for feeding
      import('@systems/currency/currency-rewards').then(({ CURRENCY_REWARDS }) => {
        let reward = CURRENCY_REWARDS.FEED_CREATURE
        if (result.creatureReaction === 'loved') {
          reward += CURRENCY_REWARDS.CREATURE_LOVED_FOOD
        }
        currency.addMoney(reward, `Fed ${result.creatureName}`)
        ui.showToast(`+${reward} 🪙`)
      })

      // Update inventory UI
      ui.updateFoodInventory(food.getInventory())
      ui.setSelectedFood(food.getSelectedFood()?.id || null)

      this.playMeal(nearestCreature, result.creatureReaction)
    }
  }

  /**
   * Hand-feed one of the park's own creatures: it fills up and cheers up like a trough meal of
   * that food, scaled by how well the food suits it. No coins, since residents can be fed again
   * and again.
   */
  private feedResident(creatureId: string, instance: CreatureInstance): void {
    const { food, care, roster, ui } = this.systems
    const owned = roster.get(creatureId)
    if (!owned) return
    const name = owned.name
    if (owned.fullness >= 100) {
      ui.showToast(`🙂 ${name} isn't hungry`)
      return
    }
    if (!food.canFeedCreature(instance)) {
      ui.showToast(`⏳ Wait ${food.getFeedingCooldown(instance)}s before feeding again`)
      return
    }
    const fed = food.feedResident(instance, (foodId) => care.feedByHand(creatureId, foodId))
    if (!fed) return

    ui.showToast(
      `${REACTION_EMOJI[fed.result.reaction]} ${name} ${fed.result.reaction} the ${fed.food.name}!`
    )
    ui.updateFoodInventory(food.getInventory())
    ui.setSelectedFood(food.getSelectedFood()?.id || null)
    this.playMeal(instance, fed.result.reaction)
  }

  /** Munching, then the eater's opinion of it. */
  private playMeal(eater: CreatureInstance, reaction: keyof typeof REACTION_EMOJI): void {
    const { audio } = this.systems
    audio.playSoundEffect('eat')
    if (reaction === 'neutral') return
    const meaning = reaction === 'disliked' ? 'startled' : 'happy'
    audio.speak(eater.genome, meaning, eater.group.position)
  }
}

const REACTION_EMOJI = { loved: '😍', liked: '😊', neutral: '😐', disliked: '😕' } as const
