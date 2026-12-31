# Working in this repository

## Workflow: small pull requests to `main`

Direct pushes to `main` are refused, so every change goes in through a pull request.
[docs/AUTODEV.md](docs/AUTODEV.md) is the full checklist; the short version:

- Start from the latest `main`: `git fetch origin && git checkout -b <short-name> origin/main`.
- Keep each PR to one roadmap item or one fix ([docs/ROADMAP.md](docs/ROADMAP.md) is the backlog).
- Before pushing, run what CI runs:

  ```bash
  npx tsc --noEmit && npm run check && npm test && npm run build
  ```

  CI also runs the Playwright browser tests (`npm run test:e2e`) against the built site.
- A merge to `main` deploys the game to GitHub Pages, so `main` must always be releasable.
- Never force-push `main` or someone else's branch, and never skip or loosen a test to get green.

## Project docs

- `docs/GDD.md` is the game design document (a first-person creature-breeding tycoon).
- `docs/ROADMAP.md` is the ordered backlog. Tick an item in the PR that lands it, with the PR number.
- `docs/TASKS.md` lists milestones M1 to M7, all done.
- `docs/playtest/<change>.md` holds the hand-test steps for a change players will notice.
- Keep new tuning values in `src/core/constants/game-config.ts` (no magic numbers).

## Conventions that have caused failures before

- Line endings are LF (`.gitattributes`, `biome.json`). `biome check` fails otherwise.
- `tsconfig` has `erasableSyntaxOnly`: no constructor parameter properties, no enums.
- Run `npx biome check --write src` before committing; import order and formatting are enforced.
- New systems follow the existing pattern: a manager/class with its own state, change callbacks,
  `serialize`/`restore` that tolerate bad data, a barrel `index.ts`, and vitest tests next to it.
- Anything new that should survive a reload needs a section in `src/systems/savegame/ParkSave.ts`
  and a round-trip test in `ParkSave.test.ts`.
- Every menu extends `Dialog` from `src/ui/kit` and uses its buttons, rows and icons; colours come
  from the variables in `src/style.css`. Don't give a panel its own look.
- Stock sounds must be CC0 or public domain, with a row in
  `src/systems/audio/recordings/CREDITS.md` (a test checks). Sound code loads after the first click.
- Game keys: `J` build, `Z` breeding den, `U` market, `F` feed, `L` bait, `Y` catching kit (then `1` to
  `3` and `Q` tools, `4` to `7` weapons, `8` weapon rack, `F` your creature), `Q` collect
  bins, `T` photo, `B` food inventory, `X` creature stats, `K` Ranch Book, `1` to `6` contracts,
  employees, travel, friends, arena, stock, `0` sound on or off, `Tab` park map, `E` use a globe or
  the shop counter. Build mode has its own keys. The full list is in
  `src/systems/input/InputManager.ts` and the in-game `H` panel.
