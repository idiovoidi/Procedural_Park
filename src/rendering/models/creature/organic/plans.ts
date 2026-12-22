import type { Blueprint } from './blueprint'
import { growCluster, growFloater } from './drifter'
import { growHexapod } from './invertebrate'
import { growBiped, growFlier, growQuadruped } from './vertebrate'
import { growSerpent, growSwimmer } from './water'

/** Design the body for the creature's plan. */
export function growPlan(print: Blueprint): void {
  switch (print.anatomy.bodyPlan) {
    case 'quadruped':
      return growQuadruped(print)
    case 'biped':
      return growBiped(print)
    case 'winged_biped':
      return growFlier(print)
    case 'hexapod':
      return growHexapod(print)
    case 'serpent':
      return growSerpent(print)
    case 'swimmer':
      return growSwimmer(print)
    case 'floater':
      return growFloater(print)
    case 'cluster':
      return growCluster(print)
  }
}
