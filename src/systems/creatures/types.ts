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

/** A creature in the sea, as whatever swims it sees it. */
export interface SwimBody {
  /** Where it is; moved in place. */
  at: THREE.Vector3
  state: BehaviorState
  /** Where its mood wants it to be, if anywhere, and how fast to go there. */
  target?: THREE.Vector3
  targetSpeed: number
  /** How far its body reaches under and over that point, in metres. */
  below: number
  above: number
  yaw: number
  pitch: number
  roll: number
  speed: number
}

/** Swims a creature for one frame (see `SeaLife` in `@systems/sea`). */
export type Swims = (body: SwimBody, dt: number, time: number, camera?: THREE.Camera) => void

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

export type CreatureInstance = {
  group: THREE.Group
  anchor: THREE.Vector3
  timeOffset: number
  rarity: number
  anatomy: Anatomy
  genome: Genome
  behaviorState: BehaviorState
  behaviorTimer: number
  socialGroup?: CreatureInstance[]
  territoryCenter?: THREE.Vector3
  territoryRadius?: number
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
