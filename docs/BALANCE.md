# Economy balance

A bot (`src/systems/balance/bot.ts`) plays the real systems (no WebGL) for simulated hours and
`balance.test.ts` guards the shape of the curve. Run the printed report with `npm run balance`;
explore market settings with `BALANCE_SWEEP=1 npx vitest run src/systems/balance/sweep.test.ts`.

## Findings (T17)

1. **Starting-coins trap.** A pen (~93) plus a crate (25) cost more than the 100 starting coins.
   Feeding rewards from the first capture attempts bridge the gap; the opening test guards it.
2. **Original market broke even.** Linear demand recovery (3 units/min) made food cost about equal
   to sales. Recovery is now proportional (`DEMAND_RECOVERY_RATE`), drop per unit sold is
   `DEMAND_DROP_PER_UNIT`.
3. **Per-archetype prices were uneven** (crystalline lost money). Base prices now give every
   archetype about 1.85-1.9x its food cost at full demand.
4. **A single legendary dominated** (x7 output). Rarity `outputMultiplier` is now 1 / 1.3 / 1.7 / 2.3 / 3.
5. **Healthy region:** `drop / rate` <= ~0.7; at >= ~1.5 the market stalls. Chosen 0.005 / 0.008.
   The sweep is noisy (bot decisions shift), but every cell with ratio <= 0.8 grows.
6. **No runaway:** growth is roughly linear, 0% starvation, ~1% waste.
7. **Sink shortage:** water, ground painting, land and automation are not buildable yet, so coins
   pile up late. Expected until M2.

## Breeding economics

Offspring rarity used to be the parents' average (+-0.05), so breeding could never beat the best
parent and a breeding bot ended *behind* a non-breeding one (~93k vs ~122k net worth @240 min).

**Rarity ratchet (decided with the owner, with contracts to follow):** when both parents are at
least `BREEDING.RARITY_LIFT_MIN_PARENT` (0.3), the child gets `BREEDING.RARITY_LIFT` (+0.03) on top
of the average. In the sim, bred creatures average ~0.88 rarity vs ~0.77 for founders, reaching
generation 5 (guarded by a test). The bot still nets less than a non-breeding bot (~100k vs ~122k)
because it captured a near-max legendary early, so there is no headroom to climb; den fees and
extra mouths are not repaid. The payoff for breeding must therefore also come from
**contracts that pay for specific traits (M2, T19)**, planned next.

## Contracts (T19a)

The Contract Board posts four seeded requests (archetype, size, minimum rarity tier, optional
parts) built from a real template creature, so each is satisfiable. A contract pays the template's
market value x `CONTRACTS.REWARD_SCALE` x (1.15 + 0.35 per requirement).

`REWARD_SCALE` is 8 because a creature is worth far more as a producer than at market: at scale 1-3
a bot that gave up a producer to deliver a contract ended *behind* a plain production bot. Sweep
(net worth @240 min; the bot delivers everything except its two rarest adults; a plain production
bot reaches ~122k):

| scale | contracts + breeding | contracts, no breeding |
|---|---|---|
| 1 | 94k | 65k |
| 3 | 109k | 73k |
| 6 | 132k | 85k |
| 10 | 162k | 100k |

At 8 the breeding line beats plain production by ~20% without running away, and breeding on its
own (no contracts) is clearly the worse path, which is the point: contracts are the bridge between
breeding and income. A guard-rail test asserts both bounds (1.05x to 3x).

## Silos and the auto-sell valve (T19d)

Without a silo the player holds at most `INVENTORY_BASE_CAPACITY` (150) of each resource; each
silo adds `SILO_CAPACITY` (500) of every resource, park-wide. A bin that cannot unload into a full
inventory simply keeps its output, which is the soft pressure to build silos or to sell.

An auto-sell valve sells each resource every production cycle while its price is at or above the
player's floor (default 70% of base, adjustable 30-100% in the Market panel). A high floor waits
for good prices and fills the silos; a low floor sells everything immediately. The balance sim is
unchanged: its bot already sells every minute and never reaches the base cap.

## Food farms (T19e)

