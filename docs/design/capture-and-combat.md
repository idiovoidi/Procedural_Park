# Catching by hand

Winning a creature's trust still works as it always did
([expeditions-and-capture.md](expeditions-and-capture.md)). This page is the quicker, riskier way:
a crate you aim and throw, and wild creatures that have an opinion about it.

Code: `src/systems/encounter/` (the rules, no graphics), `src/game/encounter/` (crate, flight,
board and effects, downloaded after the start), `CaptureManager` (roster, pens, coins). Numbers:
`src/core/constants/encounter-config.ts`.

## The crate

`Y` takes a crate in hand, a click or `Y` again throws it, a right-click puts it away. (If a
creature that trusts you stands within 10 m, `Y` still lets it walk in.) A dotted line shows the
flight, and a ring round the crosshair shows the chance it holds.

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
hasn't noticed you, +20% while it is out of breath after a charge, +20% while it lies worn out.

Then multiplied: by rarity (x1, 0.85, 0.68, 0.5, 0.36 from common to legendary), by temperament
(curious x1.1, playful x1.05, shy x0.95, territorial x0.88, aggressive x0.8), and x0.85 for each
crate it has just broken out of. It never goes above 95%, except that a creature at full trust is
certain.

The roll comes from the creature's seed and how many crates it has been in, so friends with the
same creature and the same chance see the same result.

## What wild creatures do

Nothing changes until a crate is in your hand. Then creatures nearby notice you if you walk into
their sight (12 to 17 m), or from behind if you run or come very close. A creature that trusts you
doesn't mind.

| Temperament | Once it has noticed |
|---|---|
| Shy | runs after a moment |
| Curious | stays and watches |
| Playful | skips aside when you come near |
| Aggressive, territorial | crouches with a red "!", then charges |

- **A charge** goes nearly straight. Step aside and it runs past, out of breath for 2.6 seconds:
  a good time to throw. Stand there and it shoves you back and knocks the crate from your hands.
  Nothing else: the player has no health and can't be harmed.
- **Three crates broken** and it is spooked for a minute: it runs on sight, and the chance is a
  quarter.
- **Strength** comes from the same body traits as in the [arena](arena.md). At nothing left the
  creature lies down for 20 seconds, then gets up with a third of it back. It is never killed.
  Left alone for 10 seconds, it recovers 3% a second.

Moods and strength are not saved: a reload starts every wild creature fresh.
