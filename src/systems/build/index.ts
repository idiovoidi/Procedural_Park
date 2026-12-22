/**
 * Build System
 * Barrel export for build-mode rules
 */

export type { Vec3 } from './aim'
export { aimAtGround } from './aim'
export type { Point } from './area'
export { cellCentre, edgeCentre } from './area'
export type {
  BuildKind,
  BuildPlan,
  BuildResult,
  BuildTarget,
  BuildTool,
  GroundType,
  Materials,
  Wallet,
} from './BuildController'
export {
  BUILD_TOOLS,
  BuildController,
  describeMaterials,
  GROUND_LABELS,
  isDragTool,
  nearestEdge,
  TOOL_LABELS,
} from './BuildController'
export type { CatalogItem, CatalogTab } from './catalog'
export { CATALOG, CATALOG_ITEMS, catalogItemFor, tabOf } from './catalog'
export { costLabel, shortAfterSale } from './cost-label'
