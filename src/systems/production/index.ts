/**
 * Production System
 * Barrel export for resource output, collector bins and the resource inventory
 */

export {
  happinessMultiplier,
  type OutputInputs,
  outputPerCycle,
  type PenContext,
  temperamentMultiplier,
  temperamentNote,
  temperamentTip,
} from './output'
export type { ProductionSnapshot, ProductionSummary } from './ProductionSystem'
export { ProductionSystem } from './ProductionSystem'
export type { ResourceAmounts, ResourceInventorySnapshot } from './ResourceInventory'
export { inventoryCapacity, RESOURCE_TYPES, ResourceInventory } from './ResourceInventory'
