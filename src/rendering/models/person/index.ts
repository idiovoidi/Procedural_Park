/**
 * People: one figure with any number of looks, and the movements they share.
 *
 *   const person = buildPerson(rollLook(random, { apron: 0x35573d }))
 *   scene.add(person.mesh)                  // stands on y = 0, facing +z
 *   const pose = new PersonPose(person)
 *   pose.setMove('walk'); pose.update(dt, metresWalked)
 *
 * This is a sizeable piece of code: load it with import(), and import only types from here
 * anywhere that is part of the first download.
 */

export {
  type BeardStyle,
  type HairStyle,
  type HeadwearStyle,
  type PersonLook,
  rollLook,
} from './look'
export { buildPerson, hold, type PersonDetail, type PersonModel } from './model'
export { MOVES, type MoveName, STEP_M } from './moves'
export { PersonPose } from './pose'
export type { BoneName } from './skeleton'
