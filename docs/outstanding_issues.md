# Outstanding code issues

Checked against the code on 2026-12-13. Each point names a file and line that exist today.
Fixed points from the older list are at the bottom, so nobody chases them again.

## Still true

1. **Feeding range written twice.** `src/systems/food/FoodManager.ts:113` checks `distance > 15`
   while `src/game/managers/FoodSystemManager.ts:115` uses `GAME_CONFIG.FEED_CREATURE_RANGE_M`
   (also 15, `src/core/constants/game-config.ts:76`). Changing the config would leave the
   inner check behind. Fix: use the config value in `FoodManager`.

2. **Frame-time cap is an inline number.** `src/game/GameLoop.ts:60` caps `dt` at `0.1` s.
   It is commented, but it belongs in `GAME_CONFIG` beside the other timing values.

3. **Shader teardown nulls fields through a cast.** `src/rendering/shaders/ShaderManager.ts:484`
   and `:492-493` set `composer`, `renderPass` and `inscryptionPass` to
   `undefined as unknown as ...`. The types still say they are always set, so later code is not
   made to check. Fix: make the fields optional and check before use.

4. **CreatureManager takes eight constructor arguments.** `src/game/managers/CreatureManager.ts:39`
   needs the scene, curve, audio, camera, UI, state manager and park structures. It works, but it
   is the hardest manager to test alone (`CreatureManager.test.ts` builds most of them). A small
   deps interface, as `StaffSystem` and `BuildController` use, would help.

5. **Large files.** The biggest are `src/ui/managers/UIManager.ts` (737 lines),
   `src/systems/terrain/terrain-props.ts` (662), `src/systems/park/PenGrid.ts` (644),
   `src/rendering/shaders/ShaderDebugUI.ts` (631) and `src/game/Game.ts` (567). None is urgent;
   split them when a change needs to touch most of one.

6. **One TODO left.** `src/game/GameLoop.ts:154`, the mini-map player dot. PR #32 does it.

## Fixed since the old list

- `Game.ts` is 567 lines (was 918). Save/load, food, photos, building and the rest live in
  `src/game/managers/` (`SaveLoadManager`, `FoodSystemManager`, `PhotoManager` and others).
- No `console.log` left in production code; `src/core/utils/logger.ts` has levels and is quiet
  in production builds (#27).
- No `as any` left in `src` (outside tests).
- `noUnusedLocals` and `noUnusedParameters` are on in `tsconfig.json`.
- Creatures are disposed: `src/game/managers/CreatureManager.ts:113`, `:138`, `:220`, `:230`
  call `disposeThreeObject`.
- All the old TODOs (ride speed, creature info, camera reset, feeding sound, day/night,
  creature sync, disposal) are gone from the code.
- Save and load errors are logged before the toast (`src/game/managers/SaveLoadManager.ts:99`,
  `:155`, `:217`, `:243`, `:260`). The bare `catch {}` blocks left (14) all guard parsing of
  untrusted input (saves, peers, settings) and return a safe default.
- The state debug panel's 100 ms timer (`src/game/Game.ts:500`) only runs in development
  (`Game.ts:121`).
