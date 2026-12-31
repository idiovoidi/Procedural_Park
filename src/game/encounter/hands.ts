import type * as THREE from 'three'
import { buildFoldedCrate } from './crate'
import { buildBlowpipe, buildNetInHand } from './tools'

export type Tool = 'crate' | 'net' | 'dart'
export const TOOLS: readonly Tool[] = ['crate', 'net', 'dart']

const SOON_S = 0.5

/** Where each is held, right, up and back of the eye, and how it is turned. */
const HELD: Record<Tool, { at: [number, number, number]; yaw: number; pitch: number }> = {
  crate: { at: [0.62, -0.42, -1.15], yaw: -0.5, pitch: 0.35 },
  net: { at: [0.56, -0.16, -1], yaw: 0, pitch: 0.12 },
  dart: { at: [0.2, -0.17, -0.62], yaw: 0.06, pitch: 0.05 },
}

/** What the player has in hand, and how long until each tool can be used again. */
export class Hands {
  public tool: Tool = 'crate'
  private readonly held: Record<Tool, THREE.Object3D>
  private readonly waits: Record<Tool, { left: number; whole: number }> = {
    crate: { left: 0, whole: 1 },
    net: { left: 0, whole: 1 },
    dart: { left: 0, whole: 1 },
  }

  constructor(scene: THREE.Scene) {
    this.held = { crate: buildFoldedCrate(), net: buildNetInHand(), dart: buildBlowpipe() }
    this.held.crate.scale.setScalar(0.62)
    for (const thing of Object.values(this.held)) {
      thing.visible = false
      thing.traverse((o) => {
        o.castShadow = false
      })
      scene.add(thing)
    }
  }

  public update(dt: number): void {
    for (const wait of Object.values(this.waits)) wait.left = Math.max(0, wait.left - dt)
  }

  public isReady(tool = this.tool): boolean {
    return this.waits[tool].left <= 0
  }

  /** Close enough to ready that a press now should count. */
  public isSoon(): boolean {
    return this.waits[this.tool].left < SOON_S
  }

  /** `tool` can't be used for `seconds` (or longer, if it already had to wait longer). */
  public wait(tool: Tool, seconds: number): void {
    if (seconds > this.waits[tool].left) this.waits[tool] = { left: seconds, whole: seconds }
  }

  /** 1 just used .. 0 ready. */
  public waitShare(tool: Tool): number {
    const { left, whole } = this.waits[tool]
    return left / whole
  }

  public next(step: number): void {
    const at = TOOLS.indexOf(this.tool)
    this.tool = TOOLS[(at + step + TOOLS.length) % TOOLS.length]
  }

  /** Put the tool in view, or nothing. */
  public show(camera: THREE.Camera | null, clock: number): void {
    for (const tool of TOOLS) {
      const thing = this.held[tool]
      thing.visible = camera !== null && tool === this.tool
      if (!camera || !thing.visible) continue
      const { at, yaw, pitch } = HELD[tool]
      thing.position
        .set(at[0], at[1] + Math.sin(clock * 2.1) * 0.008, at[2])
        .applyQuaternion(camera.quaternion)
        .add(camera.position)
      thing.quaternion.copy(camera.quaternion)
      thing.rotateY(yaw)
      thing.rotateX(pitch)
    }
  }
}
