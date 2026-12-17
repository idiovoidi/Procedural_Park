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
