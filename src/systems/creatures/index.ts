// Creature System - Modular Architecture
// Body parts are built via @rendering/models/creature modules

// Builder functions - uses modular body parts from @rendering/models/creature
export { creatureModelsReady, spawnCreatureAt, spawnCreatureNearPath } from './builder'
// Behavior functions
export {
  applyBehaviorEffects,
  type BehaviorContext,
  type BehaviorState_Internal,
  getMouthOpenAmount,
  getWingFlapSpeedMultiplier,
  updateBehaviorState,
  updateMovement,
} from './creature-behavior'
// Pooling
export { CreaturePool, PooledCreature } from './creature-pool'
// Genome: seeded, serializable creature definition
export {
  BODY_PLANS,
  type BodyPlanId,
  crossover,
  deriveAnatomy,
  GENOME_VERSION,
  type Genome,
  generateGenome,
  generateSeaGenome,
  generateSpeciesName,
  hashSeed,
  mutate,
  validateGenome,
} from './genome'

// Types
export type {
  Anatomy,
  BehaviorState,
  BodyType,
  CreatureArchetype,
  CreatureInstance,
} from './types'