A farm (150 coins) grows 1.5 servings per feeding cycle of the cheap staple (berry or fish) its
pen's residents digest best; meat, crystal and energy stay store-bought. One farm roughly covers
one small creature (a berry serving costs 10, so a farm saves ~15 coins/min and pays back in about
10 minutes); a crowded pen needs several farms, each taking a cell, so food is a layout decision
and not a free lunch. The sim bot still buys food, so the guard-rail margins are unchanged;
T19f adds a hands-off bot that relies on farms, hoppers, collectors and valves.

## Hands-off park (T19f)

`handsoff.test.ts` builds one pen with every M2 facility (trough, hopper, bin, auto-collector, three
farms, valve, silo), stocks it once and does nothing for 90 simulated minutes: nobody starves, no
food is bought, the valve sells the output, waste stays under 10%, and an 8-hour offline catch-up
keeps earning. A control run without farms starves, so the test proves the farms matter.
`tests/e2e/hands-off.spec.ts` does the same in the real game for 30 minutes.

## Expeditions (T20)

Founders per map (40 each; the hub has 60): Greenwood is the gentle map (mostly terrestrial,
3 legendary), Saltmarsh leans aquatic/ethereal (unlock 600 coins, 4 species) and Glimmer Caves is
the legendary hunt (10 legendary founders, unlock 2500 coins, 8 species), but its best founders
are elusive (night only). Maps matter because contracts ask for specific archetypes: aquatic
founders only really come from Saltmarsh. Pressure is deliberately soft: three crates per trip,
founders are skittish (trust drains 0.25/s untended; a feeding every 5 s outpaces it), and nothing
ever harms the player. The ranch keeps running on the economy clock while away.

## Park tiers (2026-12-13)

Thresholds in `GAME_CONFIG.PARK_TIERS`: net worth (coins plus what the creatures would sell for),
species owned and pens built. Every threshold of a tier must be met; a tier is never lost.

| Tier | Net worth | Species | Pens | Bot reaches it (minute, 12 seeds) |
|---|---|---|---|---|
| Keeper | 1,500 | 4 | 2 | 6 to 10 |
| Curator | 12,000 | 15 | 4 | 9 to 17 |
| Director | 50,000 | 35 | 6 | 19 to 66 |
| Legend | 110,000 | 60 | 9 | 79 to 166, not reached in 240 on 1 seed |

The bot plays far faster than a person, so a player should take several times longer.
`src/systems/progression/pace.test.ts` keeps this pace on the five guard-rail seeds.

## Seed spread (2026-12-13)

The guard rails in `balance.test.ts` run one bot game on the game's world seed (1337). The seed
picks the wild founders, breeding rolls and contracts, so `createBalanceWorld(seed)` and
`runSim({ seed })` now take one, and `BALANCE_SEEDS=1 npx vitest run
src/systems/balance/seeds.test.ts` prints the guard-rail measures for 12 seeds:

```
seed  | breeding/hands-off | margin | drip growth 60->240 | drip margin | climb
1337  |               1.20 |   0.61 |                2.08 |        0.41 |  0.39
   1  |               1.38 |   0.55 |                0.34 |        0.06 |  0.48
   2  |               1.38 |   0.33 |                0.23 |        0.08 |  0.20
   3  |               1.95 |   0.49 |                1.41 |        0.27 |  0.04
   4  |               0.95 |   0.29 |                0.09 |        0.01 |  0.89
   5  |               1.61 |   0.56 |                1.48 |        0.20 |  0.98
   6  |               1.72 |   0.56 |                6.57 |        0.36 | -0.10
   7  |               1.94 |   0.59 |                1.26 |        0.22 |  0.97
   8  |               0.84 |   0.25 |                1.81 |        0.42 | -0.24
   9  |               1.03 |   0.48 |                0.09 |        0.02 | -0.12
  10  |               1.05 |   0.46 |                0.26 |        0.04 |  0.71
  11  |               1.30 |   0.27 |                0.03 |        0.01 |  0.06
```

What it shows:

- **The default seed is a lucky one.** The guard rails pass on 1337, but `does not depend on how
  the bot sells` (drip growth above 1.05) fails on 6 of the 12 seeds, `contracts make breeding
  worth it` (above 1.05) on 3, and `breeding climbs` on 3. That is why small tuning changes
  (such as the temperament bonus on branch `feat/temperament-output`) flip tests: they move the
  one run from one outcome to another.
