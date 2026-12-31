/**
 * How near a creature must be to show the detail sculpted into its skin (graphics quality). On its
 * own, like the fur setting, so the settings can change it without loading the creature models.
 */
let range = Number.POSITIVE_INFINITY

/** Metres, for a medium creature seen through an ordinary lens. Takes effect on the next frame. */
export function setCreatureDetailRange(metres: number): void {
  range = metres
}

export function creatureDetailRange(): number {
  return range
}
