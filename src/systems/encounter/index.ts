/**
 * Encounters with wild creatures: throwing a crate, the chance it holds, and how creatures react.
 * The game loads this late (see game/encounter), so import only types from here in code that runs
 * at the start.
 */

export type { CatchState, CrateRoll } from './chance'
export { catchChance, chanceWord, crateCost, rollCrate } from './chance'
export type { Body, Flight, Landing, Path, Point3 } from './throw'
export { flyStep, launch, predict } from './throw'
export type { Mood, Move, Senses, Spot, WildEvent } from './wild'
export { WildOne } from './wild'
