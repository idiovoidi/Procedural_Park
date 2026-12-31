/**
 * The hands-on side of catching wild creatures: the crate, its flight, the creatures' reactions
 * and the board. CaptureManager loads this with import() once the game is running or on the first
 * use, so nothing else may import a value from here.
 */
export { connect } from './connect'
export { Encounter, type EncounterDeps } from './Encounter'
