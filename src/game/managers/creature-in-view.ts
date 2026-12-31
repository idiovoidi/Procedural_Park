/**
 * Which creature the player means
 * With several about, it is the one nearest the middle of the view, not the one nearest the
 * player's feet. The prompt above the belt and the stats page (X) both go by this, so the page
 * that opens is always the creature that is named on screen.
 */

import { GAME_CONFIG } from '@core/constants'
import type { CreatureInstance } from '@systems/creatures'
import { getSizeMultiplier } from '@systems/economy'
import type { OwnedCreature } from '@systems/roster'
import * as THREE from 'three'
import type { GameSystems } from '../SystemsCoordinator'

const { CREATURE_AIM, CREATURE_INFO_DISTANCE } = GAME_CONFIG

export type CreatureSubject =
  | { kind: 'wild' | 'lab'; instance: CreatureInstance }
  /** One of the player's own, by roster id: it can be shown whether or not it is drawn. */
  | { kind: 'owned'; id: string }
  | { kind: 'friend'; instance: CreatureInstance; creature: Readonly<OwnedCreature> }

export interface Seen {
  position: THREE.Vector3
  radius: number
}

const toCreature = new THREE.Vector3()

/**
 * The one whose outline is nearest the middle of the view, or null if none is close to it. The
 * nearer of two wins unless the far one is plainly aimed at: looking over a small creature at
 * your feet puts something on the horizon in the middle.
 */
export function pickAimed<T extends Seen>(
  seen: Iterable<T>,
  eye: THREE.Vector3,
  forward: THREE.Vector3,
  range: number
): T | null {
  let best: T | null = null
  let bestMiss = Infinity
  for (const s of seen) {
    toCreature.subVectors(s.position, eye)
    const distance = toCreature.length()
    if (distance > range) continue
    const outline = Math.atan2(s.radius, distance)
    const off = Math.max(0, forward.angleTo(toCreature) - outline) * (180 / Math.PI)
    if (off > CREATURE_AIM.SLACK_DEG) continue
    const miss = off + distance * CREATURE_AIM.DEG_PER_M
    if (miss < bestMiss) {
      best = s
      bestMiss = miss
    }
  }
  return best
}

export interface InView {
  subject: CreatureSubject
  instance: CreatureInstance
  distance: number
}

type Candidate = Seen & Omit<InView, 'distance'>

/**
 * The creature being looked at: wild, the lab's, one of the player's own or a friend's. With none
 * in the middle of the view it is the nearest wild one about, as the prompt has always shown.
 */
export function creatureInView(systems: GameSystems, visiting: VisitedCreatures): InView | null {
  const { creatures, residents, camera, maps } = systems
  const all: Candidate[] = []
  const add = (subject: CreatureSubject, instance: CreatureInstance) => {
    if (!instance.group.visible) return
    const radius =
      CREATURE_AIM.RADIUS_M * getSizeMultiplier(instance.genome.size) * instance.group.scale.y
    all.push({ subject, instance, position: instance.group.position, radius })
  }
  for (const instance of creatures.getCreatures()) add({ kind: 'wild', instance }, instance)
  // The lab stands at the hub.
  const lab = maps.isAtHub() ? creatures.getExperimentCreature() : null
  if (lab) add({ kind: 'lab', instance: lab }, lab)
  for (const { creatureId, instance } of residents.getDrawn()) {
    add({ kind: 'owned', id: creatureId }, instance)
  }
  for (const v of visiting()) add({ kind: 'friend', ...v }, v.instance)

  const eye = camera.camera.position
  const forward = camera.camera.getWorldDirection(new THREE.Vector3())
  const aimed = pickAimed(all, eye, forward, CREATURE_INFO_DISTANCE)
  if (aimed) return { ...aimed, distance: eye.distanceTo(aimed.position) }

  let nearest: InView | null = null
  for (const c of all) {
    const distance = eye.distanceTo(c.position)
    if (
      (c.subject.kind !== 'wild' && c.subject.kind !== 'lab') ||
      distance > CREATURE_INFO_DISTANCE
    )
      continue
    if (!nearest || distance < nearest.distance) nearest = { ...c, distance }
  }
  return nearest
}

export type VisitedCreatures = () => ReadonlyArray<{
  creature: Readonly<OwnedCreature>
  instance: CreatureInstance
}>
