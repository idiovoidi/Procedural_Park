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
  a den, the old walk back into one, hunters chase, patrols go their rounds and travellers pass on foot.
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
4. A full camp sends three explorers to a free site nearby, up to 30 in all. When a place no longer
   suits a camp, a group of them **migrates** to another region, and the new place starts working on
   them. The ones who stayed and the ones who left grow apart until they are two kinds.

If hardly anyone is left, newcomers wander in from beyond the map, so the land never stays empty.

## Patrols

Every camp sends some of its grown members out to look round. They only know the country they have
seen, and nobody migrates to a place no patrol has been.

| Temperament | How far it scouts | Near the player: how far out, how many | Meeting a stranger |
| --- | --- | --- | --- |
| Shy | 2 camp sites | 9 to 14 m, 3 | turns for home |
| Playful | 3 | 12 to 22 m, 3 | comes for a closer look |
| Territorial | 3 | 13 to 20 m, 4 | stands its ground |
| Curious | 4 | 16 to 30 m, 2 | comes for a closer look |
| Aggressive | 5 | 22 to 38 m, 3 | stands its ground |

- Kinds with very big eyes go round at night, all others by day.
- Near you they walk it: in file from stop to stop, looking about, and home again. A stranger is another
  kind, or you.
- Far away only the result counts: a place scouted, hunters met (the camp takes fright), or one lost.

## Migration

Every 4 seasons a camp of 3 or more asks whether it would live better elsewhere, among the free sites
its patrols know. A camp that sent a group out waits 24 seasons.

| Reason | When |
| --- | --- |
| Crowded | no free site left close to home |
| Hungry | not enough to eat at home |
| Suited | their bodies fit another region better |
| Danger | hunters, or a player who kills there: fear builds up, fades, and in the end they all consider leaving |

1. Three to six set off, from camp site to camp site, one stretch each season.
2. Every stretch costs lives: a little always, more in country that doesn't suit them, more past
   hunters. A group of one doesn't make it.
3. They settle if the place is still free, move in with their own kind, look further, or turn back.

- **On the ground** they walk in file with the young in the middle, along a real way that keeps to dry
  land. Faint paths show the ways used in the last 90 seasons. `E` near a herd says why it is moving.
- **On the board** the map draws each journey as an arrow, or a cross where it failed, at the season
  you have wound back to. The list says who, from where to where, when, why and how many arrived.
- **On arrival** the card names the latest move.
- A camp that is left stays on record until someone settles there again, with who lived there, how big
  it was and since when.

## Builders

A little more than half the kinds build their own homes. Nobody hands out crafts: what a kind builds follows from its
body, the region it began in and a talent that runs in its family. Hunters never build, nor does a body
with nothing to hold a stick with. Code: `src/systems/nests/` (who builds, what, and how far along it is:
numbers only), `src/rendering/world/nests/` (the shapes), `src/game/kinlands/homes.ts` and `builders.ts`
(standing them up, and the building you see). Numbers: `EVOLUTION.HOMES`, `HOMES` and `BUILDING`.

| Craft | Who takes to it | What they put up |
| --- | --- | --- |
| Weavers | small and light, with hands or a beak | woven nests: bowls, balls and flasks, hung from the boughs of real trees where some stand near |
| Diggers | short strong legs, low bodies | burrows under a heap of earth and turf |
| Masons | many legs | mud spires with side towers and vents |
| Lodge builders | big and heavy with a tail | stick lodges sealed with mud |
| Stone stackers | strong, in stony country | stone dens stacked dry, some with a tower |
| House builders | clever, with hands | huts with posts, walls, a roof and a window |

- **Every home is its own.** A seed decides each one, so no two are alike. The shape also follows the
  kind's body (how big, tall, twisted, tidy, how much of its own colour), so you can tell whose work it
  is, and it drifts as the kind evolves. Materials come from the region.
