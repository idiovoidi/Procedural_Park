import { GAME_CONFIG } from '@core/constants'
import { log } from '@core/utils'
import { whenScenery } from '@rendering/scene/scenery-loader'
import { wantedFoods } from '@systems/care'
import { timeOfDay } from '@systems/economy'
import { FOOD_ITEMS } from '@systems/food/food-data'
import { STORE_ITEMS } from '@systems/food/store-data'
import type { PromptView } from '@ui/components/park-prompt'
import * as THREE from 'three'
import type { GameSystems } from '../SystemsCoordinator'
import type { ShopTalk } from '../shop'

const { NAME, SERVE_RANGE_M, FORGET_RANGE_M } = GAME_CONFIG.SHOPKEEPER

type Shop = typeof import('../shop')

const _aim = new THREE.Vector3()

/**
 * ShopkeeperManager
 * The shopkeeper as someone to walk up to: brings them in once the park stands, works out what they
 * have to say, and opens the food shop. The shop's own key works from anywhere, as before.
 */
export class ShopkeeperManager {
  private readonly systems: GameSystems
  private readonly openShop: () => void
  private readonly ray = new THREE.Ray()
  private keeper: InstanceType<Shop['Shopkeeper']> | null = null
  private lineFor: Shop['shopkeeperLine'] | null = null
  private line = ''
  /** Whether the player is at the counter, so each visit gets one line. */
  private visiting = false
  private visits = 0

  constructor(systems: GameSystems, openShop: () => void) {
    this.systems = systems
    this.openShop = openShop
  }

  public initialize(): void {
    const { input, scene } = this.systems
    whenScenery(() => {
      import('../shop').then(
        ({ Shopkeeper, shopkeeperLine }) => {
          this.lineFor = shopkeeperLine
          this.keeper = new Shopkeeper()
          scene.parkStructures.getStructures().add(this.keeper.group)
          const prepare = () => this.keeper?.prepare()
          if ('requestIdleCallback' in window) window.requestIdleCallback(prepare)
          else setTimeout(prepare, GAME_CONFIG.LATE_LOAD_DELAY_MS)
        },
        (error) => log.error('The shopkeeper failed to download; the shop key still works', error)
      )
    })
    // Clicking on them with the crosshair works as the key does
    scene.getCanvas().addEventListener('mousedown', (e) => {
      if (e.button === 0 && input.isPointerLocked()) this.use()
    })
  }

  /** Every frame. */
  public update(dt: number): void {
    const { keeper } = this
    if (!keeper || !this.systems.maps.isAtHub()) return
    const eye = this.systems.camera.getPlayerPosition()
    keeper.setNight(this.systems.scene.getDayNightMode() === 'night')
    keeper.update(dt, eye)

    const away = keeper.group.position.distanceTo(eye)
    if (!this.visiting && away < SERVE_RANGE_M && this.canServe()) {
      this.visiting = true
      this.line = this.think()
      this.visits++
      keeper.speak(this.line)
      this.systems.audio.playSoundEffect('shop_bell')
      this.systems.audio.playSoundEffect('greet')
    } else if (this.visiting && away > FORGET_RANGE_M / 2) this.visiting = false
  }

  /** What to show above the belt while the player stands at the counter and looks their way. */
  public getPrompt(): PromptView | null {
    if (!this.isFaced()) return null
    return {
      kind: 'use',
      key: this.systems.input.isPadConnected() ? 'B' : 'E',
      text: 'See what’s in the shop',
      who: NAME,
      line: this.line,
    }
  }

  /** Open the shop from its counter, or close it again. Returns whether it did either. */
  public use(): boolean {
    const shop = this.systems.ui.getFoodStore()
    if (shop.isOpen()) {
      shop.close()
      return true
    }
    if (!this.isFaced()) return false
    this.openShop()
    return true
  }

  /** Something was bought, here or with the shop's key: thanks, if the player is there to see it. */
  public thank(): void {
    this.systems.audio.playSoundEffect('buy')
    if (this.visiting) this.keeper?.thank()
  }

  private canServe(): boolean {
    const { camera, build, maps } = this.systems
    return maps.isAtHub() && camera.getMode() !== 'ride' && !build.isActive()
  }

  /** Whether the player is close and looking at the shopkeeper. */
  private isFaced(): boolean {
    const { keeper } = this
    if (!keeper || !this.visiting || !this.canServe()) return false
    const { camera } = this.systems
    const at = camera.getPlayerPosition()
    if (keeper.group.position.distanceTo(at) > SERVE_RANGE_M) return false
    this.ray.set(at, camera.camera.getWorldDirection(_aim))
    return this.ray.intersectsSphere(keeper.getBounds())
  }

  private think(): string {
    const { simClock, roster, care, food, currency, scene } = this.systems
    let hungry: { name: string; food: string } | null = null
    let least = 101
    for (const creature of roster.list()) {
      const { penId, fullness } = creature
      if (!penId || fullness >= least) continue
      if (care.getTroughTotal(penId) + care.getHopperTotal(penId) >= 1) continue
      const best = wantedFoods([creature])[0]
      if (!best || !FOOD_ITEMS[best]) continue
      least = fullness
      hungry = { name: creature.name, food: FOOD_ITEMS[best].name }
    }
    const talk: ShopTalk = {
      hour: timeOfDay(simClock.getTick()).hour,
      night: scene.getDayNightMode() === 'night',
      owned: roster.count(),
      hungry,
      bag: food.getInventory().reduce((n, item) => n + item.quantity, 0),
      coins: currency.getBalance(),
      cheapest: Math.min(...STORE_ITEMS.map((item) => item.price)),
      visits: this.visits,
    }
    return this.lineFor?.(talk) ?? ''
  }
}
