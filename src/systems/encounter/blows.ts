/** What the blows of a fight out in the wild take, using the arena's own stats and matchups. */

import { ENCOUNTER } from '@core/constants/encounter-config'
import { strikeDamage } from '@systems/arena'
import type { Partner } from './partner'
import type { WildOne } from './wild'

const { FIGHT } = ENCOUNTER

export interface Landed {
  damage: number
  crit: boolean
  /** It was held or out of breath, so it counted for more. */
  open: boolean
}

type Rand = () => number

/** The partner's blow lands on the wild one. Null if it was dodged; damage not yet taken off. */
export function partnerStrikes(partner: Partner, wild: WildOne, rand: Rand): Landed | null {
  const open = wild.isOpen()
  // Nothing dodges from under a net
  const dodge = rand()
  const hit = strikeDamage(partner.stats, wild.stats, {
    dodge: open ? 1 : dodge,
    crit: rand(),
    first: partner.isFirstHit(),
    share: FIGHT.PARTNER_SHARE * partner.stats.hits * (open ? FIGHT.OPEN : 1),
  })
  return hit && { ...hit, open }
}

export function wildStrikes(wild: WildOne, partner: Partner, rand: Rand): Landed | null {
  const hit = strikeDamage(wild.stats, partner.stats, {
    dodge: rand(),
    crit: rand(),
    share: FIGHT.WILD_SHARE * wild.stats.hits,
  })
  return hit && { ...hit, open: false }
}
