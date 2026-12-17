/**
 * Day and night
 * The time of day, worked out from the sim clock's tick. The rarest founders only come out at
 * night, so night is something to wait for (or plan a trip around), not a switch. Pure: the
 * game asks it each tick and changes the lighting and the wild creatures when it flips.
 */

import { GAME_CONFIG } from '@core/constants'

const DN = GAME_CONFIG.ECONOMY.DAY_NIGHT
const TICKS_PER_HOUR = DN.DAY_TICKS / 24

export interface TimeOfDay {
  /** 0 to 23. */
  hour: number
  /** 0 to 59. */
  minute: number
  night: boolean
  /** Sim ticks until night falls (when it is day) or dawn breaks (when it is night). */
  ticksToChange: number
}

/** Game minutes since midnight at a tick (a new park starts at START_HOUR). */
function minuteOfDay(tick: number): number {
  const t = Number.isFinite(tick) && tick > 0 ? Math.floor(tick) : 0
  const minutesPerTick = (24 * 60) / DN.DAY_TICKS
  return (DN.START_HOUR * 60 + t * minutesPerTick) % (24 * 60)
}

/** Whether a game hour (0 to 23, may be fractional) falls in the night. */
export function isNightHour(hour: number): boolean {
  const start = DN.NIGHT_START_HOUR
  const end = DN.NIGHT_END_HOUR
  return start > end ? hour >= start || hour < end : hour >= start && hour < end
}

export function timeOfDay(tick: number): TimeOfDay {
  const minutes = minuteOfDay(tick)
  const hourFloat = minutes / 60
  const night = isNightHour(hourFloat)
  const target = night ? DN.NIGHT_END_HOUR : DN.NIGHT_START_HOUR
  const hoursLeft = (target - hourFloat + 24) % 24
  return {
    hour: Math.floor(hourFloat),
    minute: Math.floor(minutes % 60),
    night,
    ticksToChange: Math.ceil(hoursLeft * TICKS_PER_HOUR),
  }
}

/** "14:05". */
export function formatClock(t: Pick<TimeOfDay, 'hour' | 'minute'>): string {
  return `${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}`
}

/** One line for the player: the time and how long until night or dawn, in real minutes. */
export function describeTimeOfDay(tick: number, secondsPerTick = 1): string {
  const t = timeOfDay(tick)
  const mins = Math.max(1, Math.round((t.ticksToChange * secondsPerTick) / 60))
  const span = `${mins} min`
  return t.night
    ? `🌙 ${formatClock(t)}, night: elusive founders are out. Dawn in about ${span}.`
    : `☀️ ${formatClock(t)}, day. Night falls in about ${span}, when elusive founders come out.`
}

/** Which park day a tick falls on: 0 for the first, and a new day starts at midnight. */
export function dayNumber(tick: number): number {
  const t = Number.isFinite(tick) && tick > 0 ? Math.floor(tick) : 0
  const minutesPerTick = (24 * 60) / DN.DAY_TICKS
  return Math.floor((DN.START_HOUR * 60 + t * minutesPerTick) / (24 * 60))
}
