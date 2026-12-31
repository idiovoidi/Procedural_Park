# Weapons

The player's own part in a fight. The [catching kit](capture-and-combat.md) holds, slows and catches;
a weapon wears a wild creature down, much faster, and can go too far.

Code: `src/systems/weapons/` (how each handles, where shots go, what a hit takes, no graphics),
`src/game/weapons/` (models, hands, sight, rack; downloaded with the encounter after the start),
`src/systems/weapons/arsenal.ts` (what is owned, the only part in the first download). Numbers:
`src/core/constants/weapon-config.ts`.

## The four

| | Use | Good at | The catch |
|---|---|---|---|
| **Spear** (4) | Click thrusts. Hold, then let go: it is thrown | The fierce ones. Thrust as one charges and it runs onto the point: a heavy hit, and it is winded | 3.3 m reach. A thrown spear has to be fetched, or comes back after 12 s |
| **Bow** (5) | Hold to draw, let go to shoot | Creatures that haven't noticed you, from far off. Nobody hears it | Ten arrows. Walk over them to pick them up; a new one is made every 9 s |
| **Thumper** (6) | One blast of nine shot | Up close it knocks a creature back and winds it | 2.3 s to load, little left at 17 m, heard 40 m around, 3 coins a shot |
| **Spark rifle** (7) | Hold to keep firing | Exact to 48 m. Seven sparks within reach of each other stun a creature for 1.7 s | Light hits. Too hot after ten shots, then 2.6 s to cool |

Everyone has the spear. The others are bought at the **rack** (8): 150, 400 and 900 coins.

**Hits.** Damage is in the [arena](arena.md)'s hit points, less the armour of a scaled creature. It is
x1.75 on one that hasn't noticed you and x1.5 on one that is netted, stunned or out of breath, so the
net and your own creature still set up the best hits. Each whole strength taken costs 90 trust
(darts and bites: 60).

**Alone or together.** With one weapon and no help a common creature takes about 10 to 20 seconds
and a legendary one 14 to 35 (`fight.test.ts` plays this out). Those that run take a spear a minute.

**Noise.** Guns send shy, curious and playful creatures running and bring fierce ones at you. A
spear or an arrow only makes the nearest look up.

## Dying

Wild creatures can die; that is the player's choice, never an accident:

1. At no strength left a creature lies down worn out, as with the kit. The weapon holds fire until
   the trigger is pulled again, and for 1.2 seconds nothing hurts it.
2. The bar over it turns red and shows its life, and the sight says that the next hit can kill it.
   Throw a crate now, or leave it: it gets up again with its life whole.
3. Hit it again, for about a fifth of its strength, and it dies.

It lies still, goes up in motes of light, and flowers in its own colour grow there for four minutes.
There is no blood. Others within 26 m see it: they run and lose 25 trust. That creature stays away
for 2400 economy seconds (40 minutes, also while the game is closed); it is back the next time you
arrive after that. So the wild gets emptier for a while, but never for good.

The net, darts, the crate and creatures (yours or wild) never kill.

`CaptureManager.setOnHurt` tells a world that keeps its own herds about every hit of a weapon, and
whether the creature died of it.

In the Kinlands a kill counts: the camp has one fewer, for good, and its traits go with it. A crate
leaves a camp of a few alone, but a weapon doesn't, so a camp can be wiped out and stand empty until
others move in.

## Who is safe

Creatures in pens, a friend's creatures while you visit, and the lab's: the sight turns into a green
ring, the weapon doesn't fire, and a shot already in the air stops at them. Your own creature in the
fight beside you can't be hit either: shots pass it by. The player still can't be harmed.

A friend who visits sees a copy of your park, so nothing they do there reaches yours.

## Controls

The kit bar shows the weapons you own; a phone has one slot for all of them, and each tap brings the
next. `Q`, the wheel or RB go through the tools and then the weapons. The throw button (click, `Y`,
the touch button, RT) is the trigger, and holding it counts. A charge that hits you knocks the weapon
aside for a moment.

## Sounds wanted

Spear: swish, hit, stuck in the ground. Bow: creak while drawing, release, arrow flying past, hit.
Thumper: bang with a tail in the hills, loading (powder, ramrod, click). Spark rifle: crackle, hum
that rises with heat, steam, stun. All: drawn and put away, empty, a hit that counts double. A
creature's last breath, and a soft chime with the motes. From the kit: throw, crate springing open,
rocking, latching and bursting, net, blowpipe, blows between creatures, a charge.

## What comes next

- **Marlow's counter.** The shopkeeper is the natural place to buy weapons: open `WeaponRack` from
  there, and keep `8` for choosing.
- **Something left behind.** Wool, down or crystal from a creature that died, so that hunting is a
  way to live and not only a way to lose one.
- **Upgrades**: a net thrown by the thumper, blunt arrows that can't kill.

## Open questions

- Should killing cost more than trust, such as a poorer reputation with buyers?
- Shots ignore trees and buildings, like everything the kit throws. Is that noticeable?
