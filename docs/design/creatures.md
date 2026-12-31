# Creatures

Every creature is a **genome**: a plain JSON object made from one seed (`generateGenome` in
`src/systems/creatures/genome/genome.ts`). The 3D model, the species name, the economy numbers
and the combat stats are all worked out from it. How generation works step by step, and how
variety is measured, is in [../CREATURES.md](../CREATURES.md); this page is about what the
traits mean for play.

## The traits that matter

| Trait | Values | What it changes in play |
|---|---|---|
| Archetype | terrestrial, aerial, aquatic, ethereal, crystalline | Resource it makes, food it likes, ground it likes, look |
| Body plan | quadruped, biped, hexapod, serpent, winged biped, swimmer, floater, cluster | How it moves, which enclosure it needs, species |
| Size | tiny, small, medium, large, huge | Output, food, floor space, price, arena HP; breeding needs sizes within one step |
| Temperament | shy, curious, playful, territorial, aggressive | Pen-mates, enrichment wanted, output bonus, trust gain, arena |
| Rarity | 0 to 1, in five tiers | Price, output, pickiness, trust needed, part budget, glow |
| Optional parts | wings, tails, horns, ears, antennae, spines, fur, scales | Price (+4% each, up to +50%), contract asks, arena specials |
| Shape genes | girth, length, head, eye, limb, tail, wing (0 to 1) | Looks only (girth also adds arena HP) |
| Palette and pattern | colour scheme, hues, solid/gradient/spots/stripes/... | Looks; pattern is part of the species |

### Archetypes

| Archetype | Makes | Likes ground | Sizes | Temperaments |
|---|---|---|---|---|
| Terrestrial | fibre | meadow, forest, rocky | small, medium, large | shy, curious, territorial |
| Aerial | down | meadow, floating islands | tiny, small, medium | playful, curious, shy |
| Aquatic | brine | wetland | medium, large, huge | curious, territorial, aggressive |
| Ethereal | essence | floating islands, crystal cave | small, medium, large | shy, playful, curious |
| Crystalline | shards | crystal cave, rocky | tiny, small, medium | territorial, aggressive, curious |

Each archetype picks its size and temperament evenly from its three. So only aquatic creatures
are ever huge, and only aquatic and crystalline ones are ever aggressive.

### Body plan sets the enclosure and water

| Moves by | Body plans | Needs |
|---|---|---|
| walk, slither | quadruped, biped, hexapod, serpent | ordinary fence |
| fly | winged biped | roofed pen (every cell roofed) |
| hover, drift | cluster, floater | tall fence all round |
| swim | swimmer | deep water (15% of the pen) |

Any other aquatic creature needs shallow or deep water (15% of the pen).

### Size

| Size | Output, food | Floor space | Price |
|---|---|---|---|
| tiny | x0.5 | 4 m² | x0.5 |
| small | x0.75 | 6 m² | x0.75 |
| medium | x1 | 10 m² | x1 |
| large | x1.5 | 20 m² | x1.5 |
| huge | x2 | 32 m² | x2 |

A build cell is 2 m by 2 m (4 m²), so a medium creature needs two and a half cells.

### Temperament

| Temperament | Shares a pen | Enrichment wanted | Output in the right pen | Warms to food |
|---|---|---|---|---|
| shy | anyone | none | -10% with no shelter | x0.6 |
| curious | anyone | 0.5 props each | +10% with 2 kinds of prop | x1.2 |
| playful | anyone | 1 prop each | +10% with a toy | x1.2 |
| territorial | own species only | none | +10% alone in its pen | x0.7 |
| aggressive | nobody | none | no effect | x0.5 |

### Rarity

A wild creature's rarity is an even roll from 0 to 1, plus the map's bonus on expeditions. So on
the hub about 40% are common, 20% uncommon, 20% rare, 12% epic and 8% legendary.

