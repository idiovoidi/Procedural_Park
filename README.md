# 🦕 Procedural Park

**Run a park of impossible animals.** Find a few wild founders, breed them into stranger and rarer descendants, and build the pens, feeders and machinery that turn their appetites into income, all from first person, walking your own paddocks.

![Status](https://img.shields.io/badge/Status-In%20Development-yellow)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-blue)
![Three.js](https://img.shields.io/badge/Three.js-0.180-green)
![License](https://img.shields.io/badge/License-MIT-blue)

Procedural Park is a first-person creature-ranching and zoo-management game that runs in the browser. Think *Zoo Tycoon* seen from the ground, with the hands-on feed-collect-automate loop of *Slime Rancher*. Every creature is procedurally generated from a genome, so the roster is never the same twice and the breeding game never runs out of new shapes.

> ⚠️ **Early, but playable.** The whole loop from the design document is in (catch, pen, earn, breed, automate, trade), but the art is placeholder and numbers still move. See the [Game Design Document](docs/GDD.md) for the vision, [docs/design/](docs/design/README.md) for how each system works today, and [docs/ROADMAP.md](docs/ROADMAP.md) for what is being worked on next.

**Play it in the browser:** https://idiovoidi.github.io/Procedural_Park/ (needs WebGL 2).

## 📸 Screenshots

![Gameplay](docs/media/gameplay.gif)

[Full gameplay video (MP4)](docs/media/gameplay.mp4)

| | |
|---|---|
| ![Free roam](docs/media/03-free-roam.png)<br>Free roam | ![Build mode](docs/media/07-build-mode.png)<br>Build mode: fences, gates, troughs, bins |
| ![Market](docs/media/06-market.png)<br>Market: sell resources and creatures | ![Food store](docs/media/05-food-store.png)<br>Food store |

## ✨ The Idea

- **Breeding is the engine.** The big decision is which two creatures to pair and what they produce.
- **Every creature is a small business.** Archetype, size, temperament and rarity change what it eats, where it can live, what it produces and what it sells for.
- **Walk it, don't menu it.** Feeding, building, collecting and capturing happen in the world, in first person.
- **Automate the chores, keep the choices.** Progression buys machinery that removes repetition, not decisions.
- **Calm and never punishing.** Soft pressure only. Nothing kills you or is lost permanently.

## 🧩 What Works Today

Milestones M1 to M7 from the design document are done (see [docs/TASKS.md](docs/TASKS.md)).
Newer work is tracked in [docs/ROADMAP.md](docs/ROADMAP.md).

| Area | What is in |
|---|---|
| Creatures | Procedural from a genome, with crossover and mutations for breeding; patterns, parts and colours vary per individual, and bred lines keep their looks ([docs/CREATURES.md](docs/CREATURES.md)) |
| Care | Troughs, hunger and mood; feed wild creatures to build trust and hand-feed your own with **F** |
| Building | Fences, gates, troughs, shelters, plants, roofs, toys, ponds and ground tiles; some pieces cost resources (fibre) as well as coins |
| Land | Buy strips of land to grow the area you can build on |
| Pens | Detected automatically and scored on space, shelter, water, ground and plants |
| Temperament | Playful, curious, shy and territorial creatures earn more or less depending on their pen |
| Production | Each archetype makes its own resource; collector bins, silos and auto-sell valves |
| Market | Sell resources and creatures |
| Capture | Trust from feeding and bait, or by hand: one of your creatures wears a wild one down while you use a net, sleep darts and a crate you aim and throw; some founders only roam at night |
| Breeding | Breeding Den, pedigree, a codex of species, and a breeders' assistant who breeds toward a target |
| Park tiers | Settler, Keeper, Curator, Director, Legend, reached by net worth, species and pens; each opens something (maps, keepers, groomers, vets, silos and valves, assistants, a fifth contract) and the top tiers post harder contracts |
| Automation | Feeder hoppers, auto-collectors, silos, auto-sell, food farms |
| Contracts | Contract Board with orders for particular creatures |
| Expeditions | Extra maps with their own founders and crate capacity |
| Friends | Peer-to-peer play over WebRTC: trading, shared codex, park visits, joint breeding, duels |
| Employees | Keepers, groomers and vets who walk the park, feed, brush and check your creatures, and can be trained without end |
| Arena | A deterministic auto-battler with a ladder |
| World | Biomes, a day and night cycle, a train ride around the hub, a mini-map and a full park map, retro shaders |
| Saving | Autosave, quick save and load, offline catch-up |
| Platform | Gamepad, touch controls, performance scaling, accessibility settings |

## 🚀 Quick Start

### Prerequisites
- Node.js 18+ and npm
- Modern browser with WebGL 2.0 support

### Installation

```bash
# Clone the repository
git clone https://github.com/idiovoidi/Procedural_Park.git
cd Procedural_Park

# Install dependencies
npm install

# Start development server
npm run dev
```

The game will open at `http://localhost:3000/Procedural_Park/`

### Building for Production

```bash
# Build optimized production bundle
npm run build

# Preview production build
npm run preview
```

## 🎮 Controls

Press **H** in game for the full list.

### Moving
- **WASD** - Walk (free roam)
- **Mouse** or **Arrow Keys** - Look around (click the game to lock the mouse)
- **Shift** - Sprint
- **Space** - Jump
- **C** - Get on or off the park train, which runs round the hub by itself. You ride in the engine's cab
- **Tab** - Park map (the mini-map in the corner is always on)

### Ranching
- **J** - Build mode, seen from above or on foot (**C**): drag out a whole pen, **1-7** pick a piece,
  **Ctrl+Z / Ctrl+Y** undo and redo, right-click removes
- **F** - Feed the nearest creature: wild ones learn to trust you, your own fill up and cheer up
- **B** - Food inventory
- **O** - Food shop
- **L** - Put down bait
- **Y** - Catching kit: **1** crate, **2** net, **3** sleep dart, **4** to **7** your weapons, **8** the weapon rack, click (or **Y**) throws, **F** sends
  one of your own creatures in, right-click puts it away. A creature that trusts you and stands close
  walks into a crate by itself
- **Q** - Collect output from pens
- **Z** - Breeding den
- **U** - Market
- **X** - Stats of the creature you're looking at: yours, a wild one or the one in the lab
- **K** - Ranch Book: roster, codex and your park tier

- **1 to 5** - Contracts, Employees, Travel (expeditions), Friends (trading and visits), Arena
- **6** - Fill a pen's troughs from your bag

The menus are along the top of the screen and what you do by hand is on the belt at the bottom.
Hire the breeders' assistant in the Breeding den.

### Photos
- **T** - Take photo
- **E** - Use a globe or the shopkeeper's counter; anywhere else, export creature card
- **G** - Photo gallery
- **;** - Record video (30 s max)

### Ride and visuals
- **R** - Restart the ride (at the hub)
- **+ / -** - Speed the ride up or down
- **P** - Pause
- **N** - The time of day (night falls at 20:00 on the park clock, when some founders come out)
- **V** - Retro shader on or off (it starts off)
- **[ ]** and **{ }** - Shader luminance and intensity

### Menus
- **I** - Player stats
- **M** - Multiplayer
- **H** - Keyboard shortcuts
- **Escape** - Settings
- **F5 / F9** - Quick save and quick load

## 📁 Project Structure

```
Procedural_Park/
├── src/
│   ├── core/            # Config (core/constants/game-config.ts), settings, shared types, utils
│   ├── game/            # Game, GameLoop, SystemsCoordinator, InputHandler, game/managers
│   ├── systems/         # One folder per game system, each with tests next to it:
│   │                    #   creatures (genome/), care, food, build, park, production, market,
│   │                    #   capture, roster, breeding, codex, contracts, maps, progression,
│   │                    #   staff, arena, social, economy, balance, savegame, camera, input, ...
│   ├── rendering/       # Scene, models, park visuals, shaders, textures
│   ├── ui/              # Shared parts (ui/kit, ui/styles), panels and HUD (ui/components)
│   ├── multiplayer/     # WebRTC, state sync, peer avatars
│   └── main.ts          # Entry point
├── tests/               # Vitest setup and Playwright browser tests (tests/e2e)
├── docs/                # Design, roadmap and system docs (see below)
├── public/              # Static assets
└── index.html           # Page and panel markup
```

### Docs worth knowing

- [docs/GDD.md](docs/GDD.md) - the game design document
- [docs/design/](docs/design/README.md) - how the game works today, one page per system, and its open design questions
- [docs/ROADMAP.md](docs/ROADMAP.md) - the ordered backlog, one pull request per item
- [docs/AUTODEV.md](docs/AUTODEV.md) - how unattended sessions pick and ship roadmap items
- [docs/TASKS.md](docs/TASKS.md) - milestones M1 to M7 (done)
- [docs/BALANCE.md](docs/BALANCE.md) - the economy simulation and its guard rails
- [docs/CREATURES.md](docs/CREATURES.md) - how creatures are generated and the variety checks
- [docs/PLAYTEST.md](docs/PLAYTEST.md) and [docs/playtest/](docs/playtest/) - things to try by hand after each change
- [docs/architecture.md](docs/architecture.md) and [docs/modules/](docs/modules/) - code structure

## 🏗️ Architecture

### Core Principles
- **Modular Systems**: Self-contained, loosely coupled systems
- **Event-Driven**: Systems communicate via callbacks and events
- **Configuration-Driven**: All constants in centralized config
- **Type-Safe**: TypeScript strict mode throughout

### Key Systems
- **Game Loop**: Coordinates all system updates at 60 FPS
- **State Manager**: Centralized state with flow and subsystem states
- **Input Manager**: Priority-based input handling with context awareness
- **Scene Manager**: Three.js scene graph and rendering pipeline
- **Creature Manager**: Procedural generation and behavior AI
- **Currency Manager**: Economy with transactions and rewards

See [architecture.md](docs/architecture.md) for detailed documentation.

## 🎨 Customization

### Game Configuration
Edit `src/core/constants/game-config.ts`:

```typescript
export const GAME_CONFIG = {
  CREATURE_COUNT: 60,           // Number of creatures
  WORLD_SEED: 1337,             // Procedural generation seed
  CAMERA_SPEED_DEFAULT: 0.025,  // Camera movement speed
  PHOTO_SCORE_EXCELLENT: 80,    // Score threshold
  // ... more settings
}
```

### Changing How Creatures Look
Creatures are built from a genome in `src/systems/creatures/genome/` (body plans, archetype
themes, patterns, parts and species names), grown into a skinned mesh by
`src/rendering/models/creature/` and brought to life by `src/systems/creatures/builder.ts`.
[docs/CREATURES.md](docs/CREATURES.md) explains the pipeline; run `npm run variety` to check a change still gives varied creatures.

### Creating New Food Items
1. Add to `src/systems/food/food-data.ts`:
```typescript
export const FOOD_ITEMS = {
  newFood: {
    id: 'newFood',
    name: 'New Food',
    icon: '🍎',
    effectiveness: { /* archetype preferences */ },
    // ...
  }
}
```
2. Add to store in `src/systems/food/store-data.ts`

## 🧪 Development

### Available Scripts

```bash
npm run dev          # Start development server with HMR
npm run build        # Type-check and build for production
npm run preview      # Preview production build
npm run type-check   # Run TypeScript type checking
npm run check        # Biome lint + format check (check:fix to fix)
npm run lint         # Biome lint only (lint:fix to fix)
npm run format       # Format code with Biome
npm test             # Run unit tests (Vitest)
npm run test:watch   # Re-run tests on change
npm run test:e2e     # Playwright browser tests (needs a Playwright browser installed)
npm run balance      # Print the economy simulation report
npm run variety      # Print the creature variety report
npm run jscpd        # Look for copy-pasted code
```

Before pushing, run what CI runs:

```bash
npx tsc --noEmit && npm run check && npm test && npm run build
```

### Debug Tools
- **F3**: Toggle debug panel (FPS, memory, system status)
- **F4**: Shader debug panel
- **Console**: System events go through the logger in `src/core/utils`

### Performance Tips
- Use object pools for frequently created objects
- Leverage memoization for expensive calculations
- Monitor debug panel for performance bottlenecks
- Enable auto-performance adjustment in shader settings

### Testing

Unit tests use [Vitest](https://vitest.dev) and live next to the code as `*.test.ts`
(for example `src/systems/currency/CurrencyManager.test.ts`). Tests run in Node;
`tests/setup.ts` stubs `localStorage` and `window` timers and silences the logger.
Aim tests at pure logic (state, economy, serialization, seeded generation) rather than
Three.js rendering. Shared Vitest settings, including the path aliases, are in `vitest.config.ts`.

## 🤝 Contributing

Work goes in through small pull requests to `main`; each one runs lint, type-check, unit tests,
build and the browser tests in CI, and a merge to `main` deploys the site.

1. Pick an item from [docs/ROADMAP.md](docs/ROADMAP.md), or open an issue.
2. Branch from `main`, keep the change small, and add tests next to the code you change.
3. Run the checks above, then open a pull request.
4. If players will notice the change, add playtest steps in `docs/playtest/`.

[docs/AUTODEV.md](docs/AUTODEV.md) has the full checklist, and
[CODEBASE_GOALS.md](docs/CODEBASE_GOALS.md) the code style goals.

## 🐛 Known Issues

- Multiplayer connects peer to peer using public STUN servers only, with no TURN relay, so players behind strict firewalls or some mobile networks may not be able to connect
- Safari has limited WebRTC support
- Performance may vary on older hardware

## 📄 License

MIT.

## 🙏 Acknowledgments

- **Three.js** - 3D graphics library
- **Vite** - Build tool and dev server
- **simple-peer** - WebRTC wrapper
- **Sound recordings** - public domain (CC0), by the people named in
  [the sound credits](src/systems/audio/recordings/CREDITS.md)

## 📧 Contact

- **Issues**: [GitHub Issues](https://github.com/idiovoidi/Procedural_Park/issues)

---

Made with ❤️ and TypeScript
