import type { AudioManager } from '@systems/audio'
import type { CameraController } from '@systems/camera'
import type { CreatureInstance } from '@systems/creatures'
import type { Body, WildOne } from '@systems/encounter'
import type { InputManager } from '@systems/input'
import type { Arsenal } from '@systems/weapons'
import type * as THREE from 'three'
import type { ThrowArc } from '../encounter/arc'
import type { EncounterEffects } from '../encounter/effects'

/** What the weapons need from the encounter that holds them. */
export interface WeaponHost {
  scene: THREE.Scene
  camera: CameraController
  input: InputManager
  audio: AudioManager
  arsenal: Arsenal
  effects: EncounterEffects
  arc: ThrowArc
  groundAt: (x: number, z: number) => number
  coins: () => number
  pay: (coins: number, why: string) => void
  toast: (message: string) => void
  /** Wild creatures within reach of a shot. */
  targets: () => Array<readonly [CreatureInstance, Body]>
  /** Everything a shot must not hurt: whoever lives in a pen, here or at a friend's, and the lab's. */
  tame: () => Array<readonly [CreatureInstance, Body]>
  wild: (creature: CreatureInstance) => WildOne
  canStand: (creature: CreatureInstance, x: number, z: number) => boolean
  /** A weapon took `lost` of its strength: show it, and let it think less of the player. */
  struck: (creature: CreatureInstance, wild: WildOne, lost: number, strong: boolean) => void
}
