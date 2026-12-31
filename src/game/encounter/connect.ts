import type { CaptureSystem } from '@systems/capture'
import type { CreatureInstance } from '@systems/creatures'
import { WATER_LEVEL } from '@systems/terrain/terrain-height'
import type { CaptureDeps } from '../managers/CaptureManager'
import { Encounter } from './Encounter'

/** Tie an Encounter to the game. `bringIn` takes a creature that is in its crate into the ranch. */
export function connect(
  deps: CaptureDeps,
  trust: CaptureSystem<CreatureInstance>,
  bringIn: (creature: CreatureInstance) => void
): Encounter {
  const { creatures, currency, heightAt, kinlands, layout, maps, park, roster, setAway, ui } = deps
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
    trust: (c) => trust.getTrust(c) / trust.getRequiredTrust(c),
    refusal: (c) => kinlands.refusal(c),
    loseTrust: (c, amount) => trust.loseTrust(c, amount),
    coins: () => currency.getBalance(),
    pay: (coins, why) => currency.removeMoney(Math.min(coins, currency.getBalance()), why),
    toast: (message) => ui.showToast(message),
    caught: bringIn,
    remove: (c) => creatures.removeCreature(c),
    owned: () => roster.list(),
    away: setAway,
  })
}
