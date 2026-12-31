# Game design: how the game works today

These docs describe Procedural Park **as the code builds it now**, one system per page, with the
numbers taken from `src/core/constants/game-config.ts` and the system code. The original plan,
written before most of this existed, is [../GDD.md](../GDD.md); where the two differ, the code
and these pages are the truth, and the GDD is the intent.

Conventions used on every page:

- **Numbers** come from the code and are linked to where they live. Times are in game time: the
  economy runs on a 1-second tick, so "1 cycle" is 60 ticks, about one real minute at normal speed.
- **Idea:** marks something that is not in the game. Everything else is a feature that exists.
- Each page ends with **Open questions**: gaps or tensions noticed while writing it. They are
  collected, ranked, in [open-questions.md](open-questions.md).

## Pages

| Page | What it covers |
|---|---|
| [overview.md](overview.md) | The pitch, pillars, core loop, how a session goes, and how the systems connect |
| [world.md](world.md) | How the land, plants, water, light and buildings look and are drawn |
| [people.md](people.md) | The shopkeeper, and the figure and movements people are made from |
| [employees.md](employees.md) | Keepers, groomers and vets: jobs, pay, levels, and what they do in the park |
| [creatures.md](creatures.md) | The genome: archetypes, body plans, size, temperament, rarity, species, needs |
| [breeding.md](breeding.md) | Pairing rules, inheritance, mutation, the rarity ratchet, inbreeding, the assistant |
| [care-and-food.md](care-and-food.md) | Foods, hunger, happiness, troughs, hoppers and farms |
| [pens-and-building.md](pens-and-building.md) | The build grid, pens, pen quality, every build piece, materials and land |
| [economy.md](economy.md) | Output, resources, the market, creature prices, contracts, silos and auto-sell |
| [progression.md](progression.md) | Park tiers, map unlocks, the codex and what a player works toward |
| [expeditions-and-capture.md](expeditions-and-capture.md) | Maps, wild founders, trust, bait, crates and night-only founders |
| [capture-and-combat.md](capture-and-combat.md) | Crate, net and sleep darts, fighting beside your own creature, how wild ones react, and what comes next |
| [kinlands.md](kinlands.md) | The map whose creatures evolve by themselves: seasons, regions, camps, story stones |
| [photos-and-codex.md](photos-and-codex.md) | Photo scoring and rewards, studying species, the codex |
| [weapons.md](weapons.md) | Spear, bow, thumper and spark rifle: how each handles, what a hit takes, and how a wild creature can die |
| [arena.md](arena.md) | Combat stats from the genome, the auto-battle and the ladder |
| [online-play.md](online-play.md) | Peer-to-peer play: connecting, trades, visits, shared codex, joint breeding, duels |
| [controls-and-ui.md](controls-and-ui.md) | Keys, gamepad, touch, the tool belt, the HUD and the ride |
| [open-questions.md](open-questions.md) | The design gaps from every page, ranked |
| [tech_stack.md](tech_stack.md) | The libraries and tools the game is built with |

## How the systems connect

```mermaid
flowchart LR
    W[Wild founders<br/>hub + 3 maps] -->|feed, bait, crate| R[Roster]
    R -->|house| P[Pens]
    P -->|quality| H[Happiness]
    F[Food: store, farms] -->|troughs| H
    H --> O[Output per minute]
    O -->|bins| I[Resources]
    I -->|market, auto-sell| C[Coins]
    I -->|materials| B[Build]
    C --> B
    C --> F
    R -->|den| BR[Breeding]
    BR --> R
    R -->|deliver| K[Contracts]
    K --> C
    R --> T[Park tier]
    C --> T
    R -->|team| A[Arena]
    A --> C
```

Related docs outside this folder: [../BALANCE.md](../BALANCE.md) (the balance bot and its
findings), [../CREATURES.md](../CREATURES.md) (creature variety measures),
[../FOOD-SYSTEM.md](../FOOD-SYSTEM.md) (feeding in detail), [../ROADMAP.md](../ROADMAP.md) (what
is next).
