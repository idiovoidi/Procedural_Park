import { GLOBE_SPOTS } from '@rendering/scene/globe/globe-places'
import { requiresNight } from '@systems/capture'
import { generateWildPopulation, HUB_ID, type MapDef } from '@systems/maps'
import type { WorldCardView } from '@ui/components/world-picker'
import type { GameSystems } from '../SystemsCoordinator'

interface Census {
  founders: WorldCardView['founders']
  facts: string[]
}

/** Why each world is worth the trip, beyond who lives there. */
const DRAWS: Record<string, string> = {
  greenwood: 'Easy going, and free to visit',
  saltmarsh: 'The best place for aquatic creatures',
  frostveil: 'Pale winter coats that breeding passes on',
  'glimmer-caves': 'Always dark, lit by crystals',
  cloudreach: 'The only world where fliers lead, in blossom colours',
  cinderlands: 'Ember coats, and more legendary founders than anywhere',
  kinlands: 'Its creatures have changed each time you come back',
}

const counted = new Map<string, Census>()

/** Who lives on a map. Founders come from the map's seed, so one count holds for good. */
function census(def: MapDef): Census {
  let found = counted.get(def.id)
  if (found) return found
  if (def.evolving) {
    return { founders: [], facts: [DRAWS[def.id], 'Camps to visit, and founders to crate'] }
  }
  const wild = generateWildPopulation(def)
  const kinds = new Map<string, number>()
  for (const g of wild) kinds.set(g.archetype, (kinds.get(g.archetype) ?? 0) + 1)
  const elusive = wild.filter(requiresNight).length
  found = {
    founders: [...kinds]
      .sort((a, b) => b[1] - a[1])
      .map(([name, n]) => ({ name, share: n / wild.length })),
    facts: [
      ...(DRAWS[def.id] ? [DRAWS[def.id]] : []),
      `${wild.length} wild founders${elusive > 0 ? `, ${elusive} only out at night` : ''}`,
    ],
  }
  counted.set(def.id, found)
  return found
}

/** Everything the picker shows about each place, home first. */
export function worldCards({ maps, currency, codex, tier }: GameSystems): WorldCardView[] {
  const ctx = { ownedSpecies: codex.ownedCount(), tier: tier.getIndex() }
  const color = (id: string) =>
    `#${(GLOBE_SPOTS.find((s) => s.id === id)?.color ?? 0x57e3e8).toString(16).padStart(6, '0')}`
  const here = maps.getCurrentId()
  return [
    {
      id: HUB_ID,
      name: 'Home park',
      description: 'Your own park: build, breed and sell.',
      color: color(HUB_ID),
      state: here === HUB_ID ? 'here' : 'open',
      founders: [],
      facts: here === HUB_ID ? [] : ['Creatures you crated settle in when you get home'],
      steps: [],
      canUnlock: false,
    },
    ...maps.getMaps().map(
      (def): WorldCardView => ({
        id: def.id,
        name: def.name,
        description: def.description,
        color: color(def.id),
        state: def.id === here ? 'here' : maps.isUnlocked(def.id) ? 'open' : 'locked',
        ...census(def),
        steps: maps.getUnlockSteps(def.id, currency, ctx),
        canUnlock: maps.checkUnlock(def.id, currency, ctx).ok,
      })
    ),
  ]
}
