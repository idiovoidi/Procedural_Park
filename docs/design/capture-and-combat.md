# Catching by hand, and fighting

Winning a creature's trust still works as it always did
([expeditions-and-capture.md](expeditions-and-capture.md)). This page is the quicker, riskier way:
one of your own creatures wears the wild one down while you hold it with a net, slow it with sleep
darts and throw the crate at the right moment. The kit and
your creature only wear it out; your own never comes to worse than tired.

Code: `src/systems/encounter/` (the rules, no graphics), `src/game/encounter/` (the kit, the
creature at your side, board, bars and effects, downloaded after the start), `CaptureManager`
(roster, pens, coins). Numbers: `src/core/constants/encounter-config.ts`.

## The kit

`Y` takes the catching kit out and its bar takes the tool belt's place. A click or `Y` uses what is
in hand, a right-click puts it all away. (If a creature that trusts you stands within 10 m, `Y`
still lets it walk in.) A dotted line shows the flight.

| Key | Tool | What it does | Cost |
|---|---|---|---|
| `1` | Crate | catches, see below | 25 coins if it holds, 10 if it bursts |
| `2` | Net | holds a creature 4.5 s, longer for small and tired ones, half as long for huge ones. It can't dodge, hits on it count x1.5, and a crate holds a little better | none, 11 s to gather in (3 s after a miss) |
| `3` | Sleep dart | takes 4 to 8% of its strength (less for bigger ones) and makes it move and strike at x0.6 for 5 s | 4 coins, 2.2 s to load |
| `F` | Your creature | sends it at the wild one in view, or calls it back | none |
| `9` | Swap | brings the next of your six strongest | none |

`Q` or the mouse wheel goes to the next tool. Another tool is one entry in `toolset.ts` (looks, cost,
reload), a flight in `ENCOUNTER.FLIGHT`, and what its hit does in `Encounter.hits`.

## Your creature

Any grown creature you own can come, the strongest first. It leaves its pen, walks beside you, and
goes round to the side of its target so that your throw stays clear. It fights with the same body
traits, damage and archetype matchups as in the [arena](arena.md), in shares that suit a fight in
real time (`FIGHT.PARTNER_SHARE`, `WILD_SHARE`). Speed sets how often it strikes, 1.1 to 2.4 s.

- **Worn out,** it lies down for a moment and goes home. It rests there, 0.8% of its strength a
  second, and comes along again from 35%.
- **It won't attack** a creature that already trusts you.
- **Being hit costs trust:** 60 for a creature's whole strength, so a fight and the gentle way
  don't mix.

How it should feel, held in place by `fight.test.ts`: your best creature alone beats a common wild
one about three times in four and a legendary one less than half the time. With you helping, a
fight takes 9 to 19 s and nearly always goes your way. Darts alone work, but take about half a
minute and 17 darts.

## The crate

On a hit the crate springs open round the creature, big enough for its size. It rocks one to three
times, more the closer it was. Then it latches, or bursts and the creature is out.

| | Coins |
|---|---|
| It holds | 25, the same as crating by trust |
| It bursts | 10 for the repair, and the creature loses 20 trust |
| It misses | nothing, but it takes a second to pick up |

Expeditions still carry three catches a trip.

## The chance

Added up: 10% to start, +55% as its strength runs out, +35% as its trust fills up, +12% while it
hasn't noticed you, +20% while it is out of breath after a charge, +12% while a net holds it, +20% while it lies worn
out.

Then multiplied: by rarity (x1, 0.85, 0.68, 0.5, 0.36 from common to legendary), by temperament
(curious x1.1, playful x1.05, shy x0.95, territorial x0.88, aggressive x0.8), and x0.85 for each
crate it has just broken out of. It never goes above 95%, except that a creature at full trust is
certain.

The roll comes from the creature's seed and how many crates it has been in, so friends with the
same creature and the same chance see the same result.

## What wild creatures do

Nothing changes until the kit is out. Then creatures nearby notice you if you walk into
their sight (12 to 17 m), or from behind if you run or come very close. A creature that trusts you
doesn't mind.

| Temperament | Once it has noticed |
|---|---|
| Shy | runs after a moment |
| Curious | stays and watches |
| Playful | skips aside when you come near |
| Aggressive, territorial | crouches with a red "!", then charges |

- **A charge** goes nearly straight. Step aside and it runs past, out of breath for 2.6 seconds:
  a good time to throw. Stand there and it shoves you back and you fumble for 1.4 seconds.
  Nothing else: the player has no health and can't be harmed.
- **Against your creature** all but the shy ones fight back. The fierce ones still turn and charge
  at you every 7 seconds or so.
- **Three crates broken** and it is spooked for a minute: it runs on sight, and the chance is a
  quarter.
- **Strength** comes from the same body traits as in the [arena](arena.md). At nothing left the
  creature lies down for 20 seconds, then gets up with a third of it back.
  These tools stop there; anything that goes further belongs to the tool that does it.
  Left alone for 10 seconds, it recovers 3% a second.

Moods and strength are not saved: a reload starts every wild creature fresh.

Friends: a crate rolls the same for the same creature, but each of you fights in your own world. A
friend online doesn't see your fight.

## What comes next

This is the foundation. In the order that seems most worth building:

1. **Moves from the body.** Horns charge, spines sting back, wings lift clear, a tail sweeps: one
   special move for each creature on its own key, with a wind-up you can read. The arena stats
   already know these parts.
2. **A reason to keep a fighter.** A bond that grows as you win together, tiredness that is saved,
   and food, shelter or a vet that shortens the rest.
3. **Creatures worth a plan.** One old, strong creature in each world, herds that stand by each
   other, and night ones that hide.
4. **Better kit from the shop.** Heavier nets, padded crates, stronger darts, a whistle.
5. **Together.** A friend's creature beside yours in the same fight.

Still wanting sounds: the throw, the crate springing open, rocking, latching and bursting, the net,
the blowpipe, a hit, a charge, and a short tune for a catch.

## Open questions

- Should being beaten make a caught creature start with less trust and happiness in its pen?
- Should a wild creature that wears yours out take anything (a dropped crate, some bait)?
- Fierce hub creatures can now chase a new player who takes the kit out. Is the hub too lively?
