# Controls and UI

The player walks the park in first person; panels summarise and confirm, but the work happens in
the world. Code: `src/systems/input/InputManager.ts` (key bindings),
`src/game/managers/ToolBeltManager.ts` (the tool belt), `src/ui/` (panels). The in-game `H`
panel lists every key; this page groups them by what the player is doing.

## Moving and looking

| Key | Does |
|---|---|
| `W` `A` `S` `D` | walk |
| `Shift` | sprint |
| `Space` | jump |
| Mouse (click to lock) / arrow keys | look |
| `C` | switch between walking and the train ride |
| `Tab` | park map, a top-down view of everything |

## Park work

| Key | Does |
|---|---|
| `F` | feed the nearest creature (wild: builds trust; yours: fills up and cheers up) |
| `B` | food bag |
| `O` | food store, from anywhere |
| `L` | drop bait |
| `Y` | catching kit: click or `Y` again throws, `1` `2` `3` (or `Q`, wheel) pick crate, net or dart, `4` to `7` a [weapon](weapons.md), `8` opens the weapon rack, `F` sends your own creature in, `9` swaps it, right-click puts the kit away. A trusting creature close by walks into a crate |
| `Q` | collect output from the pen you are looking into (or all pens) |
| `J` | build mode (its own keys are below) |
| `6` | stock: fill a pen's troughs from the bag |
| `Z` | breeding den |
| `U` | market |
| `X` | the stats page of the creature you are looking at |
| `K` | Ranch book: your creatures, species met and the park's rank |
| `1` `2` `3` `4` `5` | contracts, employees, travel, friends, arena |
| `T` | take a photo |
| `G` | photo gallery |
| `E` | at a globe: choose a world to travel to; at the food store's counter: open the shop; at a story stone in the Kinlands: read it; anywhere else: export a creature card |

## Building

| Key or mouse | Does |
|---|---|
| Click | place a piece |
| Drag | fence a whole pen or a run of fence; cover an area with water, ground, roof or plants |
| Right-click | remove the piece under the pointer |
| `1` to `7` | pick a piece on the open tab |
| `Shift` + `1` to `6` | switch tab |
| `X` or `Delete` | the Remove tool, and back again |
| `Ctrl`+`Z`, `Ctrl`+`Y` | undo, redo |
| `C` | view from above, or on foot |
| `W` `A` `S` `D`, `Q` `E`, wheel | from above: move, turn, zoom (right-drag turns, middle-drag moves) |
| `Esc` | call off a drag, or leave |

## The screen

Every control has one place.

- **Top left, the park sign:** coins, the park's rank (click for what the next one needs) and the
  time of day.
- **Top middle, the park's menus:** Market, Food shop, Breeding, Ranch, Contracts, Employees,
  Travel, Friends, Arena.
- **Top right, small tools:** map, photos, profile, online, saves, settings, help.
- **Bottom, the tool belt:** what the player does with their hands. Food, Feed, Bait, Crate, Photo,
  then Stock and Collect, then Build.
- **While the catching kit is out** its own bar takes the belt's place: crate, net, dart, the weapons
  you own and their rack, your creature with its strength, swap and done. Every slot can be tapped.
- **Above the belt:** the creature you are looking at, wild or your own, how far a wild one trusts
  you and which keys work on it right now; or the next step while a park is just starting.
- **Bottom left:** the pen you are looking into, with its stores and what is wrong in plain words.
- **Bottom right:** the mini-map. Click it for the full map.
- **Under the top bar:** one message at a time, long enough to read.

## The stats page

`X` (B on a controller, the paw button on a touch screen) opens one board about one creature:
its picture on a turntable you can drag round, how it is doing, what it is worth and makes, how it
wants to live, how it fights, its body, its genes and its family. `X` or `Esc` closes it. The park
keeps running, and the figures keep up.

- **Which creature:** the one nearest the middle of the view, within 25 m. The nearer of two wins
  a close call. The prompt above the belt names the same one, so there are no surprises. With none
  in the middle it is the nearest wild one, as the prompt has always shown.
  (`src/game/managers/creature-in-view.ts`, `GAME_CONFIG.CREATURE_AIM`)
- **What it tells you:** everything about your own and the lab's. A wild creature, or a friend's
  during a visit, shows only its body, rarity and trust until its species is studied in the codex
  (two photos, or owning one). Food, home, worth, genes and fighting are what studying earns.
- **Pictures:** foods and what a creature makes have drawn icons (`goods-icons.ts`), not emoji, so they
  look the same on every device. The food bag, tool belt, food shop, profile and market still use emoji.
- **Other ways in:** Stats beside each creature in the Ranch Book, which works for one with no pen
  too, and the names of parents and young on the page itself.
- **The lab:** Grow a new one, on the lab creature's page, swaps it. `X` used to do that alone.

Code: `CreatureStatsManager.ts` and `creature-stats-view.ts` (what it says),
`src/ui/components/creature-stats.ts` and `creature-portrait.ts` (how it looks). All of it loads
after the game has started.

## The look

Painted park signs: dark pine boards, bone lettering, a routed line round the edge, and marker
yellow for the one thing that is on or the one button to press. Colours, sizes and type live as
variables at the top of `src/style.css`; the parts every screen is built from (dialog, buttons,
rows, meters, key caps, icons) live in `src/ui/kit/` and `src/ui/styles/`. A new menu extends
`Dialog` and needs almost no CSS of its own. Icons are Lucide's (ISC); the typeface is National
Park (SIL Open Font License, `src/ui/fonts/`). Pictures of food and output stay as emoji.

## Everything else

| Key | Does |
|---|---|
| `N` | the time of day, and how long until night (when elusive founders come out) |
| `V`, `[` `]`, `{` `}` | retro shader on or off (it starts off), its luminance, its intensity |
| `;` | record video |
| `P`, `R`, `+`, `-` | pause, restart, speed up, slow down the ride |
| `I` | player stats |
| `M` | online play |
| `H` | help (every key) |
| `Esc` | settings |
| `F5`, `F9` | quick save, quick load |
| `F3`, `F4` | debug panel, shader debug |

## Gamepad and touch

- **Gamepad** (standard layout, `src/systems/input/gamepad.ts`): left stick moves, right stick
  looks, stick click sprints. A jump, X photo, Y build, LT feed, RT takes the catching kit
  out and throws, LB bait, RB collect (with the kit out: LT sends your creature, RB next tool, LB puts
  it away);
  D-pad up market, down breeding den, left Ranch Book, right camera mode; Start settings, Back
  map; B uses the globe or the shopkeeper you are looking at (and closes the shop again), and away
  from both opens the creature's stats. At the globe: A goes, B steps back, LB, RB or the D-pad
  change world, right stick turns it. In build mode: A place, B remove, X undo, Y leave, LB and RB change piece, D-pad right
  switches view.
- **Touch** (`TouchManager`, shown on touch-first devices or with `?touch=1`): a move stick, drag
  to look, a sprint hold, and buttons for jump, crate, feed, creature stats and photo. In build mode one
  finger builds (tap or drag) and two move, zoom and turn the view from above.

## The ride

The hub has a railway, whose shape stays the same for the life of a park. `C` puts the player on a
train that loops the track, with its own speed keys. It is left from the game's photo-safari start:
it is a pleasant way to see the park and take photos, but earns nothing.

## Open questions

- Gamepad and touch reach only the core actions. Food bag, contracts, trade,
  arena and staff need the tool belt or a keyboard.
- There are many keys for a calm game. A radial menu or fewer, context-sensitive keys (one
  "use" key that feeds, collects or crates depending on what you face) would lighten it.
