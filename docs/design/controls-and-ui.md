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
| `O` | food store |
| `L` | drop bait |
| `Y` | crate a trusting creature (25 coins) |
| `Q` | collect output from the pen you are looking into (or all pens) |
| `J` | build mode; `1` to `9`, `0` or the wheel pick a tool; click builds, right-click removes |
| `Z` | breeding den |
| `U` | market |
| `K` | Ranch Book: roster, codex and park tier |
| `T` | take a photo |
| `G` | photo gallery |
| `E` | export a creature card |

## The tool belt

A row of slots at the bottom of the screen reaches the same actions by click, plus some with no
key: **Feed, Bait, Crate, Shop, Stock** (fill a pen's troughs from the bag), **Collect, Photo,
Build, Breed, Market, Book, Board** (contracts), **Maps** (expeditions), **Trade, Arena, Staff**
(hire keepers).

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
  looks, stick click sprints. A jump, X photo, Y build, LT feed, RT crate, LB bait, RB collect;
  D-pad up market, down breeding den, left Ranch Book, right camera mode; Start settings, Back
  map.
- **Touch** (`TouchManager`, shown on touch-first devices or with `?touch=1`): a move stick, drag
  to look, a sprint hold, and buttons for jump, crate, feed and photo. In build mode a tap builds
  at the crosshair.

## The HUD

- A coin pill showing coins and the park tier.
- A mini-map with the player's dot.
- Short toasts for every reward, refusal and event ("Needs 3 fibre", "+15 coins").
- The pen inspector shows the six quality parts in green, amber or red, with plain reasons.

## The ride

The hub has a railway. `C` puts the player on a train that loops the track, with its own speed
keys. It is left from the game's photo-safari start: it is a pleasant way to see the park and
take photos, but earns nothing.

## Open questions

- Gamepad and touch reach only the core actions. Food bag, store, contracts, maps, trade,
  arena and staff need the tool belt or a keyboard.
- Contracts, maps, trade, the arena and staff have no key. Players who don't look at the tool
  belt may never find the contract board, the main reason to breed.
- There are many keys for a calm game. A radial menu or fewer, context-sensitive keys (one
  "use" key that feeds, collects or crates depending on what you face) would lighten it.
