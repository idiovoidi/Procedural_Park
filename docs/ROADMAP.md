# Roadmap (backlog for the next pull requests)

This is the ordered backlog for work after milestones M1 to M7 (`docs/TASKS.md`). Each item is
sized to be **one small pull request**. Work from the top: take the first unticked item that is
not marked *Blocked* or *Owner's call*.

When an item lands, tick it (`- [x]`) in the same PR and add the PR number, e.g. `(#21)`.
If an item turns out bigger than one PR, split it here into smaller items instead of building it
all at once. If you find new work, add it as a new item in the right place with a "Verify" line.

How every item is verified, on top of its own "Verify" line:

```bash
npx tsc --noEmit && npm run check && npm test && npm run build
```

## Now

- [ ] **Steady the balance guard rails.** `src/systems/balance/balance.test.ts` runs one bot game
  and checks the result. That one run flips between two very different outcomes after small
  tuning changes, which is what blocked the temperament bonus below. Make the guard rails judge
  a few seeded runs (for example the median of 5 seeds) instead of one, keep `is deterministic`,
  and record in `docs/BALANCE.md` how the bands were chosen. No gameplay change.
  Verify: all balance tests pass on `main` as-is, and still pass when an output value in
  `game-config.ts` is nudged by 5% either way.

- [ ] **Temperament output bonus (GDD).** Work is on branch `feat/temperament-output`
  (config `ECONOMY.TEMPERAMENT_OUTPUT`, `temperamentMultiplier` in
  `src/systems/economy/output.ts`, pen context passed from the production system and the bot).
  Playful creatures make more with a toy in the pen, curious ones with two or more kinds of
  neighbour, shy ones make less with no shelter, territorial ones more when alone. Rebase it,
  finish it once the guard rails are steady, and show the reason in the creature inspector.
  Blocked until the item above lands.
  Verify: unit tests for each temperament in `production.test.ts`; balance tests pass.

- [ ] **Land price on the build bar.** The "Buy land" slot shows the base price (150) even after
  strips are bought. Show the price of the next strip from `landPrice(stripsBought(...))`
  (`src/systems/build/land.ts`).
  Verify: a test that the label changes after one purchase; in game, buy a strip and watch the
  slot price rise.

- [ ] **Show the build zone.** In build mode, draw a faint outline of the build-zone bounds on
  the ground so players can see where they can build and where "Buy land" will add a strip.
  Update the outline when land is bought.
  Verify: unit test that the outline follows `PenGrid` bounds after `expandBounds`; in game,
  press `J` and see the outline.

- [ ] **Hand-feed residents.** `F` only feeds wild creatures; residents eat only from the trough
  (`docs/PLAYTEST.md`, "Still open"). Let `F` near a resident feed it from the food inventory,
  meeting its food need and nudging happiness, using the same food items and prices.
  Verify: unit test that hand-feeding a resident uses one food item and raises its need score;
  in game, stand by a pen resident with food and press `F`.

- [ ] **Photograph residents.** `T` photos only pay for wild creatures. Let residents be
  photographed too, with the same one-photo-per-creature rule, so a well-kept pen is worth
  showing off.
  Verify: unit test for a resident photo paying once; in game, photograph a resident.

## Next

- [ ] **Minimap player dot.** `src/game/GameLoop.ts` has a TODO for
  `updateMiniMapPlayerPosition`. Add it to the UI manager and draw the player on the minimap.
  Verify: unit test for the position mapping; in game, walk and watch the dot.

- [ ] **Refresh `docs/outstanding_issues.md`.** It describes problems that are already fixed
  (for example `Game.ts` size and the managers that now exist). Check each point against the
  code, delete what is done, and keep what is still true with a file and line.
  Verify: every remaining point names a file that exists.

- [ ] **Quieter console.** Replace leftover `console.log` calls in production code with a small
  logger that only prints debug lines in development builds.
  Verify: `grep -rn "console.log" src --include=*.ts | grep -v test` lists none outside the logger.

- [ ] **Smaller first download.** The build warns that the main chunk is about 640 kB. Split
  rarely used screens (gallery, creature card export, debug panels) into dynamic imports.
  Verify: `npm run build` shows a smaller main chunk and no new warnings; the game still starts.

- [ ] **Harder contracts later on.** Contract asks stay the same as the park grows. Scale the
  rarity, count or trait asked for with the number of maps unlocked or the park's net worth,
  with values in `game-config.ts`.
  Verify: unit tests for the scaling; balance tests pass.

## Owner's call (do not start these without Mitchell's go-ahead)

These change the shape of the game or need an outside service, so they wait for the owner.

- Resources as build materials (GDD open question 2).
- A breeders' assistant who runs pairings while you are away.
- Processors that combine resources into dearer goods.
- A price premium for show-quality photos.
- Park tiers (Settler to Legend) that unlock things as the park grows.
- A TURN relay for online play (needs a hosted service and keys).

## Done since M7

- [x] Ponds and ground tiles in build mode (#13)
- [x] Buy land to grow the build zone (#14)
