import { WATER_LEVEL } from '@systems/terrain/terrain-height'
import { describe, expect, it } from 'vitest'
import { type Cue, cueFor } from './cues'
import { Footsteps, hearFrom, listenForWater } from './surroundings'

describe('cueFor', () => {
  const heard: ReadonlyArray<readonly [string, Cue]> = [
    ['⚠️ Not enough coins', 'refuse'],
    ['❌ No creature nearby (get within 8 m)', 'refuse'],
    ['⏳ Wait 4s before feeding again', 'refuse'],
    ['📦 Your crates are full: head home first (Maps)', 'refuse'],
    ['+15 🪙', 'coins'],
    ['🪙 +120 for 40 fibre', 'coins'],
    ['🪙 +300: sold Alder', 'sale'],
    ['🥚 Birch hatched! New species', 'hatch'],
    ['🥚 Breeding started (🪙 -50). It hatches in a few hours', 'egg'],
    ['📖 New species in the codex: Mossback', 'discovery'],
    ['📖 Mossback studied: its diet and habitat are now known', 'notice'],
    ['🧭 Map unlocked: Greenwood', 'discovery'],
    ['🧭 Frostveil is open', 'discovery'],
    ['🧭 Go home before visiting a friend', null],
    ['📦 Crated Cedar. No pen has room yet: build one (J)', 'crate'],
    ['📦 Cedar is settling into Pen 2', 'crate'],
    ['🤝 It trusts you now! Press Y to crate it', 'trust'],
    ['🤝 Trust 40/100', null],
    ['🌙 Night falls: elusive founders come out to roam', 'nightfall'],
    ['☀️ Dawn', 'dawn'],
    ['🚉 Lakeside: press C to hop off', null], // the train rings its own bell
    ['🔨 Fence removed', 'build_remove'],
    ['🎨 Shader ON', null],
    ['🔊 Sound on', null],
    ['', null],
  ]
  it.each(heard)('%s', (message, cue) => {
    expect(cueFor(message)).toBe(cue)
  })
})

describe('listenForWater', () => {
  const right = { x: 1, z: 0 }
  it('hears a lake on the right from the right, louder when closer', () => {
    const lake = (from: number) => (x: number) => (x > from ? WATER_LEVEL - 1 : WATER_LEVEL + 2)
    const near = listenForWater(lake(3), 0, 0, right, 22)
    const far = listenForWater(lake(12), 0, 0, right, 22)
    expect(near.near).toBeGreaterThan(far.near)
    expect(far.near).toBeGreaterThan(0)
    expect(near.pan).toBeGreaterThan(0.3)
    expect(listenForWater(lake(3), 0, 0, { x: -1, z: 0 }, 22).pan).toBeLessThan(-0.3)
  })
  it('hears nothing on dry land', () => {
    expect(listenForWater(() => WATER_LEVEL + 1, 0, 0, right, 22)).toEqual({ near: 0, pan: 0 })
  })
})

describe('hearFrom', () => {
  const ears = { x: 0, z: 0 }
  const right = { x: 1, z: 0 }
  it('fades with distance, to nothing at the edge of hearing', () => {
    const at = (x: number) => hearFrom(ears, right, { x, z: 0 }, 50).near
    expect(at(0)).toBe(1)
    expect(at(10)).toBeGreaterThan(at(30))
    expect(at(50)).toBe(0)
    expect(at(90)).toBe(0)
  })
  it('comes from its own side, and from the middle when right beside you', () => {
    expect(hearFrom(ears, right, { x: 20, z: 0 }, 50).pan).toBeCloseTo(0.8)
    expect(hearFrom(ears, right, { x: -20, z: 0 }, 50).pan).toBeCloseTo(-0.8)
    expect(hearFrom(ears, right, { x: 0, z: -20 }, 50).pan).toBeCloseTo(0)
    expect(Math.abs(hearFrom(ears, right, { x: 1, z: 0 }, 50).pan)).toBeLessThan(0.2)
  })
})

describe('Footsteps', () => {
  it('counts one step per stride, and none for a teleport or standing still', () => {
    const steps = new Footsteps()
    let count = 0
    for (let i = 0; i <= 200; i++) if (steps.move(i * 0.1, 0, 2)) count++
    expect(count).toBe(10)
    expect(steps.move(500, 500, 2)).toBe(false)
    for (let i = 0; i < 50; i++) expect(steps.move(500, 500, 2)).toBe(false)
  })
})
