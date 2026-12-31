import { GAME_CONFIG } from '@core/constants'
import { disposeThreeObject, log } from '@core/utils'
import type { AudioManager } from '@systems/audio'
import type { CameraController } from '@systems/camera'
import { CaptureSystem, findPenFor } from '@systems/capture'
import type { CreatureInstance } from '@systems/creatures'
import type { CurrencyManager } from '@systems/currency'
import type { FoodManager } from '@systems/food'
import type { InputManager } from '@systems/input'
import type { WorldLayout } from '@systems/layout'
import type { MapManager } from '@systems/maps'
import { type PenGrid, penLabel } from '@systems/park'
import type { Roster } from '@systems/roster'
import { WATER_LEVEL } from '@systems/terrain/terrain-height'
import { Arsenal } from '@systems/weapons/arsenal'
import type { UIManager } from '@ui/managers'
import * as THREE from 'three'
import type { Encounter } from '../encounter'
import type { CreatureManager } from './CreatureManager'

const { CAPTURE_RANGE_M, CRATE_COST, LURE } = GAME_CONFIG.ECONOMY.CAPTURE

interface Dependencies {
  scene: THREE.Scene
  creatures: CreatureManager
  camera: CameraController
  food: FoodManager
  currency: CurrencyManager
  roster: Roster
  park: PenGrid
  maps: MapManager
  ui: UIManager
  input: InputManager
  audio: AudioManager
  layout: WorldLayout
  heightAt: (x: number, z: number) => number
  /** Creatures that live in a park and are drawn right now: no weapon may hurt them. */
  tame: () => CreatureInstance[]
  /** The economy clock, in ticks. */
  now: () => number
  /** One of the player's creatures has left its pen to come along, or null: it is back. */
  setAway: (creatureId: string | null) => void
}

/** A weapon hit this wild creature, and whether it died of it. Its death is told once. */
type HurtListener = (creature: CreatureInstance, died: boolean) => void

/**
 * CaptureManager
 * Connects capture rules to the world: feeding builds trust, bait pulls creatures in, and a
 * crate takes a trusting creature out of the park and into the roster (and a pen, if one
 * has room). One that doesn't trust the player yet can have a crate thrown at it instead, which
 * is the Encounter's job (loaded on first use). The rules live in CaptureSystem; this class does
 * the moving and removing.
 */
export class CaptureManager {
  private readonly deps: Dependencies
  private readonly system: CaptureSystem<CreatureInstance>
  private marker: THREE.Mesh | null = null
  /** Genome seeds of wild creatures that have been crated, so they never respawn. */
  private captured = new Set<number>()
  private readonly arsenal = new Arsenal()
  private onHurt: HurtListener | null = null
  private encounter: Encounter | null = null
  private loading: Promise<Encounter | null> | null = null

  /** A friend's creatures while visiting them: as safe as the player's own. */
  public getVisitedInstances: () => CreatureInstance[] = () => []

  constructor(deps: Dependencies) {
    this.deps = deps
    this.system = new CaptureSystem<CreatureInstance>((c) => ({
      x: c.group.position.x,
      z: c.group.position.z,
    }))
  }

  public getSystem(): CaptureSystem<CreatureInstance> {
    return this.system
  }

  public getCapturedSeeds(): number[] {
    return [...this.captured]
  }

  /** Replace the crated list (from a save) and take those creatures out of the wild. */
  public restoreCaptured(seeds: Iterable<number>): void {
    this.captured = new Set(seeds)
    this.applyCaptured()
  }

  /** The player's weapons, and the wild creatures that died. */
  public getArsenal(): Arsenal {
    return this.arsenal
  }

  /** Hear of every wild creature a weapon hits: for a world that looks after its own herds. */
  public setOnHurt(listener: HurtListener | null): void {
    this.onHurt = listener
  }

  /** Remove any wild creature that has been crated or has died (call after a respawn). */
  public applyCaptured(): void {
    const { creatures } = this.deps
    for (const creature of [...creatures.getCreatures()]) {
      const { seed } = creature.genome
      if (this.captured.has(seed) || this.arsenal.isGone(seed, this.deps.now()))
        creatures.removeCreature(creature)
    }
  }

