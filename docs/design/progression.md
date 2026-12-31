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

What a tier does: it opens new things, and from Director it raises contract difficulty and
rewards ([economy.md](economy.md#contracts)). Numbers: `GAME_CONFIG.TIER_UNLOCKS` and each map's
`unlock.tier`; code: `src/systems/progression/unlocks.ts`.

| Tier | Opens |
|---|---|
| Settler | Greenwood, Frostveil, pens, troughs, hoppers, bins, farms, dens, the arena |
| Keeper | the Saltmarsh and Cloudreach maps; hiring keepers |
| Curator | the Glimmer Caves map; resource silos and auto-sell valves; hiring groomers |
| Director | the Cinderlands map; hiring vets and breeders' assistants; harder, richer contracts |
| Legend | a fifth contract on the board; training employees with no top level; the hardest, richest contracts |

- Only new purchases are gated. An employee or assistant already hired, a silo or valve already
  built, or a map already unlocked stays usable whatever a save's tier, so old saves lose nothing.
- The tier-up toast lists what just opened, and the Ranch Book's Park tab says what the next tier
  opens. A locked build piece shows a 🔒 on the build bar and says which tier opens it.
- The balance bot uses none of the gated things, so its pace through the tiers is unchanged.

## Maps

| Map | Unlock | Leans toward | Rarity bonus |
|---|---|---|---|
| Hub | always open | an even mix, 60 wild creatures | none |
| Greenwood | free | terrestrial, aerial | +0.05 |
| Frostveil | 250 coins and 2 species | crystalline; pale winter coats | +0.08 |
| Saltmarsh | Keeper tier, 600 coins and 4 species | aquatic, ethereal | +0.12 |
| Cloudreach | Keeper tier, 1,400 coins and 6 species | aerial; blossom coats | +0.17 |
| Kinlands | Keeper tier, 1,500 coins and 6 species | whatever has evolved there ([kinlands.md](kinlands.md)) | none |
| Glimmer Caves | Curator tier, 2,500 coins and 8 species | crystalline, ethereal | +0.22 |
| Cinderlands | Director tier, 8,000 coins and 20 species | terrestrial, crystalline; ember coats | +0.30 |

A world's coat colours are in its founders' genes, so breeding passes them on. The globe on the plaza
and the Travel menu show the same maps ([world.md](world.md#the-globe)).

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
4. Hire and train a team that runs the park's chores (Curator onward).
5. Collect 60 species and a 110,000 net worth (Legend).
6. Optional: clear the arena ladder, trade and breed with a friend.

## Open questions

- ~~A contract for a crystalline creature could not be met from a map before Curator.~~ Frostveil
  now gives crystalline founders from the start. Watch whether that makes early contracts too easy.
- After Legend there is employee training with no top level ([employees.md](employees.md)) and endless
  contracts. A prestige, a second park, or seasonal goals are other options.
- The 60-species goal relies on breeding new species, since the hub and six other maps hold
  300 wild creatures. Is "collect species" a goal players will see and want, without a codex completion
  reward?
