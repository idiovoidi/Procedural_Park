import type * as THREE from 'three'
import { TOOLS, TOOLSET, type Tool } from './toolset'

const SOON_S = 0.5

/** What the player has in hand, and how long until each tool can be used again. */
export class Hands {
  public tool: Tool = 'crate'
  private readonly held = new Map<Tool, THREE.Object3D>()
  private readonly waits = new Map<Tool, { left: number; whole: number }>()

  constructor(scene: THREE.Scene) {
    for (const tool of TOOLS) {
      const thing = TOOLSET[tool].inHand()
      thing.scale.setScalar(TOOLSET[tool].held.scale ?? 1)
      thing.visible = false
      thing.traverse((o) => {
        o.castShadow = false
      })
      this.held.set(tool, thing)
      scene.add(thing)
    }
  }

  public update(dt: number): void {
    for (const wait of this.waits.values()) wait.left = Math.max(0, wait.left - dt)
  }

  private left(tool: Tool): number {
    return this.waits.get(tool)?.left ?? 0
  }

  public isReady(tool = this.tool): boolean {
    return this.left(tool) <= 0
  }

  /** Close enough to ready that a press now should count. */
  public isSoon(): boolean {
    return this.left(this.tool) < SOON_S
  }

  /** `tool` can't be used for `seconds` (or longer, if it already had to wait longer). */
  public wait(tool: Tool, seconds: number): void {
    if (seconds > this.left(tool)) this.waits.set(tool, { left: seconds, whole: seconds })
  }

  /** 1 just used .. 0 ready. */
  public waitShare(tool: Tool): number {
    return this.left(tool) / (this.waits.get(tool)?.whole ?? 1)
  }

  public next(step: number): void {
    const at = TOOLS.indexOf(this.tool)
    this.tool = TOOLS[(at + step + TOOLS.length) % TOOLS.length]
  }

  /** Put the tool in view, or nothing. */
  public show(camera: THREE.Camera | null, clock: number): void {
    for (const [tool, thing] of this.held) {
      thing.visible = camera !== null && tool === this.tool
      if (!camera || !thing.visible) continue
      const { at, yaw, pitch } = TOOLSET[tool].held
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
