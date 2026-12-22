import type { CreatureInstance } from '@systems/creatures'

/** Who a photo is of, for paying and for the codex. */
export interface PhotoSubject {
  /** The creature's genome seed: what photo pay keys its one-photo-a-day rule on. */
  seed: number
  /** True for one of the player's own pen residents, false for a wild creature. */
  resident: boolean
}

/**
 * The subject of a photo: the creature the shot scored on, marked as a resident when it is one of
 * the player's drawn pen creatures. Null for an empty frame, so it pays nothing.
 */
export function photoSubject(
  creature: CreatureInstance | null,
  residents: readonly CreatureInstance[]
): PhotoSubject | null {
  if (!creature) return null
  const seed = creature.genome.seed
  if (!Number.isFinite(seed)) return null
  return { seed, resident: residents.includes(creature) }
}
