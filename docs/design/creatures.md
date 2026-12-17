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

## Body outlines

The torso shape sets a creature's outline, and the other parts attach to it. Seven of the eight
shapes are joined primitives (sphere, ellipsoid, capsule, box, crystal, a cloud of puffs, a chain
of segments). The eighth, **sculpted**, is one seamless skin built from a signed distance field:
a chest, hips, a belly and sometimes a hump, each an ellipsoid, melted together with a smooth
union and meshed once when the creature is built (`sdf.ts` and `buildSculptedGeometry` in
`src/rendering/models/creature/`). Four rolls from the creature's body stream give each one its
own outline:

| Roll | Range | Looks like |
|---|---|---|
| Chest weight | 0.78 to 1.25 | barrel-chested (high) or narrow-shouldered (low) |
| Hip weight | 0.78 to 1.25 | pear-shaped (high) or tucked (low) |
| Belly sag | 0 to 1 | flat underline to a pot belly |
| Hump | 35% have one, somewhere from shoulders to rump | hunched, camel-like |

Sculpted bodies turn up on quadrupeds, bipeds, hexapods and winged bipeds, about 15% of wild
creatures. The torso is part of the species, so a sculpted creature is a different species from
a capsule one of the same plan; inside a sculpted species the four rolls (and the shape genes)
make each individual's outline different, which the primitive torsos can't do.

**Neck.** A sculpted creature with a head also grows a neck as part of the same skin (`neck.ts`):
a tapered tube from the top of the chest up into the skull, and a throat that flares it into the
underside of the head, melted into the body with its own smooth union. The skull stays its own
object (it carries the eyes, mouth and ornaments) and covers the end of the neck, so the head
reads as growing out of the body instead of resting on it. One extra roll from the body stream
sets the neck's thickness (0.8 to 1.2). Where the head sits low against the chest, the neck only
fills the crease under it; on bipeds and tall-necked body types it shows as a real neck.

The body is sampled and measured on its own grid first, exactly as a neckless body would be, and
the grid then grows by whole cells to take the neck, reusing every sample it already has. So the
neck never moves the body's box: legs, wings, tails, ornaments and the head itself sit where they
did before necks existed, and the skin behind the shoulders is unchanged (`neck.test.ts`,
`torso.test.ts`). Headless sculpted creatures build exactly as before.

The skin the skull covers (the neck's end and the top of the throat) is cut away after meshing,
leaving its open edge inside the skull where nobody can see it (`trimHidden` in `sdf.ts`, at 92%
of the skull's radii). That was about a third of the triangles of a necked body.

Cost: about 2,000 triangles (up to about 3,500 for a long neck on a big head) and about
5 to 6 ms of meshing per sculpted creature, once, when it is spawned. The neck adds about 2.5 ms, and a
faster mesher (same output) took about 1 ms off the body, so a necked body costs about what a
neckless one did before. Nothing is recomputed per frame, and the skin uses the same material and
pattern texture as the other torsos (patterns wrap around the length of the body, with the seam
under the belly; the neck carries the body's pattern up to the head).

### SDF and shell techniques: findings (2026-12-17)

"SDF shells" covers two separate techniques, and only one fits this game today.

- **SDF bodies (built).** Describe the body as distances to simple shapes, blend them with a
  smooth union, and mesh the result. It gives organic, seamless outlines and endless variety from
  a few numbers. Raymarching the field in a shader every frame (the demo-scene way) is far too
  costly for a park of dozens of creatures and doesn't cast shadows or take the pattern textures,
  so the field is meshed once on the CPU instead (surface nets on a 26-cell grid).
- **Shell fur (trial, off by default).** Draw the body several more times, each copy pushed out
  a little along its normals, with a noise pattern that cuts away more of each layer, so the
  stack reads as fur or moss. It looks good up close but adds overdraw and triangles per furry
  creature, and the cut-out layers don't mix with see-through (ghostly, crystal) bodies.

**Recommended path:** the neck now melts into the sculpted field (see Neck above; the head stays
its own object, so only the join blends). Keep shell fur behind its setting until the frame time
is checked on a mid-range laptop.

### Shell fur trial

Settings has a **Shell fur (trial)** checkbox, off by default and saved with the other display
settings (`pp.display-settings`, `shellFur`). It takes effect on the next frame; nothing is
respawned. The code is `src/rendering/models/creature/shell-fur.ts`, tuning in
`GAME_CONFIG.SHELL_FUR`.

| | |
|---|---|
| Who grows it | Creatures with fur tufts and a soft, opaque body: sculpted, sphere, ellipsoid or capsule torso, not ethereal or crystalline. Fur only rolls on terrestrial creatures, so this is about 3.4% of wild creatures (about 2 of the park's 60). |
| Shells | 8 within 12 m of the camera, 4 from 12 to 22 m (spread over the whole length, so the fur thins rather than shortens), none past 22 m |
| Look | Fur length 10% of the body's radius (measured from the body alone, so a neck doesn't make it longer), 24 strand cells per radius, roots darkened to 60%; colour and pattern come from the body's own texture. Fur keeps the same length and strand size all over a stretched (oval) body, and none grows from skin inside the skull, so it doesn't poke through the face |
| Draw cost | One extra draw call per furry creature in range: all shells are one instanced mesh reusing the body's vertex buffers. Triangles: shells x body (about 1,500 for a sphere or ellipsoid, 550 for a capsule, about 2,000 for a sculpted body, up to about 3,500 with a long neck), so 4,000 to 16,000 per creature up close (up to about 28,000 for a long-necked sculpted body). No shadows from the shells. |
| CPU cost | Nothing while off. When first needed, one small geometry and material per creature (no meshing); after that, one distance check per creature per frame. |
| Not yet measured | Frame time and fill rate on a real graphics card: the cloud workspace has no GPU, so the trial is off until it has been looked at. |

Built on first use: a furry creature only gets its shell mesh the first time it comes within
22 m with the setting on, so turning the setting off again just hides the shells.
Hand-test steps: `docs/playtest/shell-fur.md`.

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

- Sculpted bodies are only on four plans. Swimmers (a fish or seal outline) and floaters (a
  jellyfish bell) could get sculpted versions of their own; is the extra variety worth the
  meshing time, and should older wild maps keep their current look?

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
