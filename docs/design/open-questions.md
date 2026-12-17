# Open design questions

The gaps found while writing these pages, ranked by how much they shape the game. Each system
page has its own list; this one gathers the ones that matter most. None of them is a bug in the
code: they are choices nobody has made yet. Anything marked **Idea:** is a suggestion, not a plan.

## The big three

1. **Park tiers unlock nothing.** The five tiers (Hobby Farm to Legend) only make contracts
   harder. Nothing new opens as the park grows, so the middle of the game has no milestones.
   The roadmap has "Park tiers 3: unlock by tier" waiting.
   **Idea:** gate the second and third maps, the breeders' assistant, the arena ladder and the
   bigger pen pieces behind tiers, so each tier is a visible reward. See
   [progression](progression.md).
2. **Night is a key press, not a time of day.** The rarest founders (rarity 0.8 and up) only
   come out at night, but night is the `N` toggle, with no clock or cost. The "come back at night"
   challenge is free.
   **Idea:** a day and night cycle on the sim clock (for example 20 minutes of day, 10 of night),
   with `N` kept as a debug key. See [expeditions and capture](expeditions-and-capture.md).
3. **Every photo pays.** Each press of `T` pays at least 5 coins, with no cooldown and no check
   for a new subject, so pressing `T` at an empty field is an income. It also undercuts the
   careful-photographer play the codex wants.
   **Idea:** pay only for the first good photo of each creature per day, or only above a score
   floor. See [photos and codex](photos-and-codex.md).

## Next in line

4. **Leftovers from the photo-safari start.** The train ride earns nothing, and the ride,
   discovery and daily-login rewards in `currency-rewards.ts` are never paid.
   Decide whether the ride becomes a tour (guests, sightseeing) or is cut back. See
   [overview](overview.md).
5. **Is cross-archetype breeding meant to be open?** Any two creatures can breed, so a child can
   carry one parent's size and the other's temperament and archetype. That breaks the idea that
   each archetype has a size range and a mood. Fine as a reward for experiments, or should mixing
   be limited? See [breeding](breeding.md).
6. **Nothing to spend on late.** Land strips grow by 1.3 each (strip 20 costs about 28,500), and
   after that the only sinks are fees and food. A late park piles up coins. See
   [economy](economy.md).
7. **Starving and fussy eaters cost little.** A hungry creature just makes less, and a fussy
   eater can sit in a pen with the wrong food forever. The roadmap parks "fussy eaters" for now.
   See [care and food](care-and-food.md).
8. **Founders never come back.** A captured wild creature is gone for good, so a map runs dry
   over time. Is that the point (go to a new map) or should founders slowly respawn?
9. **Half the materials have no use.** Pieces cost fibre, down and crystal shards; brine and
   essence are sold but never built with. See [pens and building](pens-and-building.md).
10. **The arena is small.** One ladder of eight rungs pays about 1,020 coins in all, then repeat
    fights pay a quarter. Is it a side activity, or should it grow (seasons, leagues)? See
    [arena](arena.md).

## Online

11. **Connecting fails on many networks** (no TURN relay), and players swap two long codes by
    hand. Both need a hosted service, so they are the owner's call. See
    [online play](online-play.md).