| Tier | Rarity from | Sells for | Produces | Trust to crate | Breeding fee tier |
|---|---|---|---|---|---|
| common | 0 | x1 | x1 | 60 | 0 |
| uncommon | 0.4 | x1.6 | x1.3 | 68 | 1 |
| rare | 0.6 | x2.5 | x1.7 | 76 | 2 |
| epic | 0.8 | x4 | x2.3 | 84 | 3 |
| legendary | 0.92 | x7 | x3 | 92 | 4 |

Rarity also:

- sets the **optional-part budget**: 1 + floor(rarity x 3.2) parts, so 1 to 4;
- makes a creature **pickier**: a food's match is raised to the power 1 + 0.25 x tier, so a 70%
  food is 70% for a common creature and 35% for a legendary one;
- makes it **glow** above 0.75;
- makes a wild founder **night-only** at 0.8 and above (see
  [expeditions-and-capture.md](expeditions-and-capture.md)).

Rarity is the deliberate tension of the design: rarer creatures are worth far more but are
harder to feed and to catch.

## How a body is built

Every creature is **grown**, not assembled: a skeleton goes down first, flesh is laid over the
bones, and one continuous skin is drawn around all of it. The skin, the eyes, the horns and the
wings are one mesh that bends with the bones, so nothing is a separate ball or tube and nothing
can come apart. The code is `src/rendering/models/creature/`; `buildCreatureModel` in `model.ts`
is the way in.

| Step | What happens | Where |
|---|---|---|
| 1. Skeleton | The body plan lays out 14 to 60 bones: spine, neck, jaw, leg joints, wing fingers, tail | `vertebrate.ts` (quadruped, biped, winged biped), `insect.ts` (hexapod), `water.ts` (serpent, swimmer), `drifter.ts` (floater, cluster) |
| 2. Flesh | Tapered, flattened capsules between points on the bones: ribcage, belly, haunches, muzzle, brow, toes | `head.ts`, `legs.ts`, `arms.ts`, `tail.ts` |
| 3. Skin | The flesh is one distance field, melted together with a smooth union, and meshed once with surface nets on a mirrored grid that is finer at the head and feet | `field.ts` |
| 4. Relief | A second distance field is taken off the first: scales, feathers, fur tufts, hide folds, whale grooves and cut stone facets, plus armour and insect shells pushed out in layers. The skin's triangles are split only where the relief needs them and moved onto it, so the outline changes too | `relief.ts`, `shell.ts`, `sculpt.ts` |
| 5. Finishing | Things that aren't skin go on top, cast against the finished skin so they sit on it: eyes with lids, horns, claws, feathers, wing membranes, spines, fins, crystals | `surface.ts`, `ornaments.ts`, `wings.ts` |
| 6. Coat | Each corner carries its colour and how far it is from the body's middle; the shader paints the pattern in 3D (so it has no seam) and draws the finest lines of the same scales and plates, on the edges the relief cut | `coat.ts`, `material.ts` |
| 7. Light | Each corner also carries how much sky it sees, how thin the flesh is there and what it is made of, read from the skin's own distance field. The shader lights each covering its own way (below) | `light-bake.ts`, `skin-light.ts` |

What the genome does to it:

- The **body plan** picks the skeleton, the **body type** its build (chubby, lanky, bulky ...), the
  **torso shape** its outline (a capsule is long in the barrel, a sphere is round, a sculpted body
  varies most), and the **shape genes** stretch the parts.
- The **archetype** picks the kind of animal: terrestrial ones are mammals (or reptiles when they
  have scales), aerial ones have beaks and feathers, aquatic ones have fins and wet skin,
  ethereal ones are see-through, crystalline ones are glassy with facets and shards.
- **Colours and markings** are the genome's own: body, accent (legs, crests) and pattern hues.
- Each part reads its own random stream (`partSeeds`), so the same genome always grows the same
  body, for its owner, for a visitor online and after a reload. Genomes are unchanged: creatures
  saved before this keep their genes, name, species and colours and are drawn the new way.

