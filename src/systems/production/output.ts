/**
 * Output formula (GDD 7.5)
 *
 *   outputPerCycle = base(archetype) x sizeMult x rarityOutputMult x happinessMult x ageMult
 *                    x temperamentMult (only when the creature's pen is given)
 *
 * Pure and stateless so the production system, the pen/market UI and the balance simulation
 * all agree on what a creature is worth.
 */

import { GAME_CONFIG } from '@core/constants'
import type { Genome } from '@systems/creatures/genome'
import { getRarityTier, getSizeMultiplier } from '@systems/economy'
import { ENRICHMENT_PROPS, type PropKind } from '@systems/park'
import type { OwnedCreature } from '@systems/roster'

const { BASE_OUTPUT_PER_CYCLE, AGE_MULTIPLIER, HAPPINESS_MULTIPLIER, TEMPERAMENT_OUTPUT } =
  GAME_CONFIG.ECONOMY

type Temperament = Genome['temperament']

/** What a creature's temperament cares about in its pen. */
export interface PenContext {
  /** How many of each prop stand in the pen. */
  props: Readonly<Partial<Record<PropKind, number>>>
  /** How many creatures live in the pen, this one included. */
  residents: number
}

const count = (pen: PenContext, kind: PropKind): number => pen.props[kind] ?? 0

/** Output multiplier from how well a pen suits a temperament (1 = no effect). */
export function temperamentMultiplier(temperament: Temperament, pen: PenContext): number {
  const t = TEMPERAMENT_OUTPUT
  switch (temperament) {
    case 'playful':
      return count(pen, 'toy') > 0 ? 1 + t.PLAYFUL_TOY_BONUS : 1
    case 'curious': {
      const kinds = ENRICHMENT_PROPS.filter((k) => count(pen, k) > 0).length
      return kinds >= t.CURIOUS_KINDS ? 1 + t.CURIOUS_VARIETY_BONUS : 1
    }
    case 'shy':
      return count(pen, 'shelter') > 0 ? 1 : 1 - t.SHY_NO_SHELTER_PENALTY
    case 'territorial':
      return pen.residents <= 1 ? 1 + t.TERRITORIAL_ALONE_BONUS : 1
    default:
      return 1
  }
}

/**
 * What the pen is missing for this temperament, in plain words, or null when it already has
 * it (or the temperament doesn't mind). For the pen inspector.
 */
export function temperamentTip(temperament: Temperament, pen: PenContext): string | null {
  if (temperamentMultiplier(temperament, pen) >= temperamentMultiplier(temperament, IDEAL)) {
    return null
  }
  const pct = (v: number) => `${Math.round(v * 100)}%`
  const t = TEMPERAMENT_OUTPUT
  switch (temperament) {
    case 'playful':
      return `playful: a toy adds ${pct(t.PLAYFUL_TOY_BONUS)} output`
    case 'curious':
      return `curious: ${t.CURIOUS_KINDS} kinds of toy, shelter or plant add ${pct(t.CURIOUS_VARIETY_BONUS)} output`
    case 'shy':
      return `shy: no shelter to hide in, ${pct(t.SHY_NO_SHELTER_PENALTY)} less output`
    case 'territorial':
      return `territorial: alone in a pen it makes ${pct(t.TERRITORIAL_ALONE_BONUS)} more`
    default:
      return null
  }
}

/**
 * One short line for the pen inspector on how the pen suits this temperament: the bonus it
 * earns, or what it is missing (`temperamentTip`). Null for temperaments with no preference.
 */
export function temperamentNote(temperament: Temperament, pen: PenContext): string | null {
  const tip = temperamentTip(temperament, pen)
  if (tip) return tip
  const m = temperamentMultiplier(temperament, pen)
  if (m <= 1) return null
  const pct = Math.round((m - 1) * 100)
  switch (temperament) {
    case 'playful':
      return `playful: +${pct}% output from the toy`
    case 'curious':
      return `curious: +${pct}% output from the variety`
    case 'territorial':
      return `territorial: +${pct}% output with the pen to itself`
    default:
      return null
  }
}

/** A pen that suits every temperament, to tell whether a pen falls short. */
const IDEAL: PenContext = { props: { toy: 1, shelter: 1, plant: 1 }, residents: 1 }

/** Happiness 0..100 mapped linearly onto the configured multiplier range. */
export function happinessMultiplier(happiness: number): number {
  const h = Number.isFinite(happiness) ? Math.min(100, Math.max(0, happiness)) : 0
  return (
    HAPPINESS_MULTIPLIER.min + (HAPPINESS_MULTIPLIER.max - HAPPINESS_MULTIPLIER.min) * (h / 100)
  )
}

export interface OutputInputs {
  genome: Genome
  happiness: number
  ageStage: OwnedCreature['ageStage']
  /** The creature's pen. Without it the temperament bonus is left out. */
  pen?: PenContext
}

/** Resource units one creature yields per production cycle. Does not check hunger or pen. */
export function outputPerCycle({ genome, happiness, ageStage, pen }: OutputInputs): number {
  return (
    BASE_OUTPUT_PER_CYCLE[genome.archetype] *
    getSizeMultiplier(genome.size) *
    getRarityTier(genome.rarity).outputMultiplier *
    happinessMultiplier(happiness) *
    AGE_MULTIPLIER[ageStage] *
    (pen ? temperamentMultiplier(genome.temperament, pen) : 1)
  )
}
