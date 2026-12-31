import { GAME_CONFIG } from '@core/constants'
import { describe, expect, it } from 'vitest'
import { awayCoins, awayWords, duration } from './away-words'

const HOUR = 3600
const nothing = { earned: 0, food: 0, wages: 0 }

describe('what a returning player is told', () => {
  it('says how long the park ran, what it earned and what was spent', () => {
    expect(awayWords(3.5 * HOUR, { earned: 7560, food: 6925, wages: 630 })).toBe(
      'The park ran for 3 h 30 min while you were away: it earned 7,560 coins and spent 6,925 on food and 630 on wages.'
    )
  })

  it('leaves out what did not happen', () => {
    expect(awayWords(HOUR, nothing)).toBe('The park ran for 1 h while you were away.')
    expect(awayCoins({ ...nothing, earned: 12 })).toBe('earned 12 coins')
    expect(awayCoins({ ...nothing, wages: 9 })).toBe('spent 9 on wages')
  })

  it('counts no further than the park does, and is silent about seconds', () => {
    const cap = duration(GAME_CONFIG.ECONOMY.OFFLINE_CAP_SECONDS / 60)
    expect(awayWords(100 * HOUR, nothing)).toContain(`ran for ${cap} while`)
    expect(awayWords(20, nothing)).toBe('')
  })

  it('does not tell an old story after a short break', () => {
    expect(awayWords(120, { earned: 5, food: 5, wages: 5 })).toBe(
      'The park ran for 2 min while you were away.'
    )
  })
})