**Shells** grow out of the skin instead of lying on it. `shell.ts` picks one from the build: chubby
and bulky bodies get a tortoise's carapace, compact ones an armadillo's hoops, the rest a
crocodile's keeled rows. Insects get a chest shield and either ridged wing cases or overlapping
rings. The mesh is cut exactly along the edge of each plate and the two sides are joined by a small
wall, so edges are crisp and the skin stays closed.

**Detail by distance.** The unsplit triangles are the same body without its relief, and share its
corners, so a far creature draws those instead (`showDetail` in `model.ts`). The range comes from
the graphics setting: 26 m on High, 14 m on Medium, none on Low, for a medium creature. On Low,
bodies are grown without relief in the first place, which is quicker; turning graphics up grows them
again.

**Light on the skin.** `skin-light.ts` replaces the part of Three.js's standard shader that answers
light, for creatures only. The sun, the lamps and the sky all go through it:

| Covering | What light does |
|---|---|
| Bare skin | Sinks in and comes out nearby, so shade begins softly; oily or wet patches shine |
| Ears, fins, wings | The sun shows through them from behind, with fine veins |
| Fur and feathers | Shine in streaks along the way they lie, with a bright edge against the sun |
| Scales | Each is slightly domed and polished, so each catches the light in its own place |
| Horn, shell, wet skin, eyes | A clear coat over the colour; insects' wing cases shift colour with the angle |
| Cut stone | A polished face with others lying deep inside, which move as you walk past |

Folds and undersides get less light from the sky, and the ground sends back less than the sky does.
Skin that faces away from the sun looks its shadow up a little nearer the sun than it is: behind a
thick body that spot is still inside the body and stays dark, behind an ear it is in the open and
glows. So thickness costs no extra work for each pixel.

The graphics setting picks how much of this runs (`creatureLight` in `QualityGovernor.ts`): all of
it on High, all but veins and oily patches on Medium, and on Low only the shaded folds.

**Movement** (`pose.ts`) turns bones instead of parts. Feet are planted: each leg is solved
backwards from where its foot should be, so walkers don't slide. Snakes and fish pass a wave down
the spine, wings beat with folding fingers, bells pulse, eyes blink, and a creature looks at you
within 15 m. Creatures turn to face the way they are going. Past 35 m joints move every other
frame, past 80 m every eighth.

**When it happens.** The generator is its own download (about 48 kB gzipped) that arrives while
the game starts. Creatures exist at once and grow their bodies as frames allow: 8 ms a frame, or
a quarter of the frame on slow machines (`GAME_CONFIG.CREATURE_BODY`), so a park of creatures
fills in over the first seconds instead of freezing.

### What it costs

Average of 100 wild creatures, measured on the CPU in Node (2026-12-31). The two versions were
run in turn on the same machine, which was slower that day than for earlier tables:

| | One skin, without relief | Now, close up | Now, on Low |
|---|---|---|---|
| Growing one, once | about 12 ms (up to about 40 ms) | about 19 ms (up to about 60 ms) | about 13 ms (up to about 28 ms) |
| Triangles per creature | 9,500 (up to about 20,000) | 12,200 (up to about 25,000) | 9,400 |
| Triangles when far away | 9,500 | 9,400 | 9,400 |
| Draw calls per creature | 2 | 2 | 2 |
| Mesh memory per creature | 560 kB | 740 kB | 550 kB |
| Generator download, gzipped | 34 kB | 43 kB | the same file |

So a creature takes about one and a half times as long to grow with its relief. The work is still
spread over frames, so a park takes longer to fill in rather than freezing.

The light on the skin (2026-12-31, against the version before it, in turn on the same machine):

| | Before | High | Medium | Low |
|---|---|---|---|---|
| Drawing a creature that fills the view, software 3D | 1 | about 1.45 | about 1.35 | about 1.05 |
| Growing one, once | 22 ms | 26 ms | 26 ms | 17 ms (was 16) |
| Mesh memory per creature | 737 kB | 769 kB | 769 kB | 575 kB |

The generator's download grows from 43 to 48 kB gzipped. The first download is unchanged.

