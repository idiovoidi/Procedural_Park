import { GAME_CONFIG } from '@core/constants'
import { describe, expect, it } from 'vitest'
import { dayNumber, describeTimeOfDay, formatClock, isNightHour, timeOfDay } from './dayNight'

const DN = GAME_CONFIG.ECONOMY.DAY_NIGHT
const PER_HOUR = DN.DAY_TICKS / 24

describe('day and night', () => {
  it('starts a new park in the morning, in daylight', () => {
    const t = timeOfDay(0)
    expect(t.hour).toBe(DN.START_HOUR)
    expect(t.night).toBe(false)
  })

  it('falls dark at the night hour and lightens at dawn', () => {
    const dusk = (DN.NIGHT_START_HOUR - DN.START_HOUR) * PER_HOUR
    expect(timeOfDay(dusk - 1).night).toBe(false)
    expect(timeOfDay(dusk).night).toBe(true)
    const dawn = dusk + ((DN.NIGHT_END_HOUR - DN.NIGHT_START_HOUR + 24) % 24) * PER_HOUR
    expect(timeOfDay(dawn - 1).night).toBe(true)
    expect(timeOfDay(dawn).night).toBe(false)
  })

  it('repeats every day', () => {
    for (const tick of [0, 100, 777, 1300]) {
      expect(timeOfDay(tick + DN.DAY_TICKS)).toEqual(timeOfDay(tick))
    }
  })

  it('spends about a third of each day in the dark', () => {
    let dark = 0
    for (let tick = 0; tick < DN.DAY_TICKS; tick++) if (timeOfDay(tick).night) dark++
    const nightHours = (DN.NIGHT_END_HOUR - DN.NIGHT_START_HOUR + 24) % 24
    expect(dark).toBe(nightHours * PER_HOUR)
    expect(dark / DN.DAY_TICKS).toBeGreaterThan(0.2)
    expect(dark / DN.DAY_TICKS).toBeLessThan(0.5)
  })

  it('counts down to the next change', () => {
    const t = timeOfDay(0)
    expect(t.ticksToChange).toBe((DN.NIGHT_START_HOUR - DN.START_HOUR) * PER_HOUR)
    expect(timeOfDay(t.ticksToChange).night).toBe(true)
  })

  it('treats bad ticks as the start of the day', () => {
    expect(timeOfDay(Number.NaN)).toEqual(timeOfDay(0))
    expect(timeOfDay(-50)).toEqual(timeOfDay(0))
  })

  it('wraps night across midnight', () => {
    expect(isNightHour(23)).toBe(true)
    expect(isNightHour(0)).toBe(true)
    expect(isNightHour(12)).toBe(false)
  })

  it('tells the player the time and how long until it changes', () => {
    expect(formatClock({ hour: 7, minute: 5 })).toBe('07:05')
    const day = describeTimeOfDay(0)
    expect(day).toContain('08:00')
    expect(day).toContain('Night falls in about 12 min')
    const night = describeTimeOfDay((DN.NIGHT_START_HOUR - DN.START_HOUR) * PER_HOUR)
    expect(night).toContain('20:00')
    expect(night).toContain('Dawn in about 8 min')
  })
})

describe('park days', () => {
  it('counts days from the first, turning over at midnight', () => {
    expect(dayNumber(0)).toBe(0)
    const midnight = (24 - DN.START_HOUR) * PER_HOUR
    expect(dayNumber(midnight - 1)).toBe(0)
    expect(dayNumber(midnight)).toBe(1)
    expect(dayNumber(midnight + DN.DAY_TICKS)).toBe(2)
    expect(dayNumber(Number.NaN)).toBe(0)
  })
})
