# Roadmap (backlog for the next pull requests)

This is the ordered backlog for work after milestones M1 to M7 (`docs/TASKS.md`). Each item is
sized to be **one small pull request**. Work from the top: take the first unticked item that is
not marked *Blocked* or *Owner's call*.

When an item lands, tick it (`- [x]`) in the same PR and add the PR number, e.g. `(#21)`.
If an item turns out bigger than one PR, split it here into smaller items instead of building it
all at once. If you find new work, add it as a new item in the right place with a "Verify" line.

**What is left, in order:** nothing unparked. Fussy eaters and Bot stocks are parked (see
their notes); everything under "Owner's call" waits for Mitchell.

How every item is verified, on top of its own "Verify" line:

```bash
npx tsc --noEmit && npm run check && npm test && npm run build
```

## Now

- [x] **Balance 1: measure across seeds.** `runSim` takes a seed, and `seeds.test.ts`
  (opt-in) prints the guard-rail measures for 12 seeds. Findings in `docs/BALANCE.md`,
  "Seed spread": the guard rails pass only because the default seed is a lucky one.

- [x] **Balance 2: find why some seeds go broke.** (#18) The cause was the balance bot: it paid
  for food that did not fit in the troughs, and `drip` let the store overflow. Both fixed in the
  bot with tests in `bot.test.ts`; no tuning needed. Drip growth now passes on 12 of 12 seeds and
  breeding/hands-off on 10 of 12 (`docs/BALANCE.md`, "Why some seeds went broke").

- [x] **Balance 3: judge the guard rails across seeds.** (#19) Each rail is judged on the median
  of five seeds, with no seed allowed to go broke; "breeding climbs" counts every creature as it
  arrives. All rails pass with any output value moved 5% either way (`docs/BALANCE.md`,
  "Guard rails across seeds").

- [x] **Temperament output bonus (GDD).** (#20) Playful, curious, shy and territorial creatures
  respond to their pen; the pen inspector shows the bonus or what is missing. Guard rails pass.

## Creature generation (Mitchell's focus, 2026-12-13)

Mitchell asked to keep refining how creatures are generated. Findings and the measures are in
`docs/CREATURES.md`; `npm run variety` prints them. Each fix adds a guard rail to
`variety.test.ts` for what it improves. The six fixes below were built as #37 to #42 and merged
together as #42.

- [x] **Creature variety report.** (#36) `measureWildVariety` and `measureBreedingDrift` in
  `src/systems/creatures/genome/variety.ts`, `npm run variety`, guard rails for what is healthy.

- [x] **Bred lines keep their looks.** (#42) A child's genes and colours come mostly from one parent
  or the other (with a little blending and noise) instead of always the average, so breeding
  does not pull every line toward one shape and one colour.
  Verify: after 8 generations, gene spread kept at least 60% and colour spread kept at least 50%
  (new rails in `variety.test.ts`); breeding and balance tests pass.

- [x] **Patterns that show.** (#42) Pick the pattern colour's lightness and saturation from the body
  colour (darker on light bodies, lighter on dark ones) instead of a fixed 0.7 and 0.4.
  Verify: median pattern contrast at least 2 and faint patterns under 15% (new rails).

- [x] **Fewer shared species names.** (#42) More name syllables and nouns per archetype and plan,
  so two species rarely share a name. A saved codex takes the new names when it loads.
  Verify: under 5% of species share a name (new rail); codex tests pass.

- [x] **Patterns for every archetype.** (#42) Give aquatic, aerial, ethereal and crystalline creatures
  at least four patterns each (for example aquatic stripes and patches, crystalline facets as
  patches), so solid and gradient together drop below half.
  Verify: solid plus gradient under 50% (new rail); every archetype shows at least 4 patterns.

- [x] **Individuals look different.** (#42) Widen how far the shape genes stretch the body, limbs,
  tail and wings, so two creatures of one species can be told apart, while staying inside the
  body plan's look.
  Verify: export the stretch ranges and add a measure; the middle 80% of a species differs by
  at least 10% in width and length; existing creature snapshot or builder tests still pass.

- [x] **Every part slot counts.** (#42) A budget slot spent on ears or spines whose style is
  'none' for the archetype now goes to another part the creature can grow.
  Verify: no creature with a head has zero optional parts (genome test); no archetype has more
  than 25% bare creatures (variety rail).

- [x] **Sculpted bodies.** (#56) A torso made from a signed distance field: chest, hips, belly
  and hump ellipsoids blended into one skin, with per-creature rolls. Findings on SDF and shell
  fur, and the next steps, are in `docs/design/creatures.md`.
  Verify: the skin is closed and faces outward for every roll and size (`sdf.test.ts`); all
  eight torso shapes turn up and none is above 30% (variety rail); builder tests pass.

- [x] **Sculpted neck join.** (#59) Blend the neck and the head base into the sculpted field so
  the head grows out of the body; the head stays its own object for looking around.
  Verify: the necked skin is closed and faces outward, reaches into the skull and leaves the rump
  unchanged (`neck.test.ts`); the neck doesn't move the body's bounds (`torso.test.ts`).

- [x] **Shell fur trial.** (#57) Furry creatures with a soft body (sculpted, sphere,
  ellipsoid, capsule) draw 8 instanced shells within 12 m and 4 out to 22 m, behind the
  Settings checkbox "Shell fur (trial)", off by default. Details in `docs/design/creatures.md`.
  Verify: off builds nothing; on, one instanced mesh reuses the body's buffers and thins with
  distance; the shader patch fits three.js's standard shader (`shell-fur.test.ts`).

- [x] **Creatures grown as one skin.** (#63) Every body plan is a skeleton with flesh over it
  and one continuous skin, replacing joined shapes, sculpted torsos and necks. Details, costs and
  weak spots are in `docs/design/creatures.md`, "How a body is built".
  Verify: the skin is one piece on every plan, eyes and colours match the genome, bred and saved
  genomes all grow, walking feet stay down (`model.test.ts`, `field.test.ts`); a creature is one
  skinned mesh (`builder.test.ts`); hand test in `docs/playtest/organic-creatures.md`.

- [x] **Sculpted skin and grown shells.** (#67) Scales, feathers, fur tufts and folds are
  sculpted into the skin's distance field, and armour and insect shells grow out of it in layers.
  Details, costs and weak spots are in `docs/design/creatures.md`, "How a body is built".
  Verify: the skin stays closed, the same genome grows the same body, and a far creature draws the
  plain one (`relief.test.ts`, `model.test.ts`, `builder.test.ts`); hand test in
  `docs/playtest/sculpted-skin.md`.

- [x] **Weapons.** (#78) A spear, a bow, a blunderbuss and a spark rifle on the catching kit's bar, a
  rack to buy them, and wild creatures that can die once they lie worn out. Details in
  `docs/design/weapons.md`.
  Verify: nothing dies of one hit or of nets, darts and bites (`weapons.test.ts`); a fight takes
  its time (`fight.test.ts`); old saves open (`ParkSave.test.ts`); the real keys work
  (`weapons.spec.ts`); hand test in `docs/playtest/weapons.md`.

- [x] **Realistic light on creature skin.** (#75) Sun through ears and wings, shine along fur
  and feathers, a glint on each scale, clear coats on shell, horn and wet skin, depth in cut stone,
  and soft shade in folds. How it works and what it costs: `docs/design/creatures.md`, "Light on
  the skin".
  Verify: `skin-light.test.ts`; hand test in `docs/playtest/skin-light.md`.

- [ ] **Shell fur on by default?** Needs a look on a real graphics card (`docs/playtest/shell-fur.md`):
  if the frame time holds with a few furry creatures close by, tie it to Graphics: High or turn
  it on for everyone; if not, drop it.

## Approved big features (Mitchell, 2026-12-13)

Mitchell approved park tiers, building materials and a breeders' assistant. Items with a
**Needs** line wait until that item is ticked on `main` (ticked means merged).

- [x] **Park tiers 1: track the tier.** (#21) Also shows a toast when the tier rises, and a tier
  is never lost, so Park tiers 2 is left with the progress panel.
  Add a park-tier tracker (Settler, Keeper, Curator,
  Director, Legend, GDD 15.1) worked out from net worth, species owned and pens built, with the
  thresholds in `game-config.ts`. Save and restore it, show the tier on the HUD, and gate
  nothing yet. Old saves get their tier worked out on load.
  Verify: unit tests for each threshold, for save/restore, and that a fresh game is Settler.

- [x] **Park tiers 2: tier-up moment.** (#24) The Ranch Book (`K`) has a Park tab with a bar for
  each threshold of the next tier; click the tier by the coins to open it. The toast names the
  next tier. When the tier rises, show a toast and a short panel of
  what the next tier needs (progress toward each threshold). Never drop a tier once reached.
  Needs: Park tiers 1.
  Verify: unit test that reaching a threshold fires one tier-up event and never goes back down.

- [x] **Building materials 1: costs in resources.** (#25) Roofs 2 fibre, shelters 3 fibre, toys
  2 down, crystal ground 2 shards. Plants stay coin-only so every park can vary its decor. The balance bot builds none of
  these pieces, so it needed no change.
  Original note: Let build pieces cost resources as well as
  coins (GDD 7.4, Q2): roofs and shelters need fibre, decor needs down, crystal ground needs
  shards. Fences, troughs, the first pen and ponds stay coin-only so a new park can't get stuck.
  Build mode refuses with "Needs 3 fibre" and refunds half the materials on remove. Values in
  `game-config.ts`.
  Verify: unit tests for refusing, spending and refunding materials; the opening still works with
  no resources; balance tests pass (update the balance bot to keep the materials it needs).

- [x] **Building materials 2: show the cost.** The build bar and the aim line under the ghost
  show the material cost next to the coins. The "queued build" is the piece in hand in build
  mode: a market sale that would leave too little for it warns first, and a second click sells.
  Original note: The build bar and the placement ghost show the
  material cost next to the coin cost, and the market warns before selling stock that a queued
  build needs.
  Needs: Building materials 1.
  Verify: unit test for the cost label; in game, hold a roof with no fibre and read the reason.

- [x] **Breeders' assistant 1: the rules.** (#30) A hireable assistant for the Breeding Den (GDD 8,
  tier 5): the player sets a target (a trait, or a contract's ask), and each cycle the assistant
  picks the best pair in the roster toward it using the existing pairing preview and starts a
  breed when the den is free. Paid a wage like keepers, stops when unpaid, saves and restores.
  Logic only, in `src/systems/staff` with tests.
  Verify: unit tests that it picks the pair closest to the target, waits while the den is busy,
  stops when unpaid, and survives save/reload.

- [x] **Breeders' assistant 2: hire and set a target in game.** (#43) At the Breeding Den (`Z`), add
  "Hire assistant" and a target picker (traits, plus any open contract's ask), and a status line
  saying what the assistant is breeding toward.
  Needs: Breeders' assistant 1.
  Verify: unit test for the target list; in game, hire one and watch a breed start on its own.

- [x] **Park tiers 3: unlock by tier.** (#53) Done as: Saltmarsh and keepers at Keeper, Glimmer
  Caves, silos and valves at Curator, breeders' assistants at Director, a fifth contract slot at
  Legend. Contracts stay open from the start (the balance bot needs them early).
  Original note: Gate what GDD 15.1 lists: the second map and contracts
  at Keeper, silos and auto-sell at Curator, keepers and the breeders' assistant at Director,
  endless contracts at Legend. Things a save already owns stay usable whatever its tier.
  Needs: Park tiers 2, Breeders' assistant 2.
  Verify: unit tests for each gate and for an old save keeping what it owns; balance tests pass
  (the balance bot must reach each tier).

## Polish

- [x] **Land price on the build bar.** (#26) The "Buy land" slot shows the base price (150) even after
  strips are bought. Show the price of the next strip from `landPrice(stripsBought(...))`
  (`src/systems/build/land.ts`).
  Verify: a test that the label changes after one purchase; in game, buy a strip and watch the
  slot price rise.

- [x] **Show the build zone.** (#31) In build mode, draw a faint outline of the build-zone bounds on
  the ground so players can see where they can build and where "Buy land" will add a strip.
  Update the outline when land is bought.
  Verify: unit test that the outline follows `PenGrid` bounds after `expandBounds`; in game,
  press `J` and see the outline.

- [x] **Hand-feed residents.** (#29) `F` near one of your own creatures feeds it from the food
  inventory: it fills up and cheers up like a trough meal of that food. No coins for it, and a
  full creature isn't fed.
  Verify: unit test that hand-feeding a resident uses one food item and raises its need score;
  in game, stand by a pen resident with food and press `F`.

- [x] **Photograph residents.** (#62) `T` photos only pay for wild creatures. Let residents be
  photographed too, with the same one-photo-per-creature rule, so a well-kept pen is worth
  showing off.
  Verify: unit test for a resident photo paying once; in game, photograph a resident.

## Next

- [ ] *Parked* **Fussy eaters.** A creature eats the trough food it likes best, even when a cheaper food it
  digests well enough is there, and eats food it barely digests (9%) when its favourite runs out,
  emptying the trough for the others (`docs/BALANCE.md`, "Why some seeds went broke"). Make a
  creature skip foods below `ECONOMY.CARE.MIN_TROUGH_EFFICIENCY` (0.25) and, among the foods it
  digests at least that well, prefer the one the pen's other residents need least (simplest: the
  one closest to its own best that no other resident ranks first). Show in the pen panel which
  resident eats which food.
  Verify: unit tests in `CareSystem.test.ts` for skipping a 9% food and for an ethereal creature
  leaving crystal to a crystal eater when berries are there; balance tests pass.
  Parked 2026-12-13: tried on branch `fussy-eaters-wip`. Across 12 seeds, hands-off net worth
  barely moved, starving rose to 2.8% on some seeds, and breeding/hands-off fell below 1.05 on
  the default seed. The balance bot stocks each resident's cheapest food without knowing who eats
  what, so the rule mostly leaves creatures hungry. Do "Bot stocks by who eats what" first.

- [ ] *Parked* **Bot stocks by who eats what.** Tried on branch `bot-stocks-wip`: the bot plans
  each pen's food by what each resident will really eat from the foods on offer. Over 12 seeds
  (240 min) wasted output fell from 3.2% to 1.8% and nobody starved, but food spending rose 4.5%
  and final net worth fell 1.5%, because creatures pass over their own cheap food for a
  neighbour's dearer one and the bot then buys that. Dropping foods to steer them back never
  helped (each pick is already the cheapest that keeps its creature fed). Not worth merging as a
  measuring stick. Picking one food per pen that everyone eats well enough may do better.
  Original note: The balance bot buys each resident's cheapest adequate
  food, but in a shared trough a creature eats its favourite of whatever is there, so the food
  bought for one is eaten by another. Make the bot stock a shared pen with the food each resident
  will actually eat (use `CareSystem.getLastCycle()` meals), then re-measure Fussy eaters.
  Verify: `bot.test.ts` test that a mixed pen's restock matches what was eaten last cycle; seed
  table in `docs/BALANCE.md` no worse; balance tests pass.

- [x] **Minimap player dot.** (#32) `src/game/GameLoop.ts` has a TODO for
  `updateMiniMapPlayerPosition`. Add it to the UI manager and draw the player on the minimap.
  Verify: unit test for the position mapping; in game, walk and watch the dot.

- [x] **Refresh `docs/outstanding_issues.md`.** (#33) It describes problems that are already fixed
  (for example `Game.ts` size and the managers that now exist). Check each point against the
  code, delete what is done, and keep what is still true with a file and line.
  Verify: every remaining point names a file that exists.

- [x] **Small code tidy-ups.** (#44) Points 1 to 3 of `docs/outstanding_issues.md`: use
  `FEED_CREATURE_RANGE_M` in `FoodManager`, move the frame-time cap into `GAME_CONFIG`, and make
  the shader manager's torn-down fields optional instead of casting `undefined`.
  Verify: lint, typecheck and unit tests pass; the shader fallback still shows when shaders fail.

- [x] **Faster browser tests.** (#23) The E2E job takes about 20 minutes, 19 of them in
  `npm run test:e2e`, because the tests run two WebGL pages against the Vite dev server, which
  compiles every module on first load. Run them against the built site (`vite preview` of
  `dist/`, which the job already builds) and keep the dev server for local runs.
  Verify: the E2E job passes in CI and its "Run E2E tests" step takes well under 10 minutes.

- [x] **Smaller first download.** (#35) The main script is about 650 kB (190 kB gzipped), past Vite's
  500 kB warning. Load rarely used parts on demand (the debug panel, the shader debug UI, the
  arena, the video recorder) with dynamic `import()`.
  Verify: `npm run build` prints no chunk-size warning; the game starts and each moved panel
  still opens.
  Done in part: online play's library (simple-peer and its polyfills) and the shader debug panel
  now load on first use; the main script went from 660 kB to 535 kB (191 to 157 kB gzipped).
  The debug panel, arena and video recorder turned out to be small (under 15 kB together).

- [x] **Smaller first download 2.** (#58) Get the main script under 500 kB. What is left is mostly
  start-up UI: the online play panel (`ConnectionUI`, about 14 kB), the world map (12 kB) and the
  Ranch Book (9 kB) could load when first opened. Measure with a source-map build first.
  Verify: the main chunk in `npm run build` is under 500 kB; each moved screen still opens.
  Done: online play (dialog, state sync, avatar), the park map, the Ranch Book, market, trade,
  arena and breeding den panels load on first open or 2 seconds after start. Main script 558 to
  487 kB (165 to 147 kB gzipped); the whole first load 299 to 280 kB gzipped. `npm run size`
  now guards both in CI. Three.js (126 kB gzipped) is the rest, and it is already near the
  smallest build that can draw the park.

- [x] **Quieter console.** (#27) Only one call was left, in `src/polyfills.ts`. Replace leftover `console.log` calls in production code with a small
  logger that only prints debug lines in development builds.
  Verify: `grep -rn "console.log" src --include=*.ts | grep -v test` lists none outside the logger.

- [x] **Harder contracts later on.** (#34) Contract asks stay the same as the park grows. Scale the
  rarity, count or trait asked for with the number of maps unlocked or the park's net worth,
  with values in `game-config.ts`.
  Verify: unit tests for the scaling; balance tests pass.

## Owner's call (do not start these without Mitchell's go-ahead)

These change the shape of the game or need an outside service, so they wait for the owner.

- Processors that combine resources into dearer goods.
- A price premium for show-quality photos.
- A TURN relay for online play (needs a hosted service and keys).

## Done since M7

- [x] Catching by hand and first fights: a crate to throw, a net, sleep darts, and one of your own
  creatures at your side (#76)
- [x] Employees pay their way while the player is away: a park is fed from what it earns, most of the
  coins stay, and a message says what was spent (#82)
- [x] The Kinlands: a world whose creatures camp, spread and evolve by natural selection (#74)
- [x] Park employees: keepers, groomers and vets who walk the park and work, with levels to train and no
  top level at Legend (#73)
- [x] A shopkeeper at the food store, and the figure other people in the park can be made from (#72)
- [x] A stats page for the creature in view (`X`), and from the Ranch Book (#68)
- [x] A holographic globe on the plaza for choosing worlds, and three new ones: Frostveil,
  Cloudreach and the Cinderlands (#71)
- [x] A soundtrack: music, background, creature voices, train and effects, with volumes and a mute
  key (#69)
- [x] A park train that runs round the track by itself, with a seat in its cab (#70)
- [x] One fixed railway for each park, saved with it and clear of bought land (#66)
- [x] Interface and building overhaul: one look for every screen, a view from above, drag-out pens,
  undo (#64)
- [x] The park world rebuilt to suit the creatures: land, plants, water, sky, light, buildings,
  pens and expedition maps (#65)
- [x] Ponds and ground tiles in build mode (#13)
- [x] Buy land to grow the build zone (#14)
- [x] This roadmap and `docs/AUTODEV.md` (#15)
- [x] Docs refresh: README, CLAUDE.md, keyboard help, docs index, code goals, food system and
  AUTODEV brought up to date with the game (#45, #47 to #50)
