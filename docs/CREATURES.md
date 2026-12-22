# How creatures are generated

A wild creature comes from one seed (`generateGenome` in `src/systems/creatures/genome/genome.ts`).
The seed picks, in order: rarity, archetype (the theme: colours, materials, part styles), body plan
(which parts exist and where), size, temperament, body type, torso (one of eight outlines), the seven shape genes, the
palette, the pattern, the head and eyes, limbs, wings, tail, and a budget of optional parts
(horns, ears, antennae, spines, fur, scales) that grows with rarity. Creatures with the same
structure share a species and a species name (`species-name.ts`).

The genome is then grown into a body: a skeleton, flesh over it and one continuous skin. How that
works, and what it costs, is under "How a body is built" in
[design/creatures.md](design/creatures.md).

Breeding (`breed.ts`) keeps one parent's body whole, takes each part group from either parent,
and takes each gene and the colour scheme mostly from one parent, pulled a little toward the
other with a small random nudge (`INHERIT` in `breed.ts`). It sometimes mutates or gains a part
neither parent had.

## Checking variety from code

Variety is measured in code:

```bash
npm run variety
```

prints the spread of 2,000 wild creatures and of bred lines (20 creatures bred for 2, 4 and 8
generations with no new wild blood). `variety.test.ts` keeps guard rails on the parts that are
healthy. `creature-preview.html` (`src/dev/creature-preview.ts`) shows creatures side by side: run
`npm run dev` and open it.

What the measures mean:

- **Sharing a name**: the share of species whose name is also used by a different species.
- **Gene spread**: the standard deviation of the shape genes (girth, length, head, eye, limb,
  tail, wing), each 0 to 1.
- **Pattern contrast**: the contrast ratio between the body colour and the pattern colour
  (1 means the same brightness; below 1.5 a pattern is hard to see).
- **Plain**: a solid colour with no optional parts at all.
- **Colour spread**: the average distance between two creatures' body colours on the colour
  wheel.
- **Kept after N generations**: the last generation's spread divided by the first's. Near 100%
  means bred lines stay as varied as the creatures they came from.

## Findings (2026-12-13, before any changes)

```
Wild creatures (2000)
  archetypes: aquatic 22%, terrestrial 20%, aerial 20%, crystalline 20%, ethereal 18%
  body plans: winged_biped 17%, biped 14%, floater 14%, swimmer 14%, quadruped 13%, cluster 13%, serpent 10%, hexapod 5%
  patterns:   solid 34%, gradient 29%, spots 15%, stripes 13%, tiger 3%, leopard 3%, patches 3%
  sizes:      medium 34%, small 24%, large 22%, tiny 13%, huge 7%
  species: 1684, sharing a name with another species: 26%
  body colour by twelfths of the wheel: 7% 14% 3% 8% 10% 4% 19% 7% 5% 8% 8% 7%
  gene spread: 0.145
  pattern contrast (median): 1.40, faint: 55%
  plain (solid, no optional parts): 4%
Bred lines (20 creatures, no new blood)
  after 2 generations: gene spread kept 64%, colour spread kept 74%, species kept 95%
  after 4 generations: gene spread kept 38%, colour spread kept 44%, species kept 90%
  after 8 generations: gene spread kept 23%, colour spread kept 14%, species kept 85%
```

Weak spots, each a roadmap item ("Creature generation" in `docs/ROADMAP.md`):

1. **Bred lines turn alike.** Every gene and hue of a child is a blend between its parents, so
   each generation pulls toward the average. After 8 generations a line keeps 23% of its shape
   spread and 14% of its colour spread: a breeder's park drifts toward one colour.
2. **Half of all patterns barely show.** The pattern colour is always the same saturation and
   lightness (0.7, 0.4), whatever the body colour, so on mid-dark bodies spots and stripes are
   nearly the same brightness as the skin (median contrast 1.40).
3. **A quarter of species share a name with another.** Each archetype has about 240 name words
   and 3 nouns per body plan, so the codex can show two different species under one name.
4. **Most creatures are solid or gradient (63%).** Tiger, leopard and patches only exist on
   terrestrial creatures; ethereal and crystalline creatures can only be solid or gradient.
