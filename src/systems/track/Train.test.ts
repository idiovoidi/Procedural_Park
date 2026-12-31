import { GAME_CONFIG } from '@core/constants'
import * as THREE from 'three'
import { beforeEach, describe, expect, it } from 'vitest'
import { TRAIN_HALF_LENGTH, Train, VEHICLES } from './Train'
import { buildTrackPath, type StationDef, type TrackPath } from './track-path'

const { CRUISE, BRAKE, DWELL_SECONDS, KEEP_CLEAR } = GAME_CONFIG.TRAIN
const FRAME = 1 / 60

const path: TrackPath = buildTrackPath(() => 0, 7)
const length = path.trackCurve.getLength()

/** Runs the train and calls back every frame. */
function run(train: Train, seconds: number, each: (t: number) => void = () => {}, clear?: number) {
  for (let t = 0; t < seconds; t += FRAME) {
    train.update(FRAME, clear)
    each(t)
  }
}

describe('Train', () => {
  let train: Train
  let halts: string[]
  beforeEach(() => {
    train = new Train(path)
    halts = []
    train.onArrive = (s: StationDef) => halts.push(s.name)
  })

  it('goes round by itself and halts at every station, level with its platform', () => {
    let stood = 0
    run(train, 150, () => {
      const at = train.getStation()
      if (!at) return
      stood += FRAME
      expect(train.getProgress()).toBeCloseTo(at.t, 4)
      expect(train.getSpeed()).toBe(0)
    })
    expect(halts.slice(0, 3)).toEqual(path.stations.map((s) => s.name))
    expect(halts.length).toBeGreaterThanOrEqual(4)
    expect(stood).toBeGreaterThan(DWELL_SECONDS * 3 - 1)
  })

  it('pulls away and slows down gently', () => {
    let last = 0
    let fastest = 0
    run(train, 90, () => {
      const v = train.getSpeed()
      fastest = Math.max(fastest, v)
      expect((v - last) / FRAME).toBeLessThan(1.3)
      // The last centimetres of a stop aside, it never brakes hard
      if (v > 0.3) expect((last - v) / FRAME).toBeLessThan(BRAKE * 2.5)
      last = v
    })
    expect(fastest).toBeLessThanOrEqual(CRUISE)
    expect(fastest).toBeGreaterThan(CRUISE * 0.8)
  })

  it('takes sharp bends slower than straights', () => {
    const ring = (radius: number) => {
      const points = Array.from({ length: 48 }, (_, i) => {
        const a = (i / 48) * Math.PI * 2
        return new THREE.Vector3(Math.sin(a) * radius, 0, Math.cos(a) * radius)
      })
      const curve = new THREE.CatmullRomCurve3(points, true, 'centripetal')
      const t = new Train({ trackCurve: curve, rideCurve: curve, stations: [] })
      run(t, 20)
      return t.getSpeed()
    }
    expect(ring(40)).toBeCloseTo(CRUISE, 1)
    expect(ring(4)).toBeLessThan(CRUISE * 0.75)
  })

  it('takes less time at a faster setting, and still halts', () => {
    const lap = (pace: number) => {
      const t = new Train(path)
      t.setPace(pace)
      let halted = 0
      t.onArrive = () => halted++
      let seconds = 0
      while (halted < 4 && seconds < 900) {
        t.update(FRAME)
        seconds += FRAME
      }
      return seconds
    }
    const normal = lap(1)
    expect(normal).toBeLessThan(150)
    expect(lap(2)).toBeLessThan(normal)
    expect(lap(0.4)).toBeGreaterThan(normal)
  })

  it('stops short of whoever is on the line, waits, and goes on once they leave', () => {
    train.setPath({ ...path }, 0.2)
    run(train, 4)
    const ahead = train.getProgress() * length + TRAIN_HALF_LENGTH + 12
    const clear = () => ahead - (train.getProgress() * length + TRAIN_HALF_LENGTH)
    for (let i = 0; i < 600; i++) train.update(FRAME, clear())
    expect(train.getSpeed()).toBeLessThan(0.05)
    expect(clear()).toBeGreaterThan(KEEP_CLEAR - 0.05)
    expect(clear()).toBeLessThan(KEEP_CLEAR + 0.5)
    const at = train.getProgress()
    run(train, 3)
    expect(train.getProgress()).toBeGreaterThan(at)
  })

  it('never runs anyone over, however suddenly they appear', () => {
    train.setPath({ ...path }, 0.2)
    run(train, 4)
    const at = train.getProgress()
    for (let i = 0; i < 60; i++) train.update(FRAME, 0.5)
    expect(train.getProgress()).toBe(at)
  })

  it('knows what is beside it and in front of it', () => {
    train.setPath({ ...path }, 0.3)
    const m = train.place(VEHICLES[0], new THREE.Matrix4())
    const right = new THREE.Vector3(3, 0, 0).applyMatrix4(m)
    const spot = train.locate(right.x, right.z)
    expect(spot.side).toBeCloseTo(3, 0)
    expect(Math.abs(spot.along - VEHICLES[0].at)).toBeLessThan(1.5)
    const left = new THREE.Vector3(-3, 0, 0).applyMatrix4(m)
    expect(train.locate(left.x, left.z).side).toBeLessThan(-2.5)
  })

  it('seats the rider in the engine, looking the way it goes', () => {
    train.setPath({ ...path }, 0.3)
    const seat = train.seat(new THREE.Matrix4())
    const eye = new THREE.Vector3().setFromMatrixPosition(seat)
    const look = new THREE.Vector3(0, 0, -1).transformDirection(seat)
    const spot = train.locate(eye.x, eye.z)
    expect(spot.along).toBeGreaterThan(2)
    expect(spot.along).toBeLessThan(TRAIN_HALF_LENGTH)
    const on = path.trackCurve.getTangentAt((0.3 + spot.along / length) % 1)
    expect(look.dot(on)).toBeGreaterThan(0.95)
  })

  it('copies a friend’s train, smoothly, even when word of it is patchy', () => {
    const theirs = new Train(path)
    run(theirs, 5)
    train.follow(theirs.getProgress(), 0)
    expect(train.getProgress()).toBeCloseTo(theirs.getProgress(), 5)
    let last = train.getProgress()
    for (let i = 1; i <= 60 * 40; i++) {
      theirs.update(FRAME)
      if (i % 6 === 0) train.follow(theirs.getProgress(), 0.1)
      train.update(FRAME)
      const step = train.getProgress() - last
      const moved = step < -0.5 ? step + 1 : step
      expect(moved).toBeGreaterThan(-1e-9)
      expect(moved * length).toBeLessThan(CRUISE * FRAME * 1.6)
      last = train.getProgress()
    }
    const gap = Math.abs(train.getProgress() - theirs.getProgress()) * length
    expect(Math.min(gap, length - gap)).toBeLessThan(1)
    expect(halts).toEqual([])
  })

  it('leaves a friend’s train where it is on restart, and runs by itself when they fall silent', () => {
    train.follow(0.5, 0)
    train.restart()
    expect(train.getProgress()).toBeCloseTo(0.5, 5)
    train.follow(-1, 0.1)
    run(train, 3)
    expect(train.getProgress()).toBeGreaterThan(0.5)
    train.restart()
    expect(train.getProgress()).toBe(0)
  })
})