- **Holding back sales can bankrupt the bot.** On seed 11 with `drip` selling the bot spent about
  319k on food and sold about 223k of resources; coins fell from 60k at minute 60 to 6 at minute
  240. Food is bought for every creature every cycle, but `drip` stops selling once prices fall
  below 60% of base, so on some seeds income stops while costs carry on.
- **Unconfirmed guess:** seeds whose founders lean on one archetype flood one resource's market,
  so its price stays depressed. Check this before tuning anything.

Breeding/hands-off is the "contracts make breeding worth it" ratio; drip growth is drip net worth
at minute 240 over minute 60; climb is the average rarity of bred creatures minus founders.

### Why some seeds went broke (Balance 2)

The cause was the bot, not the economy. Two mistakes made the measuring stick read low:

- **It paid for food that did not fit.** Restocking bought the servings it wanted and then put
  them in the trough, but a full trough turns food away, so the coins were spent for nothing. On
  seed 4 the bot bought about 255k of food over four hours and only about 156k was ever eaten.
  A player's stocking (`src/systems/care/stocking.ts`) only takes what fits, so the game was fine.
  The bot now buys at most the room left.
- **`drip` let the store overflow.** Holding back sales below 60% of base is sensible, but the
  bot kept holding even with the store full, so new output was thrown away while it kept buying
  food for the creatures making it (seed 4: 23% of output wasted, against 1% when selling
  everything). `drip` now sells down anything above half the store, whatever the price.

No value in `game-config.ts` changed. After the fix, across the same 12 seeds:

```
seed  | breeding/hands-off | margin | drip growth 60->240 | drip margin | climb
1337  |               1.10 |   0.61 |                2.54 |        0.56 |  0.39
   1  |               1.23 |   0.44 |                2.17 |        0.56 |  0.31
   2  |               1.45 |   0.42 |                2.16 |        0.50 |  0.27
   3  |               1.43 |   0.49 |                2.62 |        0.60 |  0.03
   4  |               1.62 |   0.54 |                2.28 |        0.57 |  0.89
   5  |               1.46 |   0.59 |                2.23 |        0.56 |  0.61
   6  |               1.32 |   0.62 |                3.06 |        0.53 | -0.16
   7  |               1.17 |   0.67 |                1.71 |        0.56 |  0.97
   8  |               1.25 |   0.56 |                1.50 |        0.43 | -0.30
   9  |               1.39 |   0.52 |                2.91 |        0.54 |  0.75
  10  |               0.83 |   0.50 |                1.70 |        0.29 |  0.71
  11  |               0.96 |   0.30 |                1.75 |        0.42 |  0.19
```

Drip growth is now above 1.05 on all 12 seeds and breeding/hands-off on 10 of 12. What is
still uneven, for Balance 3 and later items:

- **Breeding is not worth it on seeds 10 and 11**, and **breeding climbs** is negative on seeds
  6 and 8. Judge these on a median of several seeds rather than one run.
- **Creatures eat the food they like best, not the cheapest.** In a pen that mixes crystal and
  ethereal creatures, the ethereal ones eat crystal (50 coins, about 70% efficiency) instead of
  berries (10 coins, about 35%), roughly doubling their food bill; and a crystal creature whose
  crystal has run out eats berries at 9% efficiency, emptying the trough for everyone. This is a
  real rule of the game (`CareSystem.eat`), so a player meets it too. See the roadmap item
  "Fussy eaters".
- **One bin per pen overflows on fibre-heavy seeds.** On seed 10 about a fifth of the output is
  wasted even when selling everything, because several large fibre creatures fill a pen's bin
  inside one collection. Players have auto-collectors and more bins; the bot builds one bin.

## Guard rails across seeds (Balance 3)

`balance.test.ts` now plays every guard rail on five seeds (1337, 1, 2, 3, 4) and judges the
**median**, with a few rules that must hold on **every** seed: the opening never soft-locks, no
seed goes broke (coins left at the end and worth more at minute 240 than at 60, also in the
harsh market and with `drip` selling), nobody starves, food never costs more than sales, and
breeding produces creatures rarer than the founders. One unlucky seed can no longer flip a
rail, and one lucky seed can no longer hide a problem.

