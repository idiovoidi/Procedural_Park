import { getScenery } from '@rendering/scene/scenery-loader'
import { HUB, type WorldTheme } from './themes'

// Apart from the looks themselves, which the scenery builds on: it must never wait on its own loader

/** The look of a map; places without one of their own share the hub's. */
export function themeFor(mapId: string): WorldTheme {
  // Other worlds' looks come with the scenery, which the first screen doesn't wait for
  return getScenery()?.EXPEDITION_THEMES[mapId] ?? HUB
}
