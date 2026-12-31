# Expeditions and capture

Every owned creature starts as a wild founder that the player won over and crated. Code:
`src/systems/capture/` (trust and crating), `src/systems/maps/` (maps and founders),
`src/game/managers/ExpeditionManager.ts` and `CaptureManager.ts` (the in-game side). Numbers:
`GAME_CONFIG.ECONOMY.CAPTURE` and `GAME_CONFIG.MAPS`.

## Where founders live

- **The hub** has 60 wild creatures (seed 1337) roaming around the park.
- **Expedition maps** have 40 founders each, from the map's own seed, leaning toward some
  archetypes and with a rarity bonus ([progression.md](progression.md#maps)). The same seed
  always gives the same founders, so friends see the same ones.
- **The Kinlands** are the exception: their creatures live and evolve by themselves, so they are never
  the same ones twice ([kinlands.md](kinlands.md)).
- Travel from the globe on the plaza ([world.md](world.md#the-globe)) or the Travel menu (`3`). A
  small globe where you land takes you home or on to another world. The park keeps running while you are away.

## Winning trust

A wild creature has trust from 0 to 100. It will enter a crate once trust reaches **60 + 8 per
rarity tier** (60 for common, 92 for legendary).

**Feeding (`F`).** Pick a food (`B`), stand within 15 m, press `F`. Trust gained:

```
food trust bonus x food match x 2.5 x temperament
```

Temperament: curious and playful x1.2, shy x0.6, territorial x0.7, aggressive x0.5. A curious
terrestrial fed berries gains 5 x 1 x 2.5 x 1.2 = 15 per feeding, so about four feedings to
crate a common one. Each creature can be fed once every 5 seconds. Feeding also pays 5 coins
(15 if it loved the food), and a good match can make it pose for a photo.

**Bait (`L`).** Drops a lure for 30 seconds. Creatures within 12 m drift toward it at 1.5 m/s
and gain 1.2 trust a second, x1.6 for shy ones, x1.2 curious, x1 playful, x0.6 territorial, x0.4
aggressive. Bait is the shy creature's way in.

## Crating (`Y`)

This is the gentle way. For throwing a crate at one that doesn't trust you yet, see
[capture-and-combat.md](capture-and-combat.md).

Within 10 m of a trusting creature, `Y` crates it for **25 coins**. It joins the roster and goes
to a pen that fits it (enough space, no incompatible pen-mate), if there is one.

## Soft pressure on expeditions

The GDD asked for pressure that never harms the player:

- **Three crates per trip.** You can carry three founders before you must head home.
- **Skittish founders.** On expeditions, trust drains 0.25 a second when you aren't tending a
  creature, so a feeding every 5 seconds outpaces it, but you can't win over a whole map at once.
- **Night-only founders.** Founders of rarity 0.8 or more (epic and legendary) only come out at
  night. By day they can't be seen, fed, baited or crated. Glimmer Caves has the most of them.

## Day and night

Day and night follow the park clock (`src/systems/economy/dayNight.ts`), so night is something
to wait for or plan a trip around, not a switch.

| Setting | Value | Where |
| --- | --- | --- |
| Length of a day | 1,440 sim ticks, 24 minutes at normal speed (one tick is one game minute) | `ECONOMY.DAY_NIGHT.DAY_TICKS` |
| A new park starts at | 08:00 | `START_HOUR` |
| Night | 20:00 to 04:00, 8 real minutes of every 24 | `NIGHT_START_HOUR`, `NIGHT_END_HOUR` |

- At dusk the light dims and the elusive founders come out, with a toast. At dawn they go to
  ground again, and the toast says how many.
- `N` (or the 🕗 button in the top bar) tells you the time and how long until night or dawn.
- The clock is the saved sim tick, so the time of day carries over a reload, and time sped up or
  caught up while away moves the day on too.

Nothing on an expedition can hurt the player or the park.

## Open questions

- ~~Night is a toggle (`N`), not a clock.~~ Fixed: day and night follow the park clock (see
  above). Still open: is 8 minutes of night in 24 the right share, and should something (a
  lantern, a night trip) let a player bring night forward for a price?
- On the hub, wild creatures are not skittish and there is no carry limit, so the hub is the easy
  place to catch; expeditions mainly add archetype mix and rarity.
- Founders don't come back: a map's 40 are the same 40 forever. Once a map is caught out, is
  there a reason to return? (Respawns, rotating founders, or a map seed that changes weekly.)
- Crating into a full park puts the creature in the roster with no pen. A clearer "where will
  this one live?" prompt before paying for the crate would help.