5. **Individuals in a species look the same.** Shape genes change body width by only 0.88 to
   1.12 and most genes sit near 0.5, so the 10th and 90th percentile of a species differ by
   about 9% in width.

## After the fixes

**Bred lines keep their looks** (genes and colours from mostly one parent, `INHERIT`):

```
  after 2 generations: gene spread kept 107%, colour spread kept 75%, species kept 100%
  after 4 generations: gene spread kept 103%, colour spread kept 69%, species kept 100%
  after 8 generations: gene spread kept 94%, colour spread kept 45%, species kept 80%
```

Some colour loss is left on purpose: twenty creatures bred only among themselves lose colours
by chance (a colour whose last carrier is not picked is gone), about 40% over 8 generations even
when every child copies a parent exactly. New wild creatures and the "new colour" mutation bring
colours back in play.

**Patterns that show** (`patternColour` in `colour.ts`): the pattern colour is stepped darker or
lighter than the body until the contrast reaches 2.2. Median pattern contrast went from 1.40 to
2.38, and faint patterns from 55% to 0%.

**Fewer shared species names** (`species-name.ts`): 24 first syllables, 6 middles and 16 endings
per archetype (was 8, 4 and 6) and 5 nouns per body plan (was 3). Species sharing a name with
another went from 26% to 3% of 1,684 species; a player meets far fewer species, so clashes are
rare. Every species has a new name, and a saved codex takes the new names when it loads.

**Patterns for every archetype** (`archetype-themes.ts`): aerial creatures can be patchy, aquatic
ones patchy or banded (tiger), ethereal ones spotted or patchy, crystalline ones patchy (facets)
or striped (veins). Solid and gradient together went from 63% to 37% of wild creatures. Some
wild creatures on existing maps now wear a different pattern than before, which makes them a
different species.

**Individuals look different** (`GENE_STRETCH` in `stretch.ts`, used by the torso, limb and wing
builders and the head size): the shape genes stretch parts further. Between the 10th and 90th
percentile of one species, body width now differs by 16% (was 9%), length 18% (was 11%), head
28% (was 22%), limbs 24% (was 15%) and wings 24% (was 17%). Feet still land on the ground,
because the builder places the body from its bounding box.

**Every part slot counts** (`refillEmptyExtras` in `genome.ts`): a creature's optional-part budget
could be spent on ears or spines whose style for its archetype is 'none', growing nothing (ethereal
creatures have no spines, crystalline ones no ears). Such a slot now goes to another part the
creature can grow. Creatures with no optional parts: ethereal 32% to 23%, aquatic 10% to 8%,
crystalline 4% to 1%. The ethereal ones left are headless wisps, which have nothing to grow on.
Only creatures that wasted a slot change.

## Sculpted bodies (2026-12-17)

A new torso shape, **sculpted**, melts a chest, hips, a belly and sometimes a hump into one
seamless skin (signed distance field meshed with surface nets, `sdf.ts`). It replaces part of the
capsule, ellipsoid and sphere share on quadrupeds, bipeds, hexapods and winged bipeds, so about 15%
of wild creatures get it, and each sculpted creature rolls its own chest, hips, belly and hump.
The report now lists torso shares, and a rail keeps all eight outlines in play with none above
30%. Some wild creatures on existing maps now have a sculpted body, which makes them a different
species; owned creatures keep their saved genomes and look the same.

## Sculpted necks (2026-12-17)

Sculpted creatures with a head now grow a neck as part of the same skin: a tapered tube from the
chest into the skull and a throat that flares into the underside of the head (`neck.ts`). The
skull stays its own object and covers the end. The body is measured without the neck, so every
part sits exactly where it did, and owned sculpted creatures keep their body and gain only the
neck. About 5 ms once at spawn, about the same as a neckless body before, because the mesher also
got faster.

## One skin for every creature (2026-12-22)

The joined parts, the sculpted torso and its neck are gone. Every body plan now grows as one
skinned mesh over a skeleton (`src/rendering/models/creature/`). Genomes, species, names and
prices are unchanged; only the drawing is new, so owned creatures keep their identity and are
drawn the new way. The two sections above describe the step before this one.