  /** A wild creature was just fed: tell the player how its trust is coming along. */
  public onFed(creature: CreatureInstance, foodId: string): void {
    const r = this.system.feed(creature, foodId)
    const { ui } = this.deps
    if (r.ready) {
      ui.showToast('🤝 It trusts you now! Press Y to crate it')
    } else {
      ui.showToast(`🤝 Trust ${Math.round(r.trust)}/${r.required}`)
    }
  }

  /** Drop the selected food as bait a few metres ahead. */
  public placeLure(): void {
    const { food, camera, ui, scene } = this.deps
    // Bait takes both hands: first the kit goes away
    if (this.encounter?.isOut()) {
      this.encounter.putAway()
      return
    }
    const selected = food.getSelectedFood()
    if (!selected || selected.quantity <= 0) {
      ui.showToast('❌ Select a food (B) to use as bait')
      return
    }

    const pos = camera.camera.position
    const dir = camera.camera.getWorldDirection(new THREE.Vector3())
    const flat = Math.hypot(dir.x, dir.z) || 1
    const x = pos.x + (dir.x / flat) * 4
    const z = pos.z + (dir.z / flat) * 4

    if (!this.system.placeLure(x, z, selected.id)) return
    food.removeFood(selected.id, 1)
    ui.showToast(`🪤 Bait set for ${LURE.DURATION_S}s: wait nearby and watch`)
    ui.updateFoodInventory(food.getInventory())

    this.removeMarker()
    this.marker = new THREE.Mesh(
      new THREE.TorusGeometry(1.1, 0.12, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.8 })
    )
    this.marker.rotation.x = Math.PI / 2
    this.marker.position.set(x, 0.15, z)
    scene.add(this.marker)
  }

  /** Load the crate throwing now, so it is there when first wanted. */
  public preload(): Promise<Encounter | null> {
    this.loading ??= import('../encounter').then(
      (code) => {
        this.encounter = this.createEncounter(code)
        return this.encounter
      },
      (error: unknown) => {
        this.loading = null
        log.error('Crates failed to download', error)
        return null
      }
    )
    return this.loading
  }

  /** The hands-on side of catching, once it has loaded. */
  public getEncounter(): Encounter | null {
    return this.encounter
  }

  /** Away to another map: whatever was going on with a crate is over. */
  public leave(): void {
    this.encounter?.clear()
  }

  /**
   * While the catching kit is out, some keys mean something else: feed sends the player's own
   * creature in, collect takes the next tool. False if the kit isn't out.
   */
  public kitTakes(key: 'feed' | 'collect'): boolean {
    const { encounter } = this
    if (!encounter?.isOut()) return false
    if (key === 'feed') encounter.send()
    else encounter.next()
    return true
  }

  /** The belt's crate slot: take a crate out, or put it away again. */
  public toggleCrate(): void {
    if (this.encounter?.isOut()) this.encounter.putAway()
    else this.tryCapture()
  }

  /**
   * The crate key. A creature that trusts the player and stands close walks into one; otherwise a
   * crate comes to hand, and the next press throws it.
   */
  public tryCapture(): void {
    const { encounter } = this
    if (encounter?.isOut()) {
      encounter.use()
      return
    }
    if (encounter?.isBusy()) return
    const { creatures, camera, currency, ui, maps } = this.deps
    if (!maps.canCrate()) {
      ui.showToast('📦 Your crates are full: head home first (Maps)')
      return
    }
    const pos = camera.camera.position
    const from = { x: pos.x, z: pos.z }

    if (!currency.canAfford(CRATE_COST)) {
      ui.showToast(`❌ A crate costs 🪙 ${CRATE_COST}`)
      return
    }
    const target = this.system.nearest(
      creatures.getCreatures().filter((c) => creatures.isPresent(c)),
      from,
      CAPTURE_RANGE_M
    )
    if (target && this.system.check(target, from).ok) {
      currency.removeMoney(CRATE_COST, 'Transport crate')
      this.bringIn(target)
      creatures.removeCreature(target)
    } else if (camera.getMode() === 'freeroam') {
      if (encounter) encounter.takeOut()
      else void this.preload().then((loaded) => loaded?.takeOut())
    } else ui.showToast('❌ Hop off the train first (C)')
  }

  /** It is in a crate: into the roster it goes, and to a pen that suits it. */
  private bringIn(target: CreatureInstance): void {
    const { roster, park, ui, maps } = this.deps
    const owned = roster.add(target.genome, {
      stats: { trust: Math.round(this.system.getTrust(target)) },
    })
    this.system.release(target)
    this.captured.add(target.genome.seed)

    // Away from home the crate travels with the player and is delivered on return
    if (!maps.isAtHub()) {
      maps.recordCrate()
      ui.showToast(
        `📦 Crated ${owned.name} (${maps.getTripCrates()}/${GAME_CONFIG.MAPS.CRATE_CARRY_CAPACITY}): it settles in when you get home`
      )
      return
    }

    const penId = findPenFor(park, roster, owned.genome)
    if (penId) {
      roster.assignToPen(owned.id, penId)
      ui.showToast(`📦 ${owned.name} is settling into ${penLabel(penId)}`)
    } else {
      ui.showToast(`📦 Crated ${owned.name}. No pen has room yet: build one (J)`)
    }
  }

  private createEncounter(code: typeof import('../encounter')): Encounter {
    const {
      scene,
      camera,
      input,
      audio,
      creatures,
      heightAt,
      layout,
      park,
      maps,
      currency,
      ui,
      roster,
    } = this.deps
    return new code.Encounter({
      scene,
      camera,
      input,
      audio,
      creatures: () => creatures.getCreatures().filter((c) => creatures.isPresent(c)),
      groundAt: heightAt,
      canStand: ({ anatomy }, x, z) => {
        const onFoot = anatomy.locomotion === 'walk' || anatomy.locomotion === 'slither'
        if (onFoot && heightAt(x, z) < WATER_LEVEL + 0.1) return false
        if (!maps.isAtHub()) return true
        if (park.getPenAtWorld(x, z)) return false
        return layout.overlapsFor({ type: 'circle', x, z, r: 0.5 }).every((f) => f.kind === 'track')
      },
      trust: (c) => this.system.getTrust(c) / this.system.getRequiredTrust(c),
      loseTrust: (c, amount) => this.system.loseTrust(c, amount),
      coins: () => currency.getBalance(),
      pay: (coins, why) => currency.removeMoney(Math.min(coins, currency.getBalance()), why),
      toast: (message) => ui.showToast(message),
      caught: (c) => this.bringIn(c),
      remove: (c) => creatures.removeCreature(c),
      tame: () => [...this.deps.tame(), ...this.getVisitedInstances()],
      arsenal: this.arsenal,
      hurt: (c) => this.onHurt?.(c, false),
      died: (c) => {
        this.system.release(c)
        this.arsenal.lose(c.genome.seed, this.deps.now())
        this.onHurt?.(c, true)
        ui.showToast('🕊️ It is gone. It will be a while before another lives here')
      },
      owned: () => roster.list(),
      away: this.deps.setAway,
    })
  }

  /** Per-frame: run the lure and draw creatures toward it. */
  public update(dt: number): void {
    this.encounter?.update(dt)
    // Wild creatures on expeditions are skittish: trust fades unless they are tended
    if (!this.deps.maps.isAtHub()) this.system.decay(dt)
    const lure = this.system.getLure()
    if (!lure) {
      this.removeMarker()
      return
    }
    const { creatures } = this.deps
    const attracted = this.system.update(
      dt,
      creatures.getCreatures().filter((c) => creatures.isPresent(c))
    )

    for (const creature of attracted) {
      const dx = lure.x - creature.anchor.x
      const dz = lure.z - creature.anchor.z
      const dist = Math.hypot(dx, dz)
      if (dist < 1.5) continue // close enough: let it hang around the bait
      const step = Math.min(dist, LURE.PULL_SPEED_M_S * dt)
      creature.anchor.x += (dx / dist) * step
      creature.anchor.z += (dz / dist) * step
    }

    if (!this.system.getLure()) this.removeMarker()
  }

  private removeMarker(): void {
    if (!this.marker) return
    this.deps.scene.remove(this.marker)
    disposeThreeObject(this.marker)
    this.marker = null
  }
}
