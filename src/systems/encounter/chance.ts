/**
 * Will the crate hold? A chance the player can read and work on: wear the creature down, win some
 * trust, come up unseen, or let it charge past. Rarer and angrier creatures are harder.
 */

import { GAME_CONFIG } from '@core/constants'
import { ENCOUNTER } from '@core/constants/encounter-config'
import type { Genome } from '@systems/creatures/genome'
import { createSeededRandom, hashSeed } from '@systems/creatures/genome'
import { getRarityTier } from '@systems/economy'

const { CATCH, CRATE, COST } = ENCOUNTER

export interface CatchState {
  /** Share of its strength left, 0..1. */
  strength: number
  /** Share of the trust it takes to walk in by itself, 0..1. */
  trust: number
  /** It hasn't noticed the player. */
  unseen: boolean
  winded: boolean
  netted: boolean
  wornOut: boolean
  breakouts: number
  spooked: boolean
}

const share = (n: number): number => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0)

/** 0..1. Exactly 1 for a creature that trusts the player: it walks in, as it always has. */
export function catchChance(genome: Genome, state: CatchState): number {
  if (share(state.trust) >= 1) return 1
  const sum =
    CATCH.BASE +
    CATCH.WORN * (1 - share(state.strength)) +
    CATCH.TRUST * share(state.trust) +
    (state.unseen ? CATCH.UNSEEN : 0) +
    (state.winded ? CATCH.WINDED : 0) +
    (state.netted ? CATCH.NETTED : 0) +
    (state.wornOut ? CATCH.WORN_OUT : 0)
  const chance =
    sum *
    CATCH.RARITY[getRarityTier(genome.rarity).index] *
    CATCH.TEMPERAMENT[genome.temperament] *
    CATCH.PER_BREAKOUT ** Math.max(0, state.breakouts) *
    (state.spooked ? CATCH.SPOOKED : 1)
  return Math.min(CATCH.MAX, Math.max(CATCH.MIN, chance))
}

export function chanceWord(chance: number): string {
  return (CATCH.WORDS.find(([from]) => chance >= from) ?? CATCH.WORDS[CATCH.WORDS.length - 1])[1]
}

export interface CrateRoll {
  holds: boolean
  /** How often the crate rocks before it latches or bursts: more, the closer it was. */
  rocks: number
}

/**
 * What happens to the nth crate thrown at a creature. It comes from the creature's own seed, so two
 * friends who throw the same crate at the same creature see the same thing.
 */
export function rollCrate(seed: number, nth: number, chance: number): CrateRoll {
  const roll = createSeededRandom(hashSeed(seed, nth, 0xc4a7e))()
  if (chance >= 1 || roll < chance) return { holds: true, rocks: chance >= 1 ? 1 : CRATE.ROCKS }
  const near = 1 - (roll - chance) / (1 - chance)
  return { holds: false, rocks: 1 + Math.min(CRATE.ROCKS - 1, Math.floor(near * CRATE.ROCKS)) }
}

/** Coins a throw costs once it is settled. A miss costs nothing: the crate is picked up again. */
export function crateCost(result: 'holds' | 'bursts' | 'misses'): number {
  if (result === 'misses') return 0
  return result === 'holds' ? GAME_CONFIG.ECONOMY.CAPTURE.CRATE_COST : COST.BURST
}
