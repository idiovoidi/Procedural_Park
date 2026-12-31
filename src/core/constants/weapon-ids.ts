/** The little about weapons that a save needs, and so the only part that loads with the game. */

/** In the order of their slots on the kit bar. */
export const WEAPON_IDS = ['spear', 'bow', 'thumper', 'rifle'] as const
export type WeaponId = (typeof WEAPON_IDS)[number]

/** What everyone starts out with. */
export const FIRST_WEAPON: WeaponId = 'spear'

/** Economy ticks (seconds) until another creature turns up where one died. */
export const GONE_TICKS = 2400
