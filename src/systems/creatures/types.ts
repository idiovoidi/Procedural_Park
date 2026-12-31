import type { InteractionPoint } from '@rendering/scene/environment-interactions'
import type * as THREE from 'three'
import type { BodyPlanId, Genes, Genome, LimbSet, Locomotion, PatternType } from './genome/types'

export type CreatureArchetype = 'terrestrial' | 'aerial' | 'aquatic' | 'ethereal' | 'crystalline'

export type BodyType = 'chubby' | 'sleek' | 'muscular' | 'lanky' | 'compact' | 'bulky'

export type Anatomy = {
  archetype: CreatureArchetype
  bodyPlan: BodyPlanId
  locomotion: Locomotion
  /** Limb groups with their layout; limbCount and limbType summarize them. */
  limbSets: LimbSet[]
  genes: Genes
  /** Seed for the body pattern texture. */
  patternSeed: number
  torsoShape:
    | 'sphere'
    | 'ellipsoid'
    | 'capsule'
    | 'box'
    | 'crystal'
    | 'cloud'
    | 'segmented'
    /** One seamless skin from blended ellipsoids (signed distance field, see sdf.ts). */
    | 'sculpted'
  bodyType: BodyType
  hasHead: boolean
  headSize: number
  eyeCount: number
  eyeSize: number
  limbCount: number
  limbType: 'leg' | 'arm' | 'fin' | 'tendril' | 'crystal_shard'
  wingCount: number
  wingType: 'feather' | 'membrane' | 'energy' | 'crystal'
  tailCount: number
  tailType: 'fur' | 'scale' | 'energy' | 'crystal' | 'feather'
  antennaCount: number
  antennaType: 'simple' | 'feathered' | 'crystal' | 'energy'
  earCount: number
  earType: 'pointed' | 'round' | 'floppy' | 'fin' | 'none'
  hornCount: number
  hornType: 'straight' | 'curved' | 'spiral' | 'antler' | 'none'
  spineCount: number
  spineType: 'back' | 'neck' | 'tail' | 'none'
  furTufts: boolean
  hasScales: boolean
  pattern: PatternType
  patternColor: THREE.Color
  bellyColor: THREE.Color
  baseHue: number
  rarity: number
  size: 'tiny' | 'small' | 'medium' | 'large' | 'huge'
  temperament: 'shy' | 'curious' | 'aggressive' | 'playful' | 'territorial'
}

export type BehaviorState =
  | 'idle'
  | 'curious'
  | 'shy'
  | 'posing'
  | 'feeding'
  | 'territorial'
  | 'herding'
  | 'fleeing'
  | 'playing'
  | 'perching'
  | 'hiding'
  | 'drinking'
  | 'resting'
  | 'wandering'

/**
 * While a creature has one of these, something else moves it (a chase, a fight, a crate) and its
 * own wandering stops.
 */
export type CreatureDrive = {
  state: BehaviorState
  /** Which way it goes (radians, 0 along +z) and how fast, in metres a second. */
  heading: number
  pace: number
  /** Which way it turns to face. */
  face: number
  /** 0 upright, 1 lying low. */
  crouch: number
  /** 0 fresh, 1 worn out: head down, eyes half shut. */
  tired: number
}

export type CreatureInstance = {
  group: THREE.Group
  anchor: THREE.Vector3
  timeOffset: number
  rarity: number
  anatomy: Anatomy
  genome: Genome
  behaviorState: BehaviorState
  behaviorTimer: number
  drive?: CreatureDrive | null
  socialGroup?: CreatureInstance[]
  territoryCenter?: THREE.Vector3
  territoryRadius?: number
  currentInteraction?: InteractionPoint | null
  interactionStartTime?: number | null
  update: (
    dtSeconds: number,
    tSeconds: number,
    camera?: THREE.Camera,
    allCreatures?: CreatureInstance[]
  ) => void
  reactToPhoto: () => void
  getDistanceTo: (other: CreatureInstance) => number
  isInTerritory: (position: THREE.Vector3) => boolean
}
