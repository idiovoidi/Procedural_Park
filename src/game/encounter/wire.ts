import type { CaptureSystem } from '@systems/capture'
import type { CreatureInstance } from '@systems/creatures'
import { WATER_LEVEL } from '@systems/terrain/terrain-height'
import type { Arsenal } from '@systems/weapons/arsenal'
import type { CaptureDependencies } from '../managers/CaptureManager'
import { Encounter } from './Encounter'

/** What the capture manager keeps, and wants to hear of. */
export interface CaptureHooks {
  system: CaptureSystem<CreatureInstance>
  arsenal: Arsenal
  /** A friend's creatures while visiting them. */
  visited: () => CreatureInstance[]
  /** The crate has latched. */
  caught: (creature: CreatureInstance) => void
  /** A weapon hit it, and whether it died of it. */
  hurt: (creature: CreatureInstance, died: boolean) => void
}

/** Connect an encounter to the park. Here, not in CaptureManager, so that it loads late too. */
export function wireEncounter(deps: CaptureDependencies, hooks: CaptureHooks): Encounter {
  const { creatures, heightAt, layout, park, maps, currency, ui, roster } = deps
  const { system, arsenal, hurt } = hooks
  return new Encounter({
    scene: deps.scene,
    camera: deps.camera,
    input: deps.input,
    audio: deps.audio,
    creatures: () => creatures.getCreatures().filter((c) => creatures.isPresent(c)),
    groundAt: heightAt,
    canStand: ({ anatomy }, x, z) => {
      const onFoot = anatomy.locomotion === 'walk' || anatomy.locomotion === 'slither'
      if (onFoot && heightAt(x, z) < WATER_LEVEL + 0.1) return false
      if (!maps.isAtHub()) return true
      if (park.getPenAtWorld(x, z)) return false
      return layout.overlapsFor({ type: 'circle', x, z, r: 0.5 }).every((f) => f.kind === 'track')
    },
    trust: (c) => system.getTrust(c) / system.getRequiredTrust(c),
    loseTrust: (c, amount) => system.loseTrust(c, amount),
    coins: () => currency.getBalance(),
    pay: (coins, why) => currency.removeMoney(Math.min(coins, currency.getBalance()), why),
    toast: (message) => ui.showToast(message),
    caught: hooks.caught,
    remove: (c) => creatures.removeCreature(c),
    tame: () => [...deps.tame(), ...hooks.visited()],
    arsenal,
    hurt: (c) => hurt(c, false),
    died: (c) => {
      system.release(c)
      arsenal.lose(c.genome.seed, deps.now())
      hurt(c, true)
      ui.showToast('🌸 It is gone. It will be a while before another lives here')
    },
    owned: () => roster.list(),
    away: deps.setAway,
  })
}
