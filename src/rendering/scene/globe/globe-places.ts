import { EXPEDITION_MAPS, HUB_ID } from '@systems/maps'

/** Where a map sits on the globe, and the colour its land glows in. */
export interface GlobeSpot {
  id: string
  name: string
  /** Degrees north. */
  lat: number
  /** Degrees east. */
  lon: number
  color: number
}

const SPOTS: Record<string, Omit<GlobeSpot, 'id' | 'name'>> = {
  [HUB_ID]: { lat: 6, lon: 0, color: 0xf6c945 },
  greenwood: { lat: 26, lon: 52, color: 0x6fce57 },
  saltmarsh: { lat: -16, lon: 98, color: 0x3fc8b4 },
  frostveil: { lat: 38, lon: 152, color: 0xd3ecff },
  'glimmer-caves': { lat: -20, lon: 200, color: 0xa97bff },
  cloudreach: { lat: 24, lon: 250, color: 0xffa9cf },
  coraldeep: { lat: -44, lon: 24, color: 0x2fb4ff },
  cinderlands: { lat: -14, lon: 306, color: 0xff6a2c },
}

/** Every place on the globe, home first, in the order the maps are listed. */
export const GLOBE_SPOTS: readonly GlobeSpot[] = [
  { id: HUB_ID, name: 'Home park' },
  ...EXPEDITION_MAPS.map(({ id, name }) => ({ id, name })),
].map((place, i) => ({
  ...place,
  // A map without a spot of its own yet still gets one, away from the rest
  ...(SPOTS[place.id] ?? { lat: -48, lon: i * 51, color: 0x57e3e8 }),
}))
