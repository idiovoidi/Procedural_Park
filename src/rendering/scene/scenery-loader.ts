import { log } from '@core/utils'

// Plants, buildings and rails are a sizeable piece of code that the first screen doesn't need, so
// it downloads on its own while the game starts. The land, sky and railway line exist straight
// away; what stands on them is put up once it is here.
export type Scenery = typeof import('./scenery')
let scenery: Scenery | null = null
let waiting: Array<(scenery: Scenery) => void> = []

/** Resolves once scenery can be built and everything waiting for it has been. */
export const sceneryReady: Promise<void> = import('./scenery').then(
  (loaded) => {
    scenery = loaded
    const due = waiting
    waiting = []
    for (const use of due) use(loaded)
  },
  (error) => log.error('Scenery failed to download; the park stays bare', error)
)

/** Run `use` now if the scenery is here, or once it is, in the order asked. */
export function whenScenery(use: (scenery: Scenery) => void): void {
  if (scenery) use(scenery)
  else waiting.push(use)
}

/** The scenery, or null while it is still downloading. */
export function getScenery(): Scenery | null {
  return scenery
}
