/** The bodies of the underwater world. */

import type { SeaPlanId } from '@systems/creatures/genome/types'
import type { Blueprint } from '../blueprint'
import { growNautilus, growOctopus, growSquid } from './cephalopod'
import { growCrab } from './crab'
import { growAngler, growEel } from './fish'
import { growJelly } from './jelly'
import { growRadiodont } from './radiodont'
import { growRay } from './ray'
import { growSeahorse } from './seahorse'
import { growPlesiosaur, growTurtle } from './turtle'

export const SEA_PLANS: Record<SeaPlanId, (print: Blueprint) => void> = {
  ray: growRay,
  jelly: growJelly,
  octopus: growOctopus,
  squid: growSquid,
  nautilus: growNautilus,
  crab: growCrab,
  turtle: growTurtle,
  plesiosaur: growPlesiosaur,
  seahorse: growSeahorse,
  eel: growEel,
  angler: growAngler,
  radiodont: growRadiodont,
}
