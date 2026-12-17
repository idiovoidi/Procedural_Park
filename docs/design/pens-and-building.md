# Pens and building

The hub has a build grid. The player fences cells into pens, then fits them out with water,
ground, roofs, props and machines. Code: `src/systems/park/PenGrid.ts` (the grid and pen
detection), `src/systems/park/pen-quality.ts` (scoring), `src/systems/build/` (placing, costs,
land). Numbers: `GAME_CONFIG.PARK` and `GAME_CONFIG.ECONOMY.BUILD`.

## The grid

- One cell is **2 m x 2 m**. Fences sit on cell edges; water, ground, roofs and props sit in
  cells.
- The build zone starts **12 x 12 cells** (24 m square) and grows by buying land.
- Press `J` for build mode. `1` to `9`, `0` or the mouse wheel pick a tool; click builds,
  right-click removes. A ghost shows the piece, and a faint outline shows the zone. Reach is 14 m.

## Pens are found, not placed

Whenever the grid changes, closed fenced regions are found again with a flood fill. A region
that leaks to the edge of the zone through a gap is open ground, not a pen. A pen that is
reshaped keeps its id, so its residents stay put. A pen with a gap is "open": its creatures are
not looked after until it is closed (see [care-and-food.md](care-and-food.md#happiness)).

The pen's **enclosure** comes from its fences and roof:

| Enclosure | When | Suits |
|---|---|---|
| fenced | any closed pen | walkers and slitherers |
| tall | every boundary fence is a tall fence | hoverers and drifters too |
| roofed | every cell is roofed | flyers too (a higher level suits lower needs) |

## Pen quality

Each resident gets a score from 0 to 1, made of six parts. The score becomes its happiness
target, and happiness sets output.

| Part | Weight | Full marks when |
|---|---|---|
| Space | 20% | pen area at least the sum of everyone's need (4 to 32 m² each by size) |
| Water | 20% | 15% of cells have water of the depth it needs (or it needs none) |
| Enclosure | 20% | the enclosure is high enough; one level short scores 0.4, two score 0 |
| Biome | 20% | the pen's ground is all ground it likes (score is the share that is) |
| Enrichment | 10% | toys, shelters and plants per resident meet what its temperament wants |
| Company | 10% | no pen-mate it can't tolerate (else 0) |

The pen inspector shows each part green (90% or more), amber (50% or more) or red, with a plain
reason, plus the temperament note (for example "shy: no shelter to hide in, 10% less output").

A creature can't be moved into a pen without the floor space, or with a pen-mate it can't share
with.

## Build pieces

| Piece | Coins | Materials | What it does |
|---|---|---|---|
| Fence | 3 | | encloses a pen |
| Tall fence | 6 | | encloses; all tall makes the pen "tall" |
| Gate | 10 | | a way in through the fence |
| Roof | 8 per cell | 2 fibre | all cells roofed makes an aviary |
| Pond | 15 per level | | dig a cell to shallow, again to deep |
| Ground | 4 per cell | crystal cave: 2 shards | wetland, forest, rocky, crystal cave, floating islands, meadow |
| Trough | 20 | | holds 20 servings |
| Feeder hopper | 45 | | holds 80 servings, refills troughs |
| Food farm | 150 | | grows 1.5 servings of berry or fish a cycle |
| Collector bin | 25 | | holds 100 units of output |
| Auto-collector | 80 | | empties the pen's bins into your inventory each cycle |
| Resource silo | 120 | | +500 storage of every resource, park-wide (from Curator) |
| Auto-sell valve | 150 | | sells output each cycle above a price floor (from Curator) |
| Breeding den | 60 | | one egg at a time |
| Toy | 15 | 2 down | enrichment; playful creatures want one |
| Shelter | 20 | 3 fibre | enrichment; shy creatures want one |
| Plant | 10 | | enrichment |
| Buy land | 150, rising | | adds a strip to the build zone |

Removing a piece refunds **half** its coins and materials.

Materials give creature output a use besides selling. Fences, gates, troughs, machines,
plants, ponds and land stay coin-only, so a new park can never get stuck for lack of output.

## Land

Each purchase pushes one side of the zone out by **2 cells**. The n-th strip (counting from 0)
costs 150 x 1.3^n: 150, 195, 254, 330 ... strip 10 is about 2,070 and strip 20 about 28,500.
The zone can't grow past the park's buildings, plaza or railway, or more than 24 cells from the
centre. Land is meant to be the coin sink that lasts the whole game.

## Open questions

- The build bar shows only the coin price; a roof or shelter with no fibre is refused with
  "Needs 3 fibre". Showing material costs is the next roadmap item ("Building materials 2").
- Only four pieces use materials, and essence and brine are never used. Should every resource
  have a build use (for example brine for ponds, essence for floating-island ground)?
- The zone tops out at 24 cells from the centre (and less where buildings are in the way). Once
  it is full, what is left to spend on in a late park?
- Silos, valves and auto-collectors are park-wide or per pen, but they still take a cell; is a
  separate "machines yard" worth having so pens stay for animals?
