/**
 * How much of the skin's light is worked out (graphics quality): 0 plain, 1 soft light, shine and
 * light through thin parts, 2 the small touches too. On its own, like the detail setting, so the
 * settings can change it without loading the creature models.
 */
export type CreatureLight = 0 | 1 | 2

let level: CreatureLight = 2
const listeners = new Set<() => void>()

/** Takes effect on the next frame, for every creature. */
export function setCreatureLight(to: CreatureLight): void {
  if (to === level) return
  level = to
  for (const listener of listeners) listener()
}

export function creatureLight(): CreatureLight {
  return level
}

export function onCreatureLight(listener: () => void): void {
  listeners.add(listener)
}
