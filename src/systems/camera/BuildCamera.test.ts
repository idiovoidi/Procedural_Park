import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { BuildCamera } from './BuildCamera'

const LIMITS = { minX: -20, maxX: 20, minZ: -20, maxZ: 20 }

function setup(x = 0, z = 0) {
  const eyes = new THREE.PerspectiveCamera(75, 16 / 9, 0.1, 500)
  eyes.position.set(x, 1.6, z)
  const view = new BuildCamera()
  view.setLimits(LIMITS)
  view.start(eyes, x, z, 0, false)
  const settle = () => {
    for (let i = 0; i < 120; i++) view.update(1 / 60, eyes, 0)
  }
  return { eyes, view, settle }
}

describe('BuildCamera', () => {
  it('looks down on the plot, even when the player stands far outside it', () => {
    const { eyes, view, settle } = setup(300, -300)
    settle()
    const focus = view.getFocus()
    expect(focus.x).toBeLessThan(LIMITS.maxX)
    expect(focus.z).toBeGreaterThan(LIMITS.minZ)
    expect(eyes.position.y).toBeGreaterThan(5)
    expect(eyes.getWorldDirection(new THREE.Vector3()).y).toBeLessThan(-0.5)
  })

  it('moves relative to the way it faces', () => {
    const { view, settle } = setup()
    view.move(0, 5)
    settle()
    expect(view.getFocus().z).toBeCloseTo(-5, 1)
    view.turn(Math.PI / 2)
    view.move(0, 5)
    settle()
    expect(view.getFocus().x).toBeCloseTo(-5, 1)
  })

  it('stays near the plot and within its zoom range', () => {
    const { view, settle } = setup()
    view.move(5000, 5000)
    view.zoom(1000)
    settle()
    expect(view.getFocus().x).toBeLessThan(LIMITS.maxX + 20)
    const far = view.getDistance()
    view.zoom(0.0001)
    expect(view.getDistance()).toBeLessThan(far)
    view.zoom(Number.NaN)
    expect(view.getDistance()).toBeGreaterThan(0)
  })

  it('starts from the eyes when it swoops', () => {
    const eyes = new THREE.PerspectiveCamera(75, 1, 0.1, 500)
    eyes.position.set(3, 1.6, 3)
    const view = new BuildCamera()
    view.setLimits(LIMITS)
    view.start(eyes, 0, 0, 0, true)
    view.update(0.001, eyes, 0)
    expect(eyes.position.distanceTo(new THREE.Vector3(3, 1.6, 3))).toBeLessThan(1)
  })
})
