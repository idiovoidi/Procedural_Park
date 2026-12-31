import { GAME_CONFIG } from '@core/constants'
import type { CameraController } from '@systems/camera'
import type { CreatureInstance } from '@systems/creatures'
import type { MapManager } from '@systems/maps'
import { TRAIN_HALF_LENGTH, type Train } from '@systems/track/Train'
import type { UIManager } from '@ui/managers'
import type { CreatureManager } from './CreatureManager'
import type { MultiplayerManager } from './MultiplayerManager'
import type { RailwayManager } from './RailwayManager'

const { HALF_WIDTH, LOOK_AHEAD, STEP_ASIDE } = GAME_CONFIG.TRAIN
/** Someone this far above or below the rails is on another level. */
const LEVEL = 3.5
/** Room each size of creature takes up, from its middle, in metres. */
const REACH: Record<CreatureInstance['anatomy']['size'], number> = {
  tiny: 0.4,
  small: 0.6,
  medium: 0.9,
  large: 1.4,
  huge: 2,
}
const PLAYER_REACH = 0.35
/** Seconds the train stands waiting for the player before the game says why. */
const SAY_AFTER = 1.5

interface Dependencies {
  train: Train
  camera: CameraController
  creatures: CreatureManager
  railway: RailwayManager
  multiplayer: MultiplayerManager
  maps: MapManager
  ui: UIManager
}

/**
 * TrainManager
 * Runs the park train every frame, whether anyone rides it or not, and keeps everyone safe: it
 * brakes for the player and waits, wild creatures trot off the line as it comes, and nobody can
 * walk into its side. On a visit it copies the friend's train instead.
 *
 * It downloads after the scenery, which brings the train (see SystemsCoordinator).
 */
export class TrainManager {
  private readonly deps: Dependencies
  private copying = false
  private lastWord = 0
  private waited = 0

  constructor(deps: Dependencies) {
    this.deps = deps
    deps.camera.setTrain(deps.train)
    deps.train.onArrive = (station) => {
      if (deps.camera.getMode() !== 'ride') return
      deps.ui.showToast(`🚉 ${station.name}: press C to hop off`)
    }
    deps.multiplayer.getTrain = () => this.getOwnProgress()
    deps.multiplayer.onPeerTrain = (at, timestamp) => {
      if (!this.copying) return
      deps.train.follow(at, (timestamp - this.lastWord) / 1000)
      this.lastWord = timestamp
    }
  }

  /** Where the player's own train is, 0 to 1, or -1 while a friend's is on show instead. */
  public getOwnProgress(): number {
    return this.deps.railway.isVisiting() ? -1 : this.deps.train.getProgress()
  }

  /** On a visit: keep the train where the friend says theirs is. */
  public setCopying(on: boolean): void {
    this.copying = on
  }

  public update(dt: number): void {
    const { train, maps } = this.deps
    if (!maps.isAtHub()) return
    const player = this.mindPlayer()
    train.update(dt, Math.min(player, this.mindCreatures(dt)))
    this.explain(dt, player)
  }

  /** Metres of clear line up to the player, if they are on foot and on it. */
  private mindPlayer(): number {
    const { train, camera } = this.deps
    if (camera.getMode() === 'ride') return Number.POSITIVE_INFINITY
    const at = camera.getPlayerPosition()
    const spot = train.locate(at.x, at.z)
    if (Math.abs(at.y - spot.y) > LEVEL) return Number.POSITIVE_INFINITY
    const wide = HALF_WIDTH + PLAYER_REACH
    if (Math.abs(spot.side) >= wide || spot.along < -TRAIN_HALF_LENGTH) {
      return Number.POSITIVE_INFINITY
    }
    if (spot.along > TRAIN_HALF_LENGTH) return spot.along - TRAIN_HALF_LENGTH
    // Up against the train itself, which is as solid as a wall
    const out = (spot.side < 0 ? -wide : wide) - spot.side
    camera.shift(spot.right.x * out, spot.right.z * out)
    return Number.POSITIVE_INFINITY
  }

  /** Send wild creatures off the line ahead, and return the metres clear up to the nearest. */
  private mindCreatures(dt: number): number {
    const { train, creatures } = this.deps
    let clear = Number.POSITIVE_INFINITY
    const near = TRAIN_HALF_LENGTH + LOOK_AHEAD + 2
    for (const c of creatures.getCreatures()) {
      if (!creatures.isPresent(c) || !train.isNear(c.anchor, near)) continue
      const spot = train.locate(c.anchor.x, c.anchor.z)
      const reach = REACH[c.anatomy.size]
      const ahead = spot.along - TRAIN_HALF_LENGTH - reach
      const wide = HALF_WIDTH + reach
      if (Math.abs(spot.side) >= wide || ahead > LOOK_AHEAD) continue
      if (spot.along < -TRAIN_HALF_LENGTH - reach || c.anchor.y - spot.y > LEVEL + reach) continue
      const step = Math.min(STEP_ASIDE * dt, wide - Math.abs(spot.side)) * (spot.side < 0 ? -1 : 1)
      c.anchor.x += spot.right.x * step
      c.anchor.z += spot.right.z * step
      // A wing or a tail over the rails is on its way out; only its body has to be clear
      if (ahead > -reach && Math.abs(spot.side) < HALF_WIDTH) clear = Math.min(clear, ahead)
    }
    return clear
  }

  private explain(dt: number, clear: number): void {
    const { train, ui } = this.deps
    if (!Number.isFinite(clear) || clear > LOOK_AHEAD || train.getSpeed() > 0.1) {
      this.waited = 0
      return
    }
    const before = this.waited
    this.waited += dt
    if (before < SAY_AFTER && this.waited >= SAY_AFTER && !train.getStation()) {
      ui.showToast('🚂 The train is waiting for you to step off the line')
    }
  }
}
