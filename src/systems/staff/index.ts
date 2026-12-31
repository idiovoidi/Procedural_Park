/**
 * Staff
 * Barrel export for the park's employees and the breeders' assistant
 */

export { AwayPurse, type AwayReport } from './AwayPurse'
export { type AssistantTargetOption, assistantTargets, targetId } from './assistantTargets'
export {
  type AssistantDen,
  type AssistantDeps,
  type AssistantSnapshot,
  BreedersAssistant,
  type PairScore,
  scorePair,
} from './BreedersAssistant'
export * from './jobs'
export {
  type Employee,
  type HireResult,
  type StaffDeps,
  type StaffHireResult,
  type StaffSnapshot,
  type StaffStatus,
  StaffSystem,
  type StaffWallet,
  visitedTeam,
} from './StaffSystem'
