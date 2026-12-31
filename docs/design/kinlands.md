# The Kinlands: a world whose creatures evolve

One map is alive while you are away. Its creatures camp, breed, hunt, starve and move on, and over
many seasons their bodies change to suit the place they live in. Code: `src/systems/evolution/` (the
simulation, no graphics), `src/game/kinlands/` (what the player sees of it), `KinlandsManager.ts` (the
small part that is always loaded). Numbers: `src/core/constants/evolution-config.ts`.

## Why it is a map of its own

Every other map holds the same 40 founders for everyone, which contracts and friends rely on. In the
Kinlands nothing stays put, so it is a seventh place to go, and the others are as they were. It opens
at **Keeper**, for **1,500 coins and 6 species**.

## Two layers

| | Far away | Near the player |
| --- | --- | --- |
| What exists | a list: 19 small numbers per creature, by camp | real creatures, up to 40, in camps within 74 m |
| When | one step every 30 s ("a season"), wherever the player is | every frame |
| Cost | about half a millisecond a season | the same to draw as Greenwood |
| Away for hours | caught up on return, at most 960 seasons (8 hours) | |

- The far layer decides who is born, dies and moves. The near layer acts it out: the young come out of
  a den, the old walk back into one, hunters chase, explorers set off on foot to their new camp.
- It works the other way too: how well the creatures near you forage counts in their next season.
- Nobody changes shape in view. A new kind begins with the young.
- Camps go up and down one a frame, so a season passing never stutters.
- The same start and the same number of seasons always give the same world, so it can be tested.
  What a player does (feeding, crating) is the only thing that makes two players' worlds differ.

## Five regions, five kinds of body

| Region | What helps there | Ways to make a living |
| --- | --- | --- |
| The Crossing | nothing extreme: this is where newcomers start | grazing, digging for roots |
| Frostback Heights | thick pale coats, heavy round bodies, short legs, small ears | digging for moss, climbing for lichen |
| Sunbrow Plain | long legs, slight sandy bodies, big ears and eyes | following the rains, reaching for treetops, gathering seeds |
| Reedwater Fen | scales, long tails, dark green skin; short legs to wallow or very long ones to wade | wallowing for waterweed, wading for snails |
| Deepshade Wood | dark, marked, leaf-green coats, huge eyes; wings in the branches | the undergrowth, the branches, stripping bark |

- Each way to make a living feeds only so many. A crowd goes hungry, and those who eat something else
  do better. That is what splits one kind into two side by side.
- **Hunters** live on the others, in every region, so they can never outnumber them.
- **Ages** come and go every 30 to 55 minutes: Mild Years, Long Winter, Great Rains, Dry Years, Years
  of Plenty. They shift what helps, and where there is food.

## How a kind changes

1. A child takes after its parents, with a small change in every trait and now and then a leap.
2. Those who suit the place eat better, die less and leave more young.
3. When a whole camp has drifted past what its body plan can show (wings,
   horns, scales, a bigger size), its young are a **new kind**, with its own name in the codex.
4. A full camp sends three explorers to a free site, up to 30 in all. If they reach another region, the
   place starts working on them.

If hardly anyone is left, newcomers wander in from beyond the map, so the land never stays empty.

## What the player sees

- **Camps.** Every camp is built the region's way (snow domes, straw huts, stilt houses, mossy
  lodges), flies its kind's colour and opens toward the way in. More dens mean more creatures.
  Trodden paths join camps of one family.
- **Arrival.** A card says how many seasons went by and the three things that matter most.
- **Story stones.** `E` at the stone in any camp opens the board: a map that can be wound back to the
  beginning and played forward, the first ancestor beside how the kind looks now, what changed and
  why, and the line in between.

- **Sound.** One piece of music for the whole land, on wood and hand drum. Birds, frogs, crickets and
  wind change with the region you stand in.

## What the player can do

- **Feed** one: besides trust, it is well fed for 4 seasons and raises more young. Keep feeding the
  odd one out and you steer where a line goes.
- **Crate** one: it leaves its camp for good. A camp of 3 or fewer won't give anyone up.
- Evolved creatures sell for **less** than founders from any other map (on average 40 to 90 coins,
  against 105 in Greenwood and 186 in the Cinderlands), so there is nothing to farm. They are worth
  having for the codex, contracts and breeding.

## Does it hold up?

Twenty-one worlds, 1,500 seasons each (12.5 hours of play):

| | Lowest | Highest |
| --- | --- | --- |
| Creatures | 21 | 300 |
| Kinds alive at once | 3 | 20 |
| Share that hunts, on average | 2% | 10% |

`evolution.test.ts` keeps guard on this: nobody takes over, regions pull bodies apart, saves carry on
exactly, and a long absence is cheap.

## Saves and friends

- The world adds up to 80 kB to a save, and only once it has been opened. Older saves open as before.
- Friends visit your park, not your Kinlands. Creatures you crated there show up in your pens like
  any other.

## Open questions

- Should friends be able to compare worlds, or send a pair of creatures into each other's?
- A line you have cared for can still die out. Is a keepsake enough (the codex has it), or should a
  camp be something you can protect?
