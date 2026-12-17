# Photos and the codex

Photography was the game's first loop (it began as a photo-safari ride). It is now a supporting
tool: an early source of coins and the way to learn about a species before owning one. Code:
`src/systems/photo/` (scoring, cards), `src/game/managers/PhotoManager.ts` (the `T` key),
`src/systems/codex/Codex.ts`. Card export is described in
[../CREATURE-CARD-EXPORT.md](../CREATURE-CARD-EXPORT.md).

## Taking a photo (`T`)

The photo scores the wild creature in view:

```
score = (centring x 40 + closeness x 35 + facing you x 25) x (0.5 + rarity)
```

- **Centring:** 1 in the middle of the frame, 0 at the edge.
- **Closeness:** 1.2 up close, falling to 0 at 24 m.
- **Facing:** 1 when it looks straight at the camera.
- **Rarity** scales the whole score from x0.5 to x1.5, so a legendary close-up can top 100.

| Score | Pays |
|---|---|
| 80 or more | 50 coins |
| 60 to 79 | 30 |
| 40 to 59 | 15 |
| under 40 | 5 |

Photos go to the gallery (`G`), with the score. `E` exports a creature card as an image and `;`
records video.

## The codex

The codex (Ranch Book, `K`) logs every species met, keyed by species id. A species is added when
a creature of it is photographed in the wild, captured or bred.

- **Owned** species are fully known.
- A species only **photographed** shows its look; after **2 photos** it is "studied" and its diet
  and habitat are shown too, so the player can build the right pen before crating one.
- Each entry keeps the best individual (highest rarity) ever owned, or seen if never owned.
- Species owned at some point count toward park tiers ([progression.md](progression.md)).
- Online, friends share their codex: each species either finds shows up for both, marked as
  shared ([online-play.md](online-play.md)).

## Open questions

- As far as the code shows, every `T` press pays at least 5 coins, with no cooldown and no
  one-photo-per-creature rule. Early on that is a coin tap. Check it in game, and if so, pay once
  per creature (or per species) and let repeat shots only add to the gallery and study.
- Photos of your own residents pay nothing ("Photograph residents" on the roadmap wants them to
  pay once, so a well-kept pen is worth showing off).
- Once a species is studied, more photos of it have no purpose beyond coins. A photo goal per
  species (a "perfect shot" stamp in the codex) would give photography a late-game reason.
- Discovery bonuses by rarity (10 to 200 coins) are defined in `currency-rewards.ts` but never
  paid. Paying one for each new species in the codex would reward exploring.
