# Outstanding code issues

Checked against the code on 2026-12-13. Each point names a file and line that exist today.
Fixed points from the older list are at the bottom, so nobody chases them again.

## Still true

1. **CreatureManager takes eight constructor arguments.** `src/game/managers/CreatureManager.ts:39`
   needs the scene, curve, audio, camera, UI, state manager and park structures. It works, but it
   is the hardest manager to test alone (`CreatureManager.test.ts` builds most of them). A small
   deps interface, as `StaffSystem` and `BuildController` use, would help.

2. **Large files.** The biggest are `src/ui/managers/UIManager.ts` (737 lines),
   `src/systems/terrain/terrain-props.ts` (662), `src/systems/park/PenGrid.ts` (644),
   `src/rendering/shaders/ShaderDebugUI.ts` (631) and `src/game/Game.ts` (567). None is urgent;
   split them when a change needs to touch most of one.

3. **One TODO left.** `src/game/GameLoop.ts:154`, the mini-map player dot. PR #32 does it.

## Fixed since the old list

- The feeding range is `GAME_CONFIG.FEED_CREATURE_RANGE_M` in `FoodManager` too, the frame-time
  cap is `GAME_CONFIG.MAX_FRAME_DT_S`, and `ShaderManager`'s composer and passes are optional
  fields that are checked before use, with no `undefined as unknown as` casts (#44).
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
