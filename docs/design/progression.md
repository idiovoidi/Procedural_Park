# Progression

What a player works toward across sessions. Code: `src/systems/progression/` (park tiers),
`src/systems/maps/` (map unlocks), `src/systems/codex/` (species). Numbers:
`GAME_CONFIG.PARK_TIERS` and `GAME_CONFIG.MAPS`.

## Park tiers

The park reaches a tier once it meets **all three** of the tier's thresholds. A tier, once
reached, is never lost, so selling creatures to fund a big build never knocks a player back.

| Tier | Net worth | Species owned | Pens built | Balance bot reaches it |
|---|---|---|---|---|
| Settler | 0 | 0 | 0 | at the start |
| Keeper | 1,500 | 4 | 2 | 6 to 10 min |
| Curator | 12,000 | 15 | 4 | 9 to 17 min |
| Director | 50,000 | 35 | 6 | 19 to 66 min |
| Legend | 110,000 | 60 | 9 | 79 to 166 min |

- **Net worth** is coins plus what every owned creature would sell for.
- **Species owned** counts every species the player has ever owned (from the codex), so selling
  doesn't lower it.
- **Pens** are closed pens on the hub.

The bot plays far faster than a person; expect a player to take several times longer. The tier
shows on the coin pill and in the Ranch Book (`K`, Park tab) with progress toward the next.

What a tier does today: it raises contract difficulty and rewards from Director
([economy.md](economy.md#contracts)). **Nothing is unlocked by tier yet.**

**Idea (roadmap, "Park tiers 3"):** gate what GDD 15.1 lists: the second map and contracts at
Keeper, silos and auto-sell at Curator, keepers and the breeders' assistant at Director, endless
contracts at Legend. A save keeps whatever it already owns.

## Maps

| Map | Unlock | Leans toward | Rarity bonus |
|---|---|---|---|
| Hub | always open | an even mix, 60 wild creatures | none |
| Greenwood | free | terrestrial, aerial | +0.05 |
| Saltmarsh | 600 coins and 4 species | aquatic, ethereal | +0.12 |
| Glimmer Caves | 2,500 coins and 8 species | crystalline, ethereal | +0.22 |

Unlocking is a one-off payment; after that, travel is free. Maps matter because contracts ask
for archetypes, and aquatic founders really only come from Saltmarsh. See
[expeditions-and-capture.md](expeditions-and-capture.md).

## Codex

Every species met is logged: by photographing a wild one, capturing one, or breeding one. Owned
species count toward tiers. See [photos-and-codex.md](photos-and-codex.md).

## The long goals, as the game stands

1. Fill pens and get a steady income (Settler to Keeper).
2. Unlock the maps and gather founders of every archetype (Keeper to Curator).
3. Breed toward contracts and climb rarity (Curator to Director).
4. Collect 60 species and a 110,000 net worth (Legend).
5. Optional: clear the arena ladder, trade and breed with a friend.

## Open questions

- Tiers unlock nothing yet, so there is no "new toy" moment when one is reached. "Park tiers 3"
  on the roadmap fixes that; the question is whether gating silos, valves and staff makes the
  middle game too slow for a person (the bot needs to reach each tier as a check).
- Nothing comes after Legend. Endless contracts are the GDD's answer; a prestige, a second park,
  or seasonal goals are other options.
- The 60-species goal relies on breeding new species, since the four maps hold 180 wild
  creatures. Is "collect species" a goal players will see and want, without a codex completion
  reward?
