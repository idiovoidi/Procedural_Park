# Overview

## The pitch

You run a park of impossible animals, in first person. Catch a few wild founders, house them in
pens you fence yourself, keep them fed and happy so they produce resources, sell what they make,
and breed them into rarer, stranger and more valuable descendants. Every creature is generated
from a seed, so no two parks hold the same animals.

It runs in the browser (WebGL 2), ships as a static site on GitHub Pages, and has optional
peer-to-peer play with one friend.

## Pillars (from the GDD, still true)

1. **Breeding is the engine.** The best decisions are which two creatures to pair.
2. **Every creature is a small business.** Archetype, size, temperament and rarity change what it
   eats, where it can live, what it makes and what it is worth.
3. **Walk it, don't menu it.** Feeding, building, collecting and catching happen in the world.
4. **Automate the chores, keep the choices.** Hoppers, farms, collectors, valves and staff take
   over the repetition; breeding and layout stay with the player.
5. **Calm, never punishing.** Nothing dies, nothing is lost for good. A neglected creature only
   sulks and produces less.

## Core loop

| Loop | Length | What the player does |
|---|---|---|
| Moment | seconds | walk, feed (`F`), collect (`Q`), photograph (`T`), place a piece (`J`) |
| Cycle | about a minute | every 60 ticks creatures eat from troughs, mood drifts, output lands in bins |
| Session | 30 to 90 min | catch founders, build or grow a pen, breed, deliver a contract, unlock a map |
| Meta | many sessions | climb park tiers, fill the codex, chase rare lines, trade with a friend |

## How a new park starts

- 100 coins and a small food bag (10 berries, 5 meat, 5 fish, 3 crystals, 2 energy).
- No creatures and no pens. The hub holds 60 wild creatures to win over.
- The first steps the balance bot takes, and the game expects: feed a wild creature until it
  trusts you, fence a pen (about 93 coins of fence, trough and bin), buy a crate (25) and crate
  it. Feeding wild creatures pays 5 coins a time (15 if it loved the food), which bridges the
  gap between 100 coins and the cost of a pen plus a crate ([../BALANCE.md](../BALANCE.md),
  finding 1).

## Time

- The economy runs on its own clock (`SimClock`): 1 tick per real second at normal speed, fixed
  steps, independent of frame rate. At most 10 ticks run per frame.
- Feeding and production each happen once per 60-tick cycle.
- The clock keeps running while the player is on an expedition.
- Closing the game and coming back simulates the gap, up to 8 hours (`OFFLINE_CAP_SECONDS`).
  Employees then live off what the park earns ([employees.md](employees.md)).
- The game autosaves every 2 minutes; `F5` / `F9` quick-save and quick-load.

## Where the money comes from and goes

| Comes in | Goes out |
|---|---|
| Selling resources (main income) | Food from the store |
| Contracts (the big payouts for breeders) | Fences, pens, machines, props |
| Selling creatures | Land (each strip dearer than the last) |
| Photos and feeding wild creatures (early game) | Crates, breeding fees, map unlocks |
| Arena ladder (one-off wins) | Staff wages |

Details in [economy.md](economy.md).

## Open questions

- The game started life as a photo-safari ride ("AI Snap"). The train ride, ride speed keys and
  some reward constants (`COMPLETE_RIDE`, `DAILY_LOGIN`) are left from that and do nothing for
  the park. Does the ride earn a role (a guest attraction? a tour that pays?) or go?
- There is no guest or visitor layer. Income is all from production and contracts. The GDD
  left guests as "later"; is that still wanted?
