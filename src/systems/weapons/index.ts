/**
 * The player's weapons: how they handle, where their shots go and what a hit takes. Loads late,
 * with the encounter; code that runs at the start imports only `./arsenal`.
 */

export { Arsenal, type ArsenalSnapshot } from './arsenal'
export { arrowDamage, arrowSpeed, type Blow, pelletDamage, weigh } from './damage'
export { fan, firstHit, flyOn, type Hit, type Missile, meets } from './flight'
export { type Act, type Handlings, newHandlings } from './handling'
