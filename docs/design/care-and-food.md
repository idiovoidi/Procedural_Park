# Care and food

Food is the main running cost of the park, and happiness is the main lever on output. Code:
`src/systems/care/` (hunger and mood), `src/systems/food/` (foods and the bag),
`src/systems/staff/StaffSystem.ts` (keepers). Numbers: `GAME_CONFIG.ECONOMY.CARE`. Feeding by
hand, step by step, is in [../FOOD-SYSTEM.md](../FOOD-SYSTEM.md).

## Foods

| Food | Price | Best for | Happiness | Trust |
|---|---|---|---|---|
| Wild berry | 10 | terrestrial (100%) | +10 | +5 |
| Fresh meat | 25 | terrestrial (90%), aerial (80%) | +15 | +10 |
| Fresh fish | 25 | aquatic (100%) | +15 | +10 |
| Energy crystal | 50 | crystalline (100%) | +20 | +15 |
| Pure energy | 100 | ethereal (100%) | +25 | +20 |

Buy them from the shopkeeper at the food store ([people.md](people.md)) or with `O`; the bag is `B`. The full match table is in
[../FOOD-SYSTEM.md](../FOOD-SYSTEM.md). For an owned creature the match is sharpened by rarity
(see [creatures.md](creatures.md#rarity)).

## Hunger

Once a cycle (60 ticks, about a minute):

1. Every owned creature in a closed pen loses **20 fullness**.
2. If its fullness is 85 or less, it eats from the pen's troughs: it needs
   size x 1 serving / diet match (a medium creature on a 50% food eats 2 servings). A full meal
   gives **+25 fullness**; a partial one gives less.
3. A meal also adds happiness (30% of the food's happiness x match) and trust (50% of the
   food's trust x match).

At 0 fullness a creature is **starving**: it stops producing and can't breed. Nothing worse
happens. A creature without a closed pen doesn't eat at all.

## Happiness

Happiness moves **10 points a cycle** toward a target:

- In a closed pen: target = pen quality x 100 (see
  [pens-and-building.md](pens-and-building.md#pen-quality)).
- Inbred: the target is cut by 1.2 x F ([breeding.md](breeding.md#inbreeding)).
- Hungry (fullness under 20): the target is halved.
- No closed pen (unassigned, or the fence has a gap): the target is 30.

Happiness sets output linearly: 0 happiness gives x0.25, 75 gives x1, 100 gives x1.25. It also
gates breeding (50 or more).

## Trust

Owned creatures gain trust from meals and hand-feeding. Trust 40 or more is needed to breed.
Wild creatures gain trust from feeding and bait; see
[expeditions-and-capture.md](expeditions-and-capture.md).

## Getting food into a pen

| Way | Cost | Holds or makes | Notes |
|---|---|---|---|
| Hand-feed (`F`) | one item from the bag | one meal | resident fills up and cheers up; a full one refuses |
| Stock (tool belt) | food from the bag | fills the pen | best-matched food first, troughs then hoppers |
| Trough | 20 coins | 20 servings | creatures eat from troughs |
| Feeder hopper | 45 coins | 80 servings | tops the troughs up every cycle |
| Food farm | 150 coins | grows 1.5 servings a cycle | berry or fish only, the one the residents digest best (needs at least 50% match) |
| Keeper | 250 coins + 3 a cycle | restocks for you | see below |

Meat, crystals and energy can't be farmed, so crystalline and ethereal pens always cost store
money. One farm about feeds one small creature and pays for itself in about 10 minutes
([../BALANCE.md](../BALANCE.md), "Food farms").

## Keepers

A keeper is hired for one pen once the park is a Keeper park: 250 coins, then 3 coins a cycle. Each cycle, if paid, they top up
the troughs (from your bag first, else they buy at the store), empty the bin into your
inventory, and add 2 happiness to each resident. If the wage can't be paid they skip the cycle;
nothing else happens.

A pen with a trough, hopper, farms, auto-collector, bin and an auto-sell valve runs with no
player at all: the hands-off test leaves one alone for 90 simulated minutes and nobody starves
([../BALANCE.md](../BALANCE.md), "Hands-off park").

## Open questions

- In a shared trough a creature eats its favourite food on offer, even when a neighbour needs it
  more, and will eat a 9% match when its favourite runs out. The "Fussy eaters" fix is parked on
  the roadmap until the balance bot stocks food by who eats what.
- Starving has no cost beyond lost output. That fits the calm pillar, but there is little reason
  to check on a park; is a visible mood (sulking animation, sound) enough of a nudge?
- The pen panel doesn't say which resident eats which food, so mixed pens are hard to plan.
