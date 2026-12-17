# Breeding

Breeding is the engine of the game: the player picks two adults, pays a fee, and after a few
minutes a hatchling joins the roster. Code: `src/systems/breeding/` (rules and the job queue),
`src/systems/creatures/genome/breed.ts` (inheritance), `src/systems/roster/pedigree.ts`
(relatedness). Numbers: `GAME_CONFIG.ECONOMY.BREEDING`.

## Where and how

- Breeding happens at a **breeding den** (60 coins) placed in a pen. Each den runs one egg at a
  time; a pen can have several.
- Press `Z` (or the Breed slot on the tool belt) to open the den panel, pick two creatures, see
  the preview, and start.
- The egg hatches after **5 minutes** (300 ticks), even while the game is closed (up to the
  8-hour catch-up). The hatchling is born in the den's pen if there is room and everyone gets
  along, otherwise in any pen that fits.

## Who can breed

Both parents must:

| Rule | Value |
|---|---|
| be adults | hatchling 10 min + juvenile 30 min after hatching |
| not be starving | fullness above 0 |
| be happy | happiness 50 or more |
| trust you | trust 40 or more |
| be rested | 15 min (900 ticks) after their last litter, longer if inbred |
| be within one size step | medium with small, medium or large |
| be able to share a pen | no aggressive parent; a territorial one only with its own species |

They do **not** need to be the same archetype or species. The den panel lists every reason a
pair can't breed in plain words.

## What it costs

Fee = 40 x (1 + 0.5 x the parents' average rarity tier). Two commons pay 40, two legendaries
120. The fee is the only cost; the parents are kept.

## What the child gets

The child is made by `crossover`, which is seeded, so the same pair and job number always give
the same child.

| Part of the genome | Comes from |
|---|---|
| Archetype, body plan, torso, body type, limbs, head | one parent, whole (so the shape stays coherent) |
| Size, temperament, pattern | either parent |
| Each part group (wings, tails, horns, ears, antennae, spines, fur, scales) | either parent |
| Each shape gene | mostly one parent, pulled up to 25% toward the other, plus a small nudge |
| Colours | one parent's scheme, pulled up to 10% toward the other |
| Rarity | the parents' average, +-0.05, plus the ratchet below |

Then, with a 20% chance, the child **mutates**: genes, rarity and hues jitter a little, and a
part may change style. Of those mutations, 40% instead grow a part or colour neither parent had
(`gainTrait`), such as wings, a tail or horns where the body plan allows.

## The rarity ratchet

When both parents are at least 0.3 rarity, the child gets +0.03 on top of their average. So a
line of good parents climbs slowly toward legendary. Without it, breeding could never beat the
best founder, and a breeding park ended behind a park that never bred
([../BALANCE.md](../BALANCE.md), "Breeding economics").

## Inbreeding

Every creature remembers its ancestors. A child's inbreeding F is half its parents'
relatedness: 0.25 for full siblings or parent and child, 0.125 for half siblings.

- Its happiness can only reach (1 - 1.2 x F) of what its pen deserves: a full-sibling child
  tops out at 70%.
- Its rest between litters grows by F x 4: a full-sibling child rests 30 minutes instead of 15.

This keeps "breed the best two forever" from being free: a player needs fresh blood from
expeditions, friends or other lines.

## The preview

Before starting, the den shows three example children and odds sampled from 200 crossovers:
which body, size and temperament, the rarity range, the chance of each part, and the mutation
chance. If the pair is related it warns how inbred the hatchling would be and suggests
outcrossing. The breeders' assistant uses the same samples, so neither ever promises something
the game won't do.

## Breeders' assistant

Hired in the den panel for one den pen once the park is a Director park: **400 coins**, then **5 coins a minute**. The player sets
a target, either one trait (an archetype, a size, a minimum rarity tier, a part) or an open
contract's whole ask. Every feeding cycle, if a den is free, the assistant breeds the pair of
residents whose 24 sample children come closest to the target. Unpaid, it waits.

## Joint breeding with a friend

Each player brings one parent over the online link; both start an egg in their own den, pay
their own fee and keep their own parent, and get different children of the same two parents.
See [online-play.md](online-play.md).

## Why breed (the payoff)

| Reason | Where |
|---|---|
| Climb rarity (worth up to x7 at market, x3 output) | ratchet above |
| Meet contract asks (pay about 8x a creature's market value) | [economy.md](economy.md) |
| New species for the codex and park tiers | [progression.md](progression.md) |
| Arena teams | [arena.md](arena.md) |

The balance bot shows that breeding alone (without contracts) earns less than plain
production; contracts are what make it pay.

## Open questions

- Any two archetypes can breed. The child keeps one parent's archetype whole, so crossing
  mostly mixes parts, size and temperament. Is cross-archetype breeding a feature to show
  ("hybrids"), or should pairs need the same archetype?
- There is no way to keep a trait for sure: everything is a coin flip between parents. A "lock"
  or selective breeding tool could come later (the GDD's depth list).
- Eggs always hatch; there is no failure, twin or litter size. Fine for the calm pillar, but a
  little flat.
- The inbreeding warning only shows once a pair is picked. Showing relatedness in the list of
  candidates would save trial and error in a big roster.
