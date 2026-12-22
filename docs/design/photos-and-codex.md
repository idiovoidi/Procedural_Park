# Photos and the codex

Photography was the game's first loop (it began as a photo-safari ride). It is now a supporting
tool: an early source of coins and the way to learn about a species before owning one. Code:
`src/systems/photo/` (scoring, cards), `src/game/managers/PhotoManager.ts` (the `T` key),
`src/systems/codex/Codex.ts`. Card export is described in
[../CREATURE-CARD-EXPORT.md](../CREATURE-CARD-EXPORT.md).

## Taking a photo (`T`)

The photo scores the best creature in view, wild or one of your own pen residents:

```
score = (centring x 40 + closeness x 35 + facing you x 25) x (0.5 + rarity)
```

- **Centring:** 1 in the middle of the frame, 0 at the edge.
- **Closeness:** 1.2 up close, falling to 0 at 24 m.
- **Facing:** 1 when it looks straight at the camera.
- **Rarity** scales the whole score from x0.5 to x1.5, so a legendary close-up can top 100.

| Score | Worth |
|---|---|
| 80 or more | 50 coins |
| 60 to 79 | 30 |
| 40 to 59 | 15 |
| under 40 | 5 |

What a photo actually pays (`src/systems/photo/PhotoPay.ts`):

- **No creature in frame, no pay.** Pressing `T` at an empty field earns nothing.
- **Each creature pays once per park day** (a 24-minute day on the park clock, turning over
  at midnight). Your own pen residents pay too, by the same rule, so a well-kept pen is worth
  showing off. A creature photographed in the wild and then crated is the same creature, so it
  doesn't pay twice that day. Repeat shots still go to the gallery and still count toward studying a species.
- **A better shot pays the difference.** A 15-coin shot followed by a 50-coin one the same day
  pays 15, then 35, so a careful retake is worth it and a worse one pays nothing.
- Creatures hidden by day (the night-only founders) can't be photographed.
- What each creature has earned today is saved, so a reload doesn't pay the same shot again.

Photos go to the gallery (`G`), with the score. `E` exports a creature card as an image and `;`
records video.

## The codex

The codex (Ranch Book, `K`) logs every species met, keyed by species id. A species is added when
a creature of it is photographed in the wild, captured or bred (photos of your own residents
don't change the codex: their species are already owned).

- **Owned** species are fully known.
- A species only **photographed** shows its look; after **2 photos** it is "studied" and its diet
  and habitat are shown too, so the player can build the right pen before crating one.
- Each entry keeps the best individual (highest rarity) ever owned, or seen if never owned.
- Species owned at some point count toward park tiers ([progression.md](progression.md)).
- Online, friends share their codex: each species either finds shows up for both, marked as
  shared ([online-play.md](online-play.md)).

## Open questions

- ~~Every `T` press pays at least 5 coins.~~ Fixed: photos pay once per creature per park day
  (see above). Still open: with 40 founders on a map, a full day of photos can earn about 2,000
  coins at best. Is that the right early income, or should repeat days pay less?
- ~~Photos of your own residents pay nothing.~~ Fixed: residents pay once per park day like wild
  creatures. Still open: a resident photo scores the same as a wild one, so a show-quality pen
  (happy, well-fed creatures) isn't yet worth more than a plain one.
- Once a species is studied, more photos of it have no purpose beyond coins. A photo goal per
  species (a "perfect shot" stamp in the codex) would give photography a late-game reason.
- Discovery bonuses by rarity (10 to 200 coins) are defined in `currency-rewards.ts` but never
  paid. Paying one for each new species in the codex would reward exploring.
