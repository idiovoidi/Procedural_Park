# Arena

An optional auto-battler: pick three creatures and watch them fight a seeded team. Nothing in the
rest of the game needs it, and nobody gets hurt: a creature that "falls" only drops out of that
fight. Code: `src/systems/arena/`. Numbers: `GAME_CONFIG.ECONOMY.ARENA`. Opened from the Arena
slot on the tool belt.

## Stats come from the genome

There are no combat stats to train. Everything comes from the same traits that matter for the
economy, so the best fighter is rarely the best earner.

| Stat | From |
|---|---|
| HP | 60 x size x (1 + girth x 0.3) x (1 + rarity x 0.5) |
| Damage per hit | 8 x (0.8 + size x 0.2) x (1 + rarity x 0.5) |
| Hits per action | 1, plus 1 per 4 limbs, up to 3 |
| Speed (who acts first) | smaller is faster; +2 per wing pair, +1 with a tail |
| Horns | first hit does +50% |
| Spines | reflect 20% of damage taken |
| Scales | take 15% less damage |
| Wings | 20% dodge |
| Tail | each hit splashes 35% onto the next enemy |

Temperament leans: aggressive +15% damage, shy +15% dodge, territorial +10% HP, curious +10%
speed, playful 15% chance of a x1.5 crit.

**Archetype wheel:** terrestrial, aerial, aquatic, ethereal, crystalline, in a circle. Each beats
the next two (x1.25 damage) and loses to the previous two (x0.8).

## The fight

Teams of 3. Each round, every living creature acts from fastest to slowest and hits the first
living enemy. At most 40 rounds. All chance (dodges, crits) comes from one seeded generator, so
the same teams and seed give the same fight on every machine.

## The ladder

8 rungs of fixed opponent teams, each tougher than the last. Beating a rung opens the next.

| | Coins |
|---|---|
| First win on rung n | 40 + 25 x (n - 1): 40 on rung 1 up to 215 on rung 8 |
| Any repeat win | 4 |

Clearing the whole ladder pays about 1,020 coins in total, so it can't be farmed.

## Friend duels

Online, one friend sends a team and the other answers with theirs; both run the same seeded
battle and see the same result. No coins change hands ([online-play.md](online-play.md)).

## Out in the wild

Fights beside you use the same stats, damage and matchups (`strikeDamage`), in real time:
[capture-and-combat.md](capture-and-combat.md).

## Open questions

- About 1,020 coins in total is small next to a mid-game park. Is the arena meant to pay at all,
  or should its reward be something money can't buy (a codex stamp, a rare founder, a cosmetic)?
- With no stats to train, the only way to get better is to breed for combat traits, which work
  against output. That is a nice tension, but the game never says so; a "best fighter" hint in
  the breeding preview would show it.
- Once the ladder is cleared there is nothing left but friend duels.
