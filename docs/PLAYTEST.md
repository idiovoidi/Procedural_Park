# Playtest notes (M1 slice)

Recorded while writing the slice E2E test (`tests/e2e/slice.spec.ts`), which plays the loop in the
real game: build pen + trough + bin + den, house two creatures, run an hour, collect, sell, breed
and hatch, read the Ranch Book, reload.

## Found and fixed

- **Output could not be collected.** `ProductionSystem.collect` existed but nothing in the game
  called it, so a player's creatures filled bins that could never be emptied or sold. Added the
  **Collect** slot / `Q` key (looked-at pen, else every pen), and the pen inspector now shows
  `bin used/capacity`.
- **Cluttered bottom bar.** Key-hint strip duplicated the new tool belt; trimmed.

- **Troughs could not be stocked.** Nothing in the game moved food from the player's bag into a
  trough (only the balance bot did). Added the **Stock** slot (looked-at pen; troughs first, then
  feeder hoppers; only foods its residents eat well) and a **Shop** slot (`O`).

- **Silent waste.** The pen inspector now warns "no bin" and "bin nearly full"; an **Auto-collector** (80 coins) empties a pen's bin into the inventory every production cycle.

## Still open (candidates for the next pass)

- Nothing in the UI buys land (GDD §6): coins pile up late. (Ponds and ground tiles: see below.)
- Residents cannot be hand-fed or photographed; the trough is the only food path.
- Real mouse placement needs pointer lock, which the E2E does not simulate; it drives the same
  build controller the mouse uses.
- Breeding only pays with rarer lines or trait contracts (see BALANCE.md).

## Expeditions (T20)

- Founders rarer than 0.8 (epic and legendary) are **elusive**: they only appear at night, anywhere
  (hub or expedition), so by day roughly one founder in five is out of reach (Night Mode, the top
  bar). Hidden founders cannot be fed, baited or crated; toasts explain it.
- Expedition terrain is open wilds (no flat park). Biome colours follow the map seed rather than
  the map's named biome; per-map biome control is a polish item.

## Friends (T21)

- **Trade:** offer a creature from the Friends panel (belt slot Trade); the friend accepts or
  declines. The hand-over is atomic (sender removes first, then confirms), so nothing is duplicated.
  A creature in the breeding den cannot be offered. A swap is two offers.
- **Shared codex:** on connecting, each side sends the best individual of every species it found;
  new discoveries follow. Shared species show as "shared by a friend", unstudied.
- **Visit:** the guest sees a read-only copy of the host's pens and residents (their own park is
  hidden and locked). The host gets a toast. Photographing a visited creature works through the
  card export (E); the normal photo score ignores them.
- Not yet: joint breeding, duels, any trade value/escrow, an in-game friend list (the manual
  copy/paste connection is still the only way to link up).
- **Joint breeding (T22c):** in the Friends panel, "Breed together" on one of your adults living in
  a den pen proposes it; the friend picks one of theirs. Each side starts its own egg in its own
  den, pays its own cost and keeps its own parent; both children come from the same seeded litter
  (the proposer gets child 0, the other child 1). If one side cannot start (no den, no coins) the
  other's egg still hatches. The friend's parent shows as "(friend)" in the lineage.

## Arena (T22d-e)

- Optional (belt slot Arena). Pick up to three adults; combat stats come from the genome alone
  (size, limbs, parts, temperament, an archetype wheel where each beats the next two).
- The ladder has 8 seeded rungs. A first win pays 40 + 25 per rung and unlocks the next; repeat
  wins pay 4, so it cannot be farmed. Nothing ever dies or changes.
- Friend duels: challenge with a team; the friend answers with theirs; both run the same seeded
  fight and see identical logs. No coins change hands.
- Balance caveat: combat power and income are still correlated (both like size and rarity), though
  fewer than half of the top fighters are top earners.

## Keepers and inbreeding (T22a, T22f)

- **Inbreeding:** a child of close relatives has a coefficient (0.25 for parent x child or full
  siblings). Its happiness is capped at (1 - F x 1.2) of what its pen deserves and its parents rest
  longer. The breeding panel warns before the pairing; the Ranch Book shows "inbred N%". Pedigree
  survives sold parents (it is fixed when the egg is laid).
- **Keepers:** 250 to hire, 3 a minute. They restock troughs (bag first, else buying), empty the
  bin and add a little happiness. If the wage cannot be paid they stop, nothing else happens.
  A keeper pen with no farms stays fed for 90 simulated minutes (guarded by a balance test).

## Platform polish (T23)

- **Gamepad:** left stick move, right stick look, stick click sprint, A jump, X photo, Y build,
  LT feed, RT crate, LB bait, RB collect, D-pad up market / down breeding / left Ranch Book /
  right camera mode, Start settings, Back map. It polls even while a menu is open. Not yet: moving
  a cursor around the panels with the pad (panels are still mouse/touch/keyboard).
- **Touch:** shown on touch-first devices or with `?touch=1` (Settings has Auto/On/Off). A floating
  stick on the left, look-drag on the right, buttons for jump, sprint, crate, feed, photo and
  build/remove at the crosshair (build mode places without pointer lock).
