/**
 * Encounters with wild creatures: throwing a crate, the chance it holds, and how creatures react.
 * The game loads this late (see game/encounter), so import only types from here in code that runs
 * at the start.
 */

export { type Landed, partnerStrikes, wildStrikes } from './blows'
export type { CatchState, CrateRoll } from './chance'
export { catchChance, chanceWord, crateCost, rollCrate } from './chance'
export type { PartnerDoing, PartnerEvent, PartnerSenses } from './partner'
export { fightingWorth, Partner } from './partner'
export type { Body, Flight, Landing, Missile, Path, Point3 } from './throw'
export { flyStep, launch, predict } from './throw'
export type { Foe, Mood, Move, Senses, Spot, WildEvent } from './wild'
export { REACH_M, WildOne } from './wild'
