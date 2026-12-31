import type { BodyPlanId } from '@systems/creatures/genome/types'
import type { Blueprint } from './blueprint'
import { growCluster, growFloater } from './drifter'
import { growHexapod } from './insect'
import { SEA_PLANS } from './sea'
import { growBiped, growFlier, growQuadruped } from './vertebrate'
import { growSerpent, growSwimmer } from './water'

const PLANS: Record<BodyPlanId, (print: Blueprint) => void> = {
  quadruped: growQuadruped,
  biped: growBiped,
  winged_biped: growFlier,
  hexapod: growHexapod,
  serpent: growSerpent,
  swimmer: growSwimmer,
  floater: growFloater,
  cluster: growCluster,
  ...SEA_PLANS,
}

/** Design the body for the creature's plan. */
export function growPlan(print: Blueprint): void {
  PLANS[print.anatomy.bodyPlan](print)
}
