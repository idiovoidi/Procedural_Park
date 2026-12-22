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

## Loading

What stands on the land (`scenery.ts`) downloads on its own while the game starts, as the
creatures' bodies do, so the first download stays small. Import only types from it, and use
`whenScenery` in `scenery-loader.ts` to build something with it.

## Open points

- The railway's shape is random on every load, so land bought beside the rails in one session can
  end up under them in the next. Keeping one track per save would fix it.
- Frame rate on a real graphics card hasn't been measured.
