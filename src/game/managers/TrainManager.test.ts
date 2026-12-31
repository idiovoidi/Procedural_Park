import { TRAIN_HALF_LENGTH, Train } from '@systems/track/Train'
import { buildTrackPath } from '@systems/track/track-path'
import * as THREE from 'three'
import { beforeEach, describe, expect, it } from 'vitest'
import { TrainManager } from './TrainManager'

const FRAME = 1 / 60
const path = buildTrackPath(() => 0, 7)
const length = path.trackCurve.getLength()

/** The parts of the game the train looks at, with one player and a few creatures. */
function park() {
  const train = new Train(path)
  train.setPath({ ...path }, 0.2)
  const player = { mode: 'freeroam', at: new THREE.Vector3(0, 1.6, 0) }
  const creatures: Array<{ anchor: THREE.Vector3; anatomy: { size: string } }> = []
  const toasts: string[] = []
  const place = { hub: true, visiting: false }
  const multiplayer = { getTrain: () => -1, onPeerTrain: (_at: number, _ms: number) => {} }
  const deps = {
    train,
    camera: {
      setTrain: () => {},
      getMode: () => player.mode,
      getPlayerPosition: () => player.at,
      shift: (x: number, z: number) => player.at.add(new THREE.Vector3(x, 0, z)),
    },
    creatures: { getCreatures: () => creatures, isPresent: () => true },
    railway: { isVisiting: () => place.visiting },
    multiplayer,
    maps: { isAtHub: () => place.hub },
    ui: { showToast: (text: string) => toasts.push(text) },
  }
  const manager = new TrainManager(deps as unknown as ConstructorParameters<typeof TrainManager>[0])
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += FRAME) manager.update(FRAME)
  }
  /** A spot on the line `metres` ahead of the engine's front, `side` metres to its right. */
  const spot = (metres: number, side = 0) => {
    const t = (train.getProgress() + (TRAIN_HALF_LENGTH + metres) / length) % 1
    const right = path.trackCurve
      .getTangentAt(t)
      .cross(new THREE.Vector3(0, 1, 0))
      .normalize()
    return path.trackCurve.getPointAt(t).addScaledVector(right, side)
  }
  return { train, player, creatures, toasts, place, multiplayer, manager, run, spot }
}

describe('TrainManager', () => {
  let game: ReturnType<typeof park>
  beforeEach(() => {
    game = park()
  })

  it('runs the train with nobody aboard', () => {
    const at = game.train.getProgress()
    game.run(5)
    expect(game.train.getProgress()).toBeGreaterThan(at)
  })

  it('waits for a player on the line, says so once, and leaves when they step off', () => {
    game.player.at.copy(game.spot(10)).setY(1.6)
    const stood = game.player.at.clone()
    game.run(12)
    expect(game.train.getSpeed()).toBeLessThan(0.05)
    expect(game.player.at.distanceTo(stood)).toBe(0)
    expect(game.toasts).toEqual(['🚂 The train is waiting for you to step off the line'])
    game.player.at.copy(game.spot(3, 5))
    const at = game.train.getProgress()
    game.run(3)
    expect(game.train.getProgress()).toBeGreaterThan(at)
  })

  it('can’t be walked through', () => {
    game.player.at.copy(game.spot(-6, 0.3)).setY(1.6)
    game.run(FRAME)
    const { side } = game.train.locate(game.player.at.x, game.player.at.z)
    expect(side).toBeGreaterThan(1.4)
    expect(side).toBeLessThan(2)
  })

  it('takes no notice of a player who is aboard', () => {
    game.player.mode = 'ride'
    game.player.at.copy(game.spot(4))
    game.run(3)
    expect(game.train.getSpeed()).toBeGreaterThan(1)
  })

  it('has creatures trot off the line in time, whatever their size', () => {
    game.run(3)
    for (const [i, size] of ['tiny', 'medium', 'huge'].entries()) {
      game.creatures.push({ anchor: game.spot(12 + i * 3, i % 2 ? 0.4 : -0.4), anatomy: { size } })
    }
    const at = game.train.getProgress()
    for (let t = 0; t < 8; t += FRAME) {
      game.manager.update(FRAME)
      for (const c of game.creatures) {
        const { along, side } = game.train.locate(c.anchor.x, c.anchor.z)
        if (Math.abs(along) < TRAIN_HALF_LENGTH) expect(Math.abs(side)).toBeGreaterThan(1.2)
      }
    }
    expect((game.train.getProgress() - at) * length).toBeGreaterThan(20)
  })

  it('stands still while the player is away on an expedition', () => {
    game.place.hub = false
    const at = game.train.getProgress()
    game.run(3)
    expect(game.train.getProgress()).toBe(at)
  })

  it('tells a friend where the train is, except while showing someone else’s', () => {
    expect(game.multiplayer.getTrain()).toBeCloseTo(0.2, 5)
    game.place.visiting = true
    expect(game.multiplayer.getTrain()).toBe(-1)
  })

  it('follows the friend’s train only on a visit', () => {
    game.multiplayer.onPeerTrain(0.7, 1000)
    expect(game.train.getProgress()).toBeCloseTo(0.2, 5)
    game.manager.setCopying(true)
    game.multiplayer.onPeerTrain(0.7, 1100)
    expect(game.train.getProgress()).toBeCloseTo(0.7, 5)
  })
})
