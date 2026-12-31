import { ENCOUNTER } from '@core/constants/encounter-config'
import { crateCost, type Flight, type Missile } from '@systems/encounter'
import type { IconName } from '@ui/kit'
import type * as THREE from 'three'
import { buildFoldedCrate } from './crate'
import { buildBlowpipe, buildDart, buildFlyingNet, buildNetInHand } from './tools'

const { KIT, THROW } = ENCOUNTER

export type Tool = Missile

/**
 * One thing in the catching kit. To add another: give it a flight in ENCOUNTER.FLIGHT, an entry in
 * TOOLSET, and say what it does to a creature in Encounter.hits. The bar, its number key, the line
 * while aiming, the hand and the reloading follow from these.
 */
export interface ToolDef {
  label: string
  about: string
  /** An icon of ui/kit, or the inside of a 24 by 24 drawing in the same style. */
  look: { icon: IconName } | { drawing: string }
  /** Coins the player must have, and what the payment is called if it is made on throwing. */
  price: number
  paidAs: string | null
  /** Seconds until it can be used again: after a throw, and at least so long after a miss. */
  again: number
  missed: number
  /** Where it is held, right, up and back of the eye, and how it is turned. */
  held: { at: readonly [number, number, number]; yaw: number; pitch: number; scale?: number }
  /** It stays in view while it reloads. */
  stays: boolean
  inHand: () => THREE.Object3D
  /** What flies, and how it turns as it goes. */
  missile: () => THREE.Object3D
  fly: (missile: THREE.Object3D, flight: Flight) => void
  /** Radius of the ring where it would land. 0 for none. */
  ring: number
  /** Landing beside a creature: how far off it is heard, and how much dust it raises. */
  heard: number
  dust: { radius: number; count: number }
  /** The ring round the crosshair shows the chance of a catch. */
  catches: boolean
}

export const TOOLSET: Record<Tool, ToolDef> = {
  crate: {
    label: 'Crate',
    about: 'Throw a crate',
    look: { icon: 'crate' },
    price: crateCost('holds'),
    paidAs: null,
    again: THROW.COOLDOWN_S,
    missed: THROW.RETURN_S,
    held: { at: [0.62, -0.42, -1.15], yaw: -0.5, pitch: 0.35, scale: 0.62 },
    stays: false,
    inHand: buildFoldedCrate,
    missile: buildFoldedCrate,
    fly: (mesh, { seconds }) => mesh.rotation.set(-seconds * 9, seconds * 2.4, 0),
    ring: 0.45,
    heard: 7,
    dust: { radius: 0.3, count: 10 },
    catches: true,
  },
  net: {
    label: 'Net',
    about: 'Hold it still for a bit',
    look: {
      drawing:
        '<circle cx="14.5" cy="9.5" r="7"/><path d="M9.5 14.5 2.5 21.5"/><path d="M10 4.5v10"/><path d="M14.5 2.5v14"/><path d="M19 4.5v10"/><path d="M8.5 6h12"/><path d="M7.7 11h13.6"/>',
    },
    price: 0,
    paidAs: null,
    again: THROW.COOLDOWN_S,
    missed: KIT.NET_MISSED_S,
    held: { at: [0.56, -0.16, -1], yaw: 0, pitch: 0.12 },
    stays: false,
    inHand: buildNetInHand,
    missile: buildFlyingNet,
    // It opens as it goes, spinning
    fly: (mesh, { seconds }) => {
      mesh.rotation.set(0.25, seconds * 11, 0)
      mesh.scale.setScalar(Math.min(1, 0.25 + seconds * 2.4))
    },
    ring: 1,
    heard: 7,
    dust: { radius: 0.9, count: 10 },
    catches: false,
  },
  dart: {
    label: 'Dart',
    about: 'Make it drowsy',
    look: {
      drawing:
        '<path d="M3 21 13 11"/><path d="m11 9 4 4 6-2-3-1 4-4-3 0 0-3-4 4-1-3z"/><path d="M3 21l1-4"/><path d="M3 21l4-1"/>',
    },
    price: KIT.DART_COST,
    paidAs: 'Sleep dart',
    again: KIT.DART_AGAIN_S,
    missed: 0,
    held: { at: [0.2, -0.17, -0.62], yaw: 0.06, pitch: 0.05 },
    stays: true,
    inHand: buildBlowpipe,
    missile: buildDart,
    fly: (mesh, { at, velocity: v }) => mesh.lookAt(at.x - v.x, at.y - v.y, at.z - v.z),
    ring: 0,
    heard: 3,
    dust: { radius: 0.3, count: 3 },
    catches: false,
  },
}

/** In the order of the bar and the number keys. */
export const TOOLS = Object.keys(TOOLSET) as Tool[]
