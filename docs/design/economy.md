# Economy

Creatures turn food into resources; resources become coins and building materials; coins buy
food, pens, land and machines. Code: `src/systems/production/` (output and storage),
`src/systems/market/` (prices, auto-sell), `src/systems/contracts/` (the board),
`src/systems/currency/` (the wallet). Numbers: `GAME_CONFIG.ECONOMY`. How the numbers were
chosen, with the balance bot's results, is in [../BALANCE.md](../BALANCE.md).

## Output

Once a cycle, every owned creature in a closed pen that isn't starving makes:

```
units = base(archetype) x size x rarity output x happiness x age x temperament
```

| Archetype | Resource | Base units a cycle | Base price |
|---|---|---|---|
| terrestrial | fibre | 6 | 3 |
| aerial | down | 5 | 5 |
| aquatic | brine | 5 | 9 |
| ethereal | essence | 3 | 12 |
| crystalline | shards | 3 | 30 |

Multipliers: size x0.5 to x2, rarity x1 to x3, happiness x0.25 to x1.25 (x1 at 75), age x0.25 /
x0.6 / x1, temperament x0.9 to x1.1 (see [creatures.md](creatures.md)).

A medium common adult at 75 happiness earns about 18 coins a minute at full price as fibre, 25
as down, 45 as brine, 36 as essence or 90 as shards. Prices are set so each archetype earns a
similar margin over its own cheapest good food (about 1.85x to 1.9x the food cost).

## Storage

- Output goes to the pen's **collector bins** (100 units each, all resources together). Output
  that doesn't fit, or a pen with no bin, is **wasted**.
- `Q` collects the bin you are looking into (or all bins). An auto-collector does it each cycle.
- The player carries up to **150 of each resource**; each silo adds 500 of every resource. A bin
  that can't unload into a full inventory keeps its output.

## The market (`U`)

Resources sell at base price x **demand**. Demand starts at 1, drops 0.005 for every unit sold,
never goes below 0.25, and each second recovers 0.8% of what it has lost (so a flooded market is
half back in about 90 seconds). Selling a little often pays best, and a park that makes only one
resource floods its own market, which pushes toward a mixed park.

**Auto-sell valve.** With at least one valve built, every cycle each resource is sold for as long
as its price stays at or above the player's floor (default 70% of base, 30% to 100% in steps of
5%). A high floor waits for good prices and fills the silos.

**Selling creatures.** A creature sells for:

```
40 x rarity (x1 to x7) x size (x0.5 to x2) x age (x0.4 / x0.7 / x1) x (1 + 4% per optional part, up to +50%)
```

A medium common adult with no parts is 40 coins; a huge legendary adult with every part is 840.
Creature prices don't move with demand.

## Contracts

The Contract Board (tool belt, Board) has **4 slots** (5 once the park is a Legend). Each contract asks for a creature with 1 to
3 traits (slots ask for 1, 2, 2 and 3): an archetype, a size, a minimum rarity tier, or an
optional part. Every contract is built from a real seeded creature, so it can always be met.

```
reward = market value of the ideal adult x 8 x (1.15 + 0.35 per requirement) x tier multiplier
```

So a two-trait ask for a medium common pays 40 x 8 x 1.85 = 592 coins, about 15 times what the
creature would sell for. The x8 is deliberate: a contract has to beat the output the player
gives up by handing over a producer. Contracts last **2 hours** (7,200 ticks) on the board; a
filled slot posts a new one after 2 minutes.

From the Director tier, every ask has one more trait and the template is at least uncommon (rare
at Legend), with rewards x1.3 and x1.5.

Contracts are what make breeding pay: the balance bot that breeds toward contracts ends about
20% ahead of a bot that only produces; breeding with no contracts ends behind.

## Other income

| Source | Pays | Notes |
|---|---|---|
| Photo (`T`) | 5, 15, 30 or 50 by score | once per wild creature per park day; see [photos-and-codex.md](photos-and-codex.md) |
| Feeding a wild creature | 5, or 15 if it loved the food | per feeding, 5 s cooldown per creature |
| Arena ladder | 40 to 215 for a first win on a rung, 4 a repeat win | about 1,020 coins for all 8 rungs |

These matter in the first minutes and fade after.

## Spending

| Sink | Size |
|---|---|
| Food | the steady cost: 10 to 100 a serving |
| Build pieces | 3 to 150 each ([pens-and-building.md](pens-and-building.md)) |
| Land | 150 x 1.3^n per strip, the long-term sink |
| Breeding fees | 40 to 120 |
| Crates | 25 each |
| Map unlocks | 600 (Keeper tier) and 2,500 (Curator tier) |
| Employees | hiring from 250, 600 and 1,500; wages from 3, 5 and 8 a cycle; training with no top level, the late-game sink ([employees.md](employees.md)) |
| Breeders' assistant | 400 + 5 a cycle (from Director) |

## Guard rails

`src/systems/balance/` runs a bot through the real systems for simulated hours, and the tests
hold the curve in shape across five seeds: nobody goes broke, growth is steady (not runaway),
starving and waste stay low, breeding plus contracts beats plain production by 1.05x to 3x, and
the park tiers arrive at a set pace. `npm run balance` prints the report.

## Open questions

- Every resource has one buyer: the market. "Processors" that turn resources into dearer goods
  are an owner's call on the roadmap.
- Creature prices ignore demand, so selling a line of bred creatures never floods anything.
  Fine now; it may need a cap if breeding gets faster.
- ~~Late game, coins mostly go to land, which ends when the zone is full.~~ Training employees has no
  end. Watch whether it stays interesting once a team is past level 20.
- Contracts pay about 15x a creature's sale price. That is the design (breeding toward asks is
  the main goal), but it makes the market for creatures nearly pointless once contracts flow.
