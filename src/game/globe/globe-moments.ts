/** The moments at a globe worth hearing: it wakes, a world is chosen, the journey begins. */
export type GlobeMoment = 'globe_open' | 'globe_choose' | 'globe_leave'

let listener: ((moment: GlobeMoment) => void) | null = null

/** Hear them (one listener: the sound). */
export function onGlobe(hear: ((moment: GlobeMoment) => void) | null): void {
  listener = hear
}

export function tellGlobe(moment: GlobeMoment): void {
  listener?.(moment)
}
