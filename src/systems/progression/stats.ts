import type { Codex } from '@systems/codex'
import type { CurrencyManager } from '@systems/currency'
import { creatureValue } from '@systems/market'
import type { PenGrid } from '@systems/park'
import type { Roster } from '@systems/roster'
import type { ParkStats } from './ParkTier'

/** The numbers a park tier is worked out from, read from the live systems. */
export function readParkStats(s: {
  currency: Pick<CurrencyManager, 'getBalance'>
  roster: Pick<Roster, 'list'>
  codex: Pick<Codex, 'list'>
  grid: Pick<PenGrid, 'getPens'>
  /** The park's employees: what they have learnt counts as worth. */
  staff?: { getTeamValue(): number }
}): ParkStats {
  return {
    netWorth:
      s.currency.getBalance() +
      s.roster.list().reduce((sum, c) => sum + creatureValue(c), 0) +
      (s.staff?.getTeamValue() ?? 0),
    species: s.codex.list().filter((e) => e.owned).length,
    pens: s.grid.getPens().length,
  }
}