Frame time on a real graphics card has not been measured: the cloud workspace has none.

### Weak spots

- Two-legged mammals, the lanky ones most of all, can still look like a person in a costume.
- Ghostly creatures show faint inner lines where one part of the skin lies behind another.
- Crystal clusters without a head are mostly a ball of shards.
- Manes are chunky locks.
- Crystal animals are cut stone on the trunk only; heads and legs are still smooth.
- A snake's neck and body scales don't quite line up where they meet.
- Some beetles show a small dark gap at the waist.

### Shell fur trial

Settings has a **Shell fur (trial)** checkbox, off by default and saved with the other display
settings (`pp.display-settings`, `shellFur`). It takes effect on the next frame; nothing is
respawned. The code is `shell-fur.ts`, tuning in `GAME_CONFIG.SHELL_FUR`.

| | |
|---|---|
| Who grows it | Creatures with fur tufts that are not ethereal or crystalline, about 1 in 30 wild creatures |
| Shells | 8 within 12 m of the camera, 4 from 12 to 22 m (spread over the whole length, so the fur thins rather than shortens), none past 22 m |
| Look | One coat from nose to tail that bends with the body: long on the body, short on the face, none on the nose, eyes and feet. Colour and pattern come from the creature's own coat, with darker roots |
| Draw cost | One extra draw call per furry creature in range: all shells are one instanced mesh that shares the creature's vertices and bones. No shadows from the shells |
| CPU cost | Nothing while off; after first use, one distance check per creature per frame |
| Not yet measured | Frame time and fill rate on a real graphics card, so the trial is off until it has been looked at |

Hand-test steps: `docs/playtest/shell-fur.md`.

### Ways not taken

- **Raymarching** the distance field in a shader every frame is far too costly for a park of
  dozens of creatures, and casts no shadows. So the field is meshed once instead.
- **Smoothing over joined parts** (the first sculpted bodies and necks, #56 and #59) fixed the
  torso but left heads, legs and wings as separate shapes, which is what made creatures look
  stuck together.

- **Finer grid everywhere** instead of splitting triangles: enough cells for scale edges would make
  the whole body many times heavier, belly and all.
- **Armour as separate plates** laid on the skin (until the relief): they floated on bends and read
  as stickers.

## Species

Creatures with the same structure are one species: the same archetype, body plan, torso, body
type, size, limbs, wing pairs, whether it has a tail, whether it has horns, and pattern
(`computeSpeciesId`). A species has a generated name. About 1,700 species turn up in 2,000 wild
rolls, so nearly every founder is a new species; breeding makes new ones too (a pattern or part
mutation changes the species).

Species matter for the codex, for park tiers (species owned) and for territorial creatures.

## Life stages

| Stage | Lasts | Output | Price |
|---|---|---|---|
| hatchling | 10 min (600 ticks) | x0.25 | x0.4 |
| juvenile | 30 min (1,800 ticks) | x0.6 | x0.7 |
| adult | for good | x1 | x1 |

There is no old age or death (GDD decision Q4). Only adults can breed.

## Owned creature state

Each creature in the roster also has fullness, happiness and trust (0 to 100), an age, a pen, a
name, and its ancestry (who its ancestors are, so relatedness can be worked out). A newly caught
creature starts at 80 fullness, 60 happiness, 50 trust; a newborn at 70, 70, 60.

## Open questions

- Wild size and temperament are fixed per archetype (aquatic is never small, crystalline never
  large). Breeding across archetypes is the only way past that: a child takes its body and
  archetype from one parent and its size and temperament from either, so a crystalline-bodied
  child of an aquatic parent can be large. Is that a hidden goal worth showing players, or a
  loophole?
- A creature's look (genes, palette) has no effect on value. Could "show quality" (a striking
  pattern, a rare colour) be worth something? The roadmap lists a photo premium as an owner's
  call.
- The map rarity bonus lifts a founder's rarity after its parts are rolled, so an expedition
  legendary can have the part budget of an uncommon one.