The "breeding climbs" measure now counts every creature as it arrives (all bred creatures
against all founders captured) instead of looking at who is left at minute 240. Contracts take
bred creatures and the bot culls poor ones, so the old measure swung from +0.39 to -0.48 on
seed 1337 when one output value moved by 5%; the new one stays between +0.15 and +0.38.

Bands on the five seeds at the time of writing (median, then lowest to highest):

| Measure | Median | Range | Rail |
| --- | --- | --- | --- |
| Net worth growth, minute 60 to 120 | 1.50 | 1.22 to 2.12 | median above 1.05 |
| Net worth growth, minute 120 to 240 | 1.54 | 1.37 to 1.64 | median above 1.05 |
| Net worth growth, minute 60 to 240 | 2.28 | 1.87 to 3.35 | median below 6 |
| Income at 240 over income at 60 | 1.05 | 0.67 to 1.24 | median below 6 |
| Margin over food | 0.49 | 0.42 to 0.61 | median 0.08 to 0.75, every seed above 0 |
| Wasted output | 1% | 1% to 2% | median below 15% |
| Starving | 0% | 0% | every seed below 3% |
| Breeding over hands-off | 1.43 | 1.10 to 1.62 | median 1.05 to 3 |
| Drip growth, minute 60 to 240 | 2.28 | 2.16 to 2.62 | median above 1.05, none broke |
| Drip margin | 0.56 | 0.50 to 0.60 | median above 0.08 |

Robustness check: every guard rail still passes with all base output values, or any single
archetype's, moved 5% up or down (12 variations). Run the same check before tuning output.

## Harder contracts by park tier

Contract asks now grow with the park tier (`ECONOMY.CONTRACTS.BY_TIER`). Settler, Keeper and
Curator boards are unchanged. At Director a contract always asks for an uncommon or better
creature and one more trait; at Legend, rare or better and one more trait. Rewards are x1.3 and
x1.5 there, because the bot reaches Curator within about 15 minutes and spends most of a run at
Director or above.

Without the reward lift, harder asks broke the "contracts make breeding worth it" rail: the
breeding bot ended at 0.78 of a hands-off bot (5 guard seeds, 240 min, asks from Curator up).
Measured settings, median breeding over hands-off on the guard seeds:

| Setting | Median |
| --- | --- |
| No scaling | 1.22 |
| More traits and rarity from Curator, no reward lift | 0.78 |
| Rarity only from Curator, x1.5 | 1.12 |
| Chosen: from Director, rewards x1.3 / x1.5 | 1.16 |

Over the 12 seeds (`BALANCE_SEEDS=1`), breeding over hands-off moved from a median of about 1.21
to 1.16, and margin over food from about 0.49 to 0.43. Every rail still passes.

## Employees

Keepers, groomers and vets ([design/employees.md](design/employees.md)) are the coins' way out late in the
game. The bot can hire and train (`staff: true` in its policy): it puts at most a quarter of its spare
coins into one hire or one training. Medians over 8 seeds and 12 simulated hours:

| Measure | Without | With employees |
| --- | --- | --- |
| Profit after food and wages, before hiring and training | 322,000 | 1,169,000 |
| Profit in hour 2, 4, 8 and 12 (thousands) | 22, 27, 17, 13 | 61, 105, 110, 122 |
| Spent on hiring and training in 20 hours | 0 | 1,942,000 |
| Legend reached at minute | 210 | 109 |
| Coins in hand after 12 hours | 273,000 | 79,000 |
| Most starving on any seed | 0.1% | 0.6% |

How steeply training gets dearer decides the late game. Profit in one hour at hours 4, 8, 12 and 20,
median of 6 seeds, in thousands (measured before a last fix to how keepers shop, which moved the
chosen row by up to a tenth):

| Price and practice growth a level, bonus a level | 4 h | 8 h | 12 h | 20 h |
| --- | --- | --- | --- | --- |
| x1.5, x1.25, +5% | 61 | 45 | 38 | 39 |
| x1.25, x1.1, +5% | 75 | 78 | 68 | 79 |
| Chosen: x1.25, x1.1, +8% | 100 | 127 | 126 | 129 |

With the first setting levels stopped coming after a few hours and income sank. With the chosen one it
climbs, then holds: no runaway over 20 hours. `staffed.test.ts` guards it on five seeds over 8 hours.
The rails above still use a bot without employees, so they are unchanged.
