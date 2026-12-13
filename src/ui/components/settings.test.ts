import { GAME_CONFIG } from '@core/constants'
import { describe, expect, it } from 'vitest'
import { nextRideSpeed } from './settings'

describe('nextRideSpeed', () => {
  it('moves one key step at a time', () => {
    expect(nextRideSpeed(0.025, 1)).toBeCloseTo(0.035)
    expect(nextRideSpeed(0.025, -1)).toBeCloseTo(0.015)
  })

  it('stays inside the slider range', () => {
    expect(nextRideSpeed(GAME_CONFIG.RIDE_SPEED_MAX, 1)).toBe(GAME_CONFIG.RIDE_SPEED_MAX)
    expect(nextRideSpeed(GAME_CONFIG.RIDE_SPEED_MIN, -1)).toBe(GAME_CONFIG.RIDE_SPEED_MIN)
  })

  it('falls back to the default speed for a bad slider value', () => {
    expect(nextRideSpeed(Number.NaN, 1)).toBeCloseTo(
      GAME_CONFIG.CAMERA_SPEED_DEFAULT + GAME_CONFIG.RIDE_SPEED_KEY_STEP
    )
  })
})
