# Coraldeep, the underwater world

An expedition map that lies under the sea. You land on a sandbar, walk into the water and swim.
Code: `src/rendering/world/sea/` (sea floor, light, plants, fish), `src/systems/sea/` (how the
player and creatures swim), `src/rendering/models/creature/sea/` (the creatures' bodies) and
`src/rendering/park/SeaTanks.ts` (tanks at home). Numbers: `GAME_CONFIG.MAPS.SWIM`,
`GAME_CONFIG.PARK.SEA_TANK` and the map's entry in `MAPS.EXPEDITIONS`.

## The sea

| Part | Depth | What is there |
| --- | --- | --- |
| Sandbar | dry | palms, and the small globe that takes you home |
| Reef | to about 15 m | corals, sponges, anemones, sea fans, shoals of small fish |
| Kelp forest (west) | about 16 to 23 m | kelp that grows to the surface and sways |
| Seagrass flats (south) | about 10 to 16 m | grass, sea stars, small shoals |
| Open blue (north) | about 23 to 40 m | big shoals, far-off whales, an old whale's bones |
| Trench (east) | to about 63 m | dark even by day: glowing corals, tube worms, smoking vents |

- Daylight fades with depth, red first, and far things sink into blue. Ripples throw a net of
  light on whatever lies near the surface. At night the glowing life shows everywhere.
- Below about 22 m you carry a soft lamp.
- Fish, whales, bubbles and drifting specks are scenery. They can't be caught.

## Swimming

- You go where you look. `Space` swims up and `C` swims down (hold the jump button on a touch
  screen; A and pressing the right stick on a controller). `Shift` is faster.
- There is no air to run out of and nothing down there hurts you.
- You float at the surface with your head out, and walk again where it gets shallow. The water
  turns you gently back at the edge of the map.

## The creatures

Twelve kinds live only here: ray, jellyfish, octopus, squid, nautilus, crab, turtle, long-necked
plesiosaur, seahorse, eel, anglerfish and a radiodont (a hunter from the oldest seas). Three
founders in four are one of these, every kind in turn; the rest are the swimmers other maps have too.

- They have ordinary genomes: they breed, eat, work, fight and trade like any other creature, and the stats page names their kind. Their
  body plans can't come from any seed that existed before, so wild creatures, shared seeds and saves
  are unchanged. `sea-genome.test.ts` guards that.
- Each keeps to its own part of the sea and swims its own way: rays glide, squid and nautilus jet,
  jellyfish pulse, crabs walk sideways on the floor.
- Feeding, bait, photos and crates work as on land, with depth counted.

## At home

- A sea creature that swims needs **half its pen to be deep water**. A crab only needs wet feet.
- While one lives in a pen, the pen's deep water stands up as a **glass tank**: walls round the
  water, sand and a little reef on the floor, and a soft glow at night. Its shape follows the pond.
  Take the creature away and the pond is a pond again. Nothing about the tank is saved.
- Ordinary swimmers in the same pen swim in the tank too. Ponds without a sea creature look as they
  always did.

## How it is drawn

- The sea is the only map that uses Three.js's second kind of fog. `sea-light.ts` teaches that fog
  about water, so ground, plants and creatures all get the sea's light without knowing about it, and
  other worlds' shaders don't change.
- Corals and kelp have a plain version for far away, and are drawn in squares, only those in view.
  Shoals move on the graphics card.
- Everything here downloads with the scenery, after the first screen.

## Sounds it would like

The world has its own music (a slow swell in three) and only soft wind and water behind it. Still
to come: a splash going in and out, a muffled hum and bubbles when under, slow strokes, far whale
calls, the crackle of a reef, the rumble of the vents, and the hum of a tank at home.

## Open questions

- Should the lamp, or a faster way to swim, be something you earn?
- Should there be more to find on the sea floor, like pearls or sunken things?
