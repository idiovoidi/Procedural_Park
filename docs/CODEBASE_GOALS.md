# Procedural Park - Codebase Goals

What the code aims for and the rules that keep it that way. For what the game is, read
[GDD.md](GDD.md); for how a change gets in, read [AUTODEV.md](AUTODEV.md).

## Principles

1. **Small, self-contained systems.** Each system in `src/systems/<name>/` owns its state, exposes
   change callbacks, and has `serialize`/`restore` that tolerate bad data. `SystemsCoordinator`
   wires them together; `Game` and `game/managers/` connect them to input and UI.
2. **Configuration, not magic numbers.** Tuning values live in `src/core/constants/game-config.ts`,
   so balance changes are config changes. The economy simulation (`npm run balance`,
   [BALANCE.md](BALANCE.md)) checks that a change keeps the game in its guard rails.
3. **Deterministic where it matters.** Seeded randomness for creatures, maps and the simulation,
   and a fixed-step economy tick, so tests and multiplayer agree.
4. **Logic you can test without WebGL.** Game rules sit in plain TypeScript with Vitest tests next
   to them (`*.test.ts`); Three.js code stays in rendering and builders.
5. **Calm by design.** Soft pressure only: nothing the player owns is lost permanently.

## Code style

- TypeScript strict mode; `erasableSyntaxOnly` (no enums, no constructor parameter properties).
- Named exports and a barrel `index.ts` per system folder.
- Files `kebab-case.ts` or `PascalCase.ts` for a class; classes and types `PascalCase`;
  functions `camelCase`; config keys `SCREAMING_SNAKE_CASE`.
- Short JSDoc on public methods, especially on anything a later session will call.
- Biome formats and lints (`npm run check`); line endings are LF.
- Logging goes through the logger in `src/core/utils/logger.ts`, not `console.log`.

## Where things go

| Kind | Folder |
|---|---|
| Game systems | `src/systems/<name>/` |
| Wiring, loop, input routing | `src/game/`, `src/game/managers/` |
| Scene, models, shaders | `src/rendering/` |
| Panels and HUD | `src/ui/components/`, managed from `src/ui/managers/` |
| Peer-to-peer play | `src/multiplayer/` |
| Constants, settings, shared types, utils | `src/core/` |

## Quality bar

- Every pull request passes type-check, lint, unit tests, build and the browser tests in CI.
- New saved state gets a section in `src/systems/savegame/ParkSave.ts` and a round-trip test.
- Aim for 60 FPS on ordinary hardware; `src/systems/performance/` scales effects down when it drops.
- Runs in current Chrome, Edge, Firefox and Safari with WebGL 2; Safari's WebRTC support is limited.
- Static hosting only (GitHub Pages); no server.

## Why these choices

- **Three.js:** a well-known WebGL library without an engine's weight.
- **Vite:** fast reloads in development and small production builds.
- **WebRTC:** friends can play together with no game server to pay for.
- **Procedural creatures:** endless variety from code, a small download, and a breeding game that
  keeps finding new shapes.
- **No UI framework:** plain DOM panels keep the bundle small and the code easy to follow.