- **Graphics:** Auto (a governor steps down after 3 s under 40 fps, up after 20 s over 57 fps, 8 s
  between steps) or fixed Low/Medium/High: pixel ratio cap, shadows, how far residents animate.
- **Accessibility:** interface size (5 steps), high contrast, reduce motion (CSS animations off and
  film grain/grit off, defaults to the OS preference), panels are labelled dialogs that take and
  return focus, Escape closes the top one, the belt is real buttons with pressed state, toasts and
  the pen inspector are polite live regions. Not yet: full keyboard navigation of the 3D view,
  colour-blind palettes, text-to-speech, remappable keys.

## Ponds and ground tiles

- Until now no tool changed a pen's ground or water, so water creatures could never meet their
  water need and only terrestrial and aerial creatures could meet their ground need (up to 40% of
  a pen's quality out of reach).
- Build mode has **Pond** (15 per click: open ground to shallow pond, shallow to deep) and
  **Ground** (4 per cell). Picking Ground again while holding it steps through wetland, forest
  floor, rock, crystal, cloud moss and meadow; laying meadow back is free. Props can't stand on
  water. Remove takes away props, then the roof, then water one level at a time, then laid ground.

## Temperament bonus

- Output now depends on how a pen suits a creature's temperament (GDD 7.5): playful creatures
  make 10% more with a toy, curious ones 10% more with two different kinds of toy, shelter or
  plant, territorial ones 10% more alone in their pen, and shy ones 10% less with no shelter.
  Aggressive creatures don't mind. Values are `ECONOMY.TEMPERAMENT_OUTPUT` in `game-config.ts`.
- The pen inspector (look into a pen) shows a grey line under each resident with the bonus it
  earns or what the pen is missing, for example "playful: a toy adds 10% output".
- To try it: build a toy (`J`) in a pen with a playful resident and watch its line change.

## Park tiers

- The coin pill (top right) now shows the park tier: Settler at the start. Hover it to see what
  the next tier needs (net worth, species owned, pens built).
- Reaching a tier shows a toast. Selling creatures or pulling down pens never drops the tier.
- Load an older save: it gets the tier its park has earned, with no toast.
- Nothing is locked by tier yet.
- The Ranch Book (`K`) has a **Park** tab: the tier and a bar for each thing the next tier
  needs. Clicking the tier by the coins (with the mouse free) opens it.

## Building materials

- In build mode, hold a roof or a shelter with no fibre: the ghost turns red and says
  "Needs 2 fibre" (roof) or "Needs 3 fibre" (shelter). Toys need 2 down, crystal ground 2 shards.
- Collect some output (Q), then build one: the coins and the materials both go down.
- Remove it: half the coins and half the materials (rounded down) come back.
- A new park with no resources can still fence a pen, add a trough, bin, plant and pond.
- Pieces built before this change also return materials when removed (at most a few units).

## Harder contracts

- Settler, Keeper and Curator parks see the same contracts as before.
- Once the park is a Director park, new contracts on the Contract Board (tool belt) always ask for an uncommon
  or better creature, often with one more trait, and pay about 30% more. At Legend they ask for
  rare or better and pay about 50% more.
- Contracts already on the board when the tier rises stay as they were until they are replaced.

## Creature variety report

- Nothing changes in game. Run `npm run variety`: it prints the spread of 2,000 wild creatures and
  of bred lines, matching the "Findings" in `docs/CREATURES.md`.

## Bred lines keep their looks

- Breed two creatures of very different colours: babies take mostly one parent's colours, with a
  slight tint from the other, instead of always a muddy in-between.
- Litter-mates differ a little in colour and shape from each other.
- Breed a line for several generations: it keeps stout and slim, long and short individuals, and
  does not all drift to one colour.

## Patterns that show

- Look at spotted, striped, tiger, leopard and patchy creatures: the marks stand out clearly from
  the skin, darker on light creatures and lighter on dark ones, in the pattern's own colour.
- Gradient creatures show a clear band across the middle.

## Fewer shared species names

- Every species has a new name. Load an older save: the Ranch Book's species list shows the new
  names, matching what the field shows when you aim at a creature. Your own creatures keep the
  names you know them by.
- Walk a map and compare species names: two different-looking species should almost never share
  a name.

## Patterns for every archetype

- Walk the maps: water creatures can be blotchy like koi or banded, flyers can be patchy, ghostly
  creatures can be speckled or patchy, crystal creatures can show facets (patches) or veins
  (stripes). Fewer creatures are a single plain colour.

## Individuals look different

- Find several creatures of one species (or breed a litter): some are visibly stouter or slimmer,
  longer or shorter, with longer or shorter legs and wings and bigger or smaller heads.
- Every creature's feet still touch the ground, including the longest-legged ones.

## Every part slot counts

- Ghostly (ethereal) and water creatures with a head more often have horns, antennae or ears
  instead of a bare head. Headless wisps still have none.
