# Food System

Food does three jobs: it wins the trust of wild founders so they can be crated, it keeps your own
creatures fed and happy (by hand or from troughs and feeder hoppers), and it is the main running
cost of the park.

## Foods

| Food | Price | Starting stock | Happiness | Trust | Best for |
|---|---|---|---|---|---|
| 🫐 Wild Berry | 10 | 10 | +10 | +5 | Terrestrial |
| 🥩 Fresh Meat | 25 | 5 | +15 | +10 | Terrestrial, Aerial |
| 🐟 Fresh Fish | 25 | 5 | +15 | +10 | Aquatic |
| 💎 Energy Crystal | 50 | 3 | +20 | +15 | Crystalline |
| ✨ Pure Energy | 100 | 2 | +25 | +20 | Ethereal |

Buy more in the food store (**O**). Prices are in `src/systems/food/store-data.ts`, the foods
themselves in `src/systems/food/food-data.ts`.

How well a food suits each archetype:

| Food | Terrestrial | Aerial | Aquatic | Ethereal | Crystalline |
|---|---|---|---|---|---|
| Berry | 100% | 70% | 30% | 50% | 20% |
| Meat | 90% | 80% | 60% | 20% | 10% |
| Fish | 40% | 60% | 100% | 30% | 20% |
| Crystal | 30% | 50% | 40% | 80% | 100% |
| Energy | 20% | 70% | 30% | 100% | 80% |

For your own creatures the match is sharper with rarity: a rare creature gets less from a poor
match than a common one (`dietEfficiency` in `src/systems/economy/creature-economy.ts`).

## Feeding by hand

1. Press **B** and pick a food.
2. Walk within 15 m of a creature (`GAME_CONFIG.FEED_CREATURE_RANGE_M`).
3. Press **F**. The same creature can be fed again after 5 seconds.

- **Wild creatures** gain trust (how much depends on the food and the match), which is what lets
  you crate them with **Y**. Feeding one also pays 5 coins, or 15 if it loved the food, and a
  good match can make it pose for a photo.
- **Your own creatures** fill up, cheer up and trust you more, scaled by how well the food suits
  them. No coins, and a full creature turns the food down.

Reactions: 😍 loved (90%+ match), 😊 liked (70% to 89%), 😐 neutral (50% to 69%), 😕 disliked.

## Troughs and hoppers

Creatures in a pen eat from its troughs each economy cycle. Food you put in a pen fills the
troughs first and the rest goes into its feeder hoppers, which top the troughs up as they empty.
A food farm in a pen grows the staple its residents digest best. Hunger, mood and meals are handled by
`src/systems/care/CareSystem.ts`; see the GDD for the full care loop.

## Code

- `src/systems/food/FoodManager.ts` - inventory, selection, cooldowns, feeding wild creatures
- `src/game/managers/FoodSystemManager.ts` - the **F** key: wild or resident, toasts, rewards
- `src/systems/care/CareSystem.ts` - `feedByHand` and trough meals for your own creatures
- `src/ui/components/food-inventory.ts` - the inventory panel
