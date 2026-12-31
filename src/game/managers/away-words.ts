import { GAME_CONFIG } from '@core/constants'
import { awayMinutes } from '@systems/savegame'
import type { AwayReport } from '@systems/staff'

const LEAST_SECONDS = GAME_CONFIG.ECONOMY.AWAY.LEAST_SECONDS

const coins = (n: number) => n.toLocaleString('en-US')

/** "50 min", "3 h 30 min", "8 h" */
export function duration(total: number): string {
  const hours = Math.floor(total / 60)
  const minutes = total % 60
  if (hours === 0) return `${minutes} min`
  return minutes === 0 ? `${hours} h` : `${hours} h ${minutes} min`
}

/** What came in and went out, or nothing if no coins moved. */
export function awayCoins(report: Readonly<AwayReport>): string {
  const { earned, food, wages } = report
  const spent = [food > 0 && `${coins(food)} on food`, wages > 0 && `${coins(wages)} on wages`]
    .filter(Boolean)
    .join(' and ')
  const parts = [earned > 0 && `earned ${coins(earned)} coins`, spent && `spent ${spent}`]
  return parts.filter(Boolean).join(' and ')
}

/** What the park did while the player was away, or nothing if that was less than a minute. */
export function awayWords(seconds: number, report: Readonly<AwayReport>): string {
  const ran = awayMinutes({ awaySeconds: seconds })
  if (ran < 1) return ''
  const story = seconds >= LEAST_SECONDS ? awayCoins(report) : ''
  return `The park ran for ${duration(ran)} while you were away${story && `: it ${story}`}.`
}
