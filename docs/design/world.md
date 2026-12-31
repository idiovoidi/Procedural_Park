# The park world

How the land, plants, water, light and buildings look, and how they are drawn. Code:
`src/rendering/world/` (materials, plants, sky, light), `src/rendering/scene/` (what stands in the
hub), `src/rendering/park/` (what players build) and `src/systems/terrain/` (the shape of the
land).

## The look

- Soft, natural and detailed, to suit the creatures: no flat-shaded blocks. The game starts with
  a clear picture; the retro filter is an extra on `V`.
- The park is a mown hollow with low banks round it. Beyond the fence the land runs up into woods,
  and mountains stand all round. Lakeside Halt looks out on a real lake.
- Ground wears where it is used: footpaths, the railway's bed, trodden earth at doors and feeders.
- Each map has its own light, air and planting (`themes.ts`):

| Map | Look |
| --- | --- |
| Hub | bright day, snowy mountains, mixed woods |
| Greenwood | green haze, dense old trees, ferns |
| Saltmarsh | pale low sun, gold grass, reeds and pools |
| Glimmer Caves | a cavern overhead with glowing seams, crystals and mushrooms, day and night |

## What never changes

- Inside 59 m of the centre the hub is dead flat at `PARK_FLOOR_Y`. Everything a player can build
  on, and the railway, lies within it, so saves keep their pens where they were.
- The garden is only for looks. It is planted round what players own, and moves back when they buy
  land. It is never saved.
- Travellers always arrive on dry land, on every expedition map.

## How it is drawn

- **Ground map** (`ground-map.ts`). Three small pictures of the land from above hold its colour,
  its height, and where there is bare earth, paving, lamplight and grass. The ground, grass and
  water all read them. Anything built stamps itself in, and the stamp is taken back when it goes.
- **Grass** (`grass-field.ts`) is one patch of blades that follows the camera and reads the ground
  map, so it bends round paths and pens.
- **Plants and rocks** (`plant-library.ts`, `scatter.ts`) are each grown once and drawn many times,
  in 50 m squares that are skipped when out of view or too far off for their size.
- **Buildings, fences and rails** share one material (`surface-material.ts`). A number on each
  corner says whether it is boards, masonry, shingles, metal, glass and so on, so a whole building
  is one draw.
- **Light** (`WorldView.ts`). One sun or moon whose shadows follow the camera, reflections taken
  from the sky, and four real lamps that move to the lamp posts nearest the player. The other
  lamps are painted into the ground map.
- **Quality** (`QUALITY_PRESETS` in `QualityGovernor.ts`). Medium draws less grass, a smaller shadow
  picture and nearer plants. Low also turns shadows off and switches every world shader to a plain
  version (`WORLD_LOW` in `world-uniforms.ts`): flat light, no reflections, bumps or real lamps, and
  fewer textures. The painted pools of lamplight and lit windows stay, so nights still read well.
  The game lowers the level by itself when frames are slow, and starts at Low on a computer that
  has no graphics card to draw with.
- **Cheap by default.** Lamps that are off or out of reach are skipped, grass and leaves have no
  shine, and the ground, mountains and sky are drawn last so hidden parts cost nothing.

## The railway

Each park has one track and keeps it for good (`src/systems/track/Railway.ts`). A new park draws a
random one that is clear of the buildings and has no sharp bends (`RAILWAY` in `game-config.ts`),
and its line and stops are saved with the park, so the shape is the same on every load and land
can't be bought under it.

- A save from before tracks were kept gets one that goes round the land it owns: always the same
  one for the same land. Land bought in play always leaves room for one. If an edited save owns
  too much for any track to fit, the line that crosses the least of it is used and nothing the
  player owns is removed.
- On a visit the host's track is sent with the park, so host and guest see the same rails. An
  older game sends none, and the guest sees one that goes round the friend's land.
- `RailwayManager` puts a track on show: rails, halts, worn ground, garden, mini-map and the wild
  creatures that roam beside it. Expedition maps have no railway.

## The train

An engine, two open coaches and a wagon run round the hub's track by themselves.

- `Train` (`src/systems/track/Train.ts`) is the train as numbers: where it is, its speed, its halts.
  Speeds, brakes and the gap it keeps are in `GAME_CONFIG.TRAIN`. The speed setting plays the same
  motion faster or slower.
- `structures/train.ts` is what it looks like, built from the same kit, paint and awning as the
  halts and the Food Store. It uses `movingSurfaceMaterial`, which fixes wood grain and wear to the
  train; the buildings' own material fixes them in the world, so they would slide along it.
- `TrainManager` minds who is on the line. It brakes for a player and waits, sends wild creatures
  trotting aside, and lets nobody walk through its side. Nothing is ever hurt.
- The rider sits in the engine's cab. The train is as long as a platform, and short enough in each
  vehicle for the tightest bend a track may have.
- Its lamps are `carried` lamps in `LampField`: they share the park's four real lights.
- On a visit the guest's train copies the host's, whose place on the loop is already in every state
  message (`rideProgress`; below 0 means "not showing my own train").
- It has no sound yet.

## Loading

What stands on the land (`scenery.ts`) downloads on its own while the game starts, as the
creatures' bodies do, so the first download stays small. Import only types from it, and use
`whenScenery` in `scenery-loader.ts` to build something with it.

## Open points

- Frame rate on a real graphics card hasn't been measured.
