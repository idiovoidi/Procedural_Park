import { WEAPONS } from '@core/constants/weapon-config'
import type { WildOne } from '@systems/encounter'

const { HIT, bow, thumper } = WEAPONS

const mix = ([from, to]: readonly [number, number], t: number) => from + (to - from) * t

export interface Blow {
  damage: number
  /** It never saw it coming, or could not get out of the way. */
  strong: boolean
}

/** What `base` comes to against this creature as it is now, after its armour. */
export function weigh(base: number, wild: WildOne): Blow {
  const unseen = wild.getMood() === 'calm'
  const open = wild.isOpen()
  const share = (unseen ? HIT.UNSEEN : 1) * (open ? HIT.OPEN : 1)
  return { damage: base * share * wild.stats.damageTaken, strong: unseen || open }
}

/** An arrow, by how far the bow was drawn (0..1). */
export const arrowDamage = (draw: number): number => mix(bow.DAMAGE, draw)
export const arrowSpeed = (draw: number): number => mix(bow.SPEED_M_S, Math.sqrt(draw))

/** One pellet, by how far it flew. */
export function pelletDamage(metres: number): number {
  const [near, far] = thumper.RANGE_M
  if (metres > far) return 0
  const t = Math.max(0, (metres - near) / (far - near))
  return thumper.PELLET * mix([1, thumper.FAR_SHARE], t)
}