- **Built from pieces.** A home is a list of twigs, stones or loads of mud in the order they go on.
  Growing draws more of the list, wear takes the loose ones off again.
- **Over time.** Begun, a home (a few seasons for a full camp), then extended while they eat well.
  Weather wears it, builders mend it. A home nobody looks after falls in after about 50 seasons, so an
  empty camp stays as a ruin for a while. Whoever settles there next moves in, and clears old wrecks away.
- **What it is worth.** A roof keeps off a fifth of what doesn't suit them and hides the young from
  hunters, and they are slower to leave. Building costs food. Together that comes out even: builders make
  up 60% of all creatures with these effects and 60% without.
- **In sight of the player** a free grown one walks out, picks something up, carries it home in its
  mouth and puts the next piece on. Up to four at a time in a camp; the rest go on feeding and resting. It
  is one line in the list of jobs in `herd.ts`, so other jobs can stand beside it.
- **Out of sight** only the result counts. What the season's sum has added and nobody was seen building
  appears a piece at a time.
- **Drawing.** Full homes within 34 m, one light mesh for each camp beyond. A village in view adds 9 to
  14 draws. Shapes are worked out a few milliseconds a frame.
- **Kept clear.** Homes and nesting trees stay off three spots beside a camp's way in (`KEEP_CLEAR`), for
  what a whole camp may put up together later.
- **Room for more.** Each home keeps who began it (`maker`), unused so far. `craftOf` and `designNest`
  take any body, so a pet in the player's own park could build one day.

## What the player sees

- **Camps.** Every camp is built the region's way (snow domes, straw huts, stilt houses, mossy
  lodges) or by its own builders, flies its kind's colour and opens toward the way in. More dens mean more creatures.
  Trodden paths join camps of one family.
- **Arrival.** A card says how many seasons went by and the three things that matter most.
- **Story stones.** `E` at the stone in any camp opens the board: a map that can be wound back to the
  beginning and played forward, the first ancestor beside how the kind looks now, what changed and
  why, what they build and how that is going, and the line in between.

- **Sound.** One piece of music for the whole land, on wood and hand drum. Birds, frogs, crickets and
  wind change with the region you stand in.

## What the player can do

- **Feed** one: besides trust, it is well fed for 4 seasons and raises more young. Keep feeding the
  odd one out and you steer where a line goes.
- **Crate** one: it leaves its camp for good. A camp of 3 or fewer won't give anyone up.
- **Scare** them, once something can hurt a wild creature: `KinlandsManager.onHurt(creature, died)`
  tells the camp. After a few deaths they leave.
- Evolved creatures sell for **less** than founders from any other map (on average 40 to 90 coins,
  against 105 in Greenwood and 186 in the Cinderlands), so there is nothing to farm. They are worth
  having for the codex, contracts and breeding.

## Does it hold up?

Twelve worlds, 900 seasons each (7.5 hours of play):

| | Lowest | Highest |
| --- | --- | --- |
| Creatures | 27 | 265 |
| Kinds alive at once | 2 | 21 |
| Share that hunts, on average | 3% | 15% |
| Share that builds, on average | 31% | 88% |
| Homes standing, on average | 51 | 118 |
| Migrations | 33 | 114 |
| Migrations nobody came back from | 8% | 18% |
| Travellers who arrive | 61% | 67% |

`evolution.test.ts` keeps guard on this: nobody takes over, regions pull bodies apart, saves carry on
exactly, and a long absence is cheap.

## Saves and friends

- The world adds up to 80 kB to a save, and only once it has been opened. Older saves open as before, and
  builders in them have finished homes from the start.
- Friends visit your park, not your Kinlands. Creatures you crated there show up in your pens like
  any other.

## Open questions

- Should friends be able to compare worlds, or send a pair of creatures into each other's?
- A line you have cared for can still die out. Is a keepsake enough (the codex has it), or should a
  camp be something you can protect?
