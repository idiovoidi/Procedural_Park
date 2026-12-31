// Creature models: one skinned mesh per creature, grown from its genome.
// How it fits together: docs/design/creatures.md, "How a body is built".
//
// This barrel is loaded with import() once the game is running (see creatures/builder.ts), so
// importing a value from it anywhere else puts all of it into the first download. Import types
// from here, `getSizeMultiplier` from './body-types' and the settings from './fur-setting' and
// './detail-setting'.

export { buildCreatureModel, type CreatureModel, showDetail } from './model'
export { type PoseInput, poseCreature } from './pose'
export { createShellFur, type ShellFur, wantsShellFur } from './shell-fur'
