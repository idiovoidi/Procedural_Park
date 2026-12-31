import { WEAPONS, type WeaponId } from '@core/constants/weapon-config'
import type { Handlings } from '@systems/weapons'
import * as THREE from 'three'
import { BowModel, buildSpearInHand, buildThumper, RifleModel } from './models'

type V3 = readonly [number, number, number]

/** Where each is held, right, up and back of the eye, and how it is turned (pitch, yaw, roll). */
const REST: Record<WeaponId, { at: V3; turn: V3 }> = {
  spear: { at: [0.36, -0.29, -0.4], turn: [0.09, 0.2, 0] },
  bow: { at: [0.24, -0.2, -0.74], turn: [0, 0.08, -0.62] },
  thumper: { at: [0.19, -0.25, -0.42], turn: [0.05, 0.1, 0] },
  rifle: { at: [0.15, -0.205, -0.42], turn: [0.035, 0.065, 0] },
}
/** Drawn back or aimed. */
const READY: Partial<Record<WeaponId, { at: V3; turn: V3 }>> = {
  spear: { at: [0.34, 0.0, 0.12], turn: [-0.02, 0.1, 0.1] },
  bow: { at: [0.19, -0.13, -0.7], turn: [0.015, 0.05, -0.55] },
}
/** The mouth of each gun, in its own space. */
const MUZZLE: Partial<Record<WeaponId, V3>> = {
  thumper: [0, 0.045, -0.74],
  rifle: [0, 0.052, -1],
}

const smooth = (t: number) => t * t * (3 - 2 * t)
const clamp = (t: number) => Math.min(1, Math.max(0, t))

const _pos = new THREE.Vector3()
const _turn = new THREE.Quaternion()
const _euler = new THREE.Euler()

/** The weapon in view: where the hands hold it and how it moves when it is used. */
export class HeldWeapons {
  private readonly groups: Record<WeaponId, THREE.Group>
  private readonly spear = buildSpearInHand()
  private readonly bow = new BowModel()
  private readonly rifle = new RifleModel()
  /** 0 at rest .. 1 just fired; falls off quickly. */
  private kick = 0
  private raised = 0
  private shown: WeaponId | null = null
  private readonly lag = { yaw: 0, pitch: 0, lastYaw: 0, lastPitch: 0 }
  private walk = 0
  private readonly before = new THREE.Vector3()

  constructor(scene: THREE.Scene) {
    this.groups = {
      spear: this.spear.group,
      bow: this.bow.group,
      thumper: buildThumper(),
      rifle: this.rifle.group,
    }
    for (const group of Object.values(this.groups)) {
      group.visible = false
      group.traverse((o) => {
        o.castShadow = false
        o.frustumCulled = false
      })
      scene.add(group)
    }
  }

  public fire(strength = 1): void {
    this.kick = strength
  }

  public hide(): void {
    if (this.shown) this.groups[this.shown].visible = false
    this.shown = null
    this.raised = 0
  }

  /** The mouth of the gun in the world. */
  public muzzle(id: WeaponId): THREE.Vector3 {
    const group = this.groups[id]
    group.updateWorldMatrix(true, false)
    return group.localToWorld(new THREE.Vector3(...(MUZZLE[id] ?? [0, 0, -0.6])))
  }

  /** Move with the view, a little late, and with every step. */
  private follow(dt: number, camera: THREE.Camera): void {
    const { lag } = this
    _euler.setFromQuaternion(camera.quaternion, 'YXZ')
    const turned = Math.atan2(Math.sin(_euler.y - lag.lastYaw), Math.cos(_euler.y - lag.lastYaw))
    const tipped = _euler.x - lag.lastPitch
    lag.lastYaw = _euler.y
    lag.lastPitch = _euler.x
    const ease = Math.exp(-dt * 11)
    lag.yaw = THREE.MathUtils.clamp((lag.yaw + turned) * ease, -0.12, 0.12)
    lag.pitch = THREE.MathUtils.clamp((lag.pitch + tipped) * ease, -0.1, 0.1)
    const step = Math.hypot(camera.position.x - this.before.x, camera.position.z - this.before.z)
    this.before.copy(camera.position)
    if (step < 2) this.walk += step * 1.9
  }

  public show(
    dt: number,
    clock: number,
    id: WeaponId,
    camera: THREE.Camera,
    handling: Handlings
  ): void {
    if (this.shown !== id) {
      this.hide()
      this.shown = id
    }
    this.follow(dt, camera)
    this.raised = Math.min(1, this.raised + dt / WEAPONS.SWAP_S)
    this.kick *= Math.exp(-dt * (id === 'rifle' ? 22 : 9))

    const group = this.groups[id]
    const rest = REST[id]
    const drawn = smooth(handling[id].drawn())
    const ready = READY[id] ?? rest
    const at = rest.at.map((v, i) => v + (ready.at[i] - v) * drawn)
    const turn = rest.turn.map((v, i) => v + (ready.turn[i] - v) * drawn)

    // Breathing, steps, and coming up into view
    at[0] += Math.sin(this.walk) * 0.009
    at[1] += Math.sin(clock * 1.9) * 0.004 - Math.abs(Math.cos(this.walk)) * 0.009
    const down = 1 - smooth(this.raised)
    at[1] -= down * 0.45
    turn[0] -= down * 0.7
    this.moveLikeItself(id, at, turn, handling, clock)

    turn[0] -= this.lag.pitch * 0.7
    turn[1] -= this.lag.yaw * 0.7
    _pos.set(at[0], at[1], at[2]).applyQuaternion(camera.quaternion)
    group.position.copy(camera.position).add(_pos)
    _turn.setFromEuler(_euler.set(turn[0], turn[1], turn[2], 'YXZ'))
    group.quaternion.copy(camera.quaternion).multiply(_turn)
    group.visible = !(id === 'spear' && handling.spear.isAway())
  }

  private moveLikeItself(
    id: WeaponId,
    at: number[],
    turn: number[],
    handling: Handlings,
    clock: number
  ): void {
    const { kick } = this
    if (id === 'spear') {
      const t = handling.spear.thrusting()
      if (t === null) return
      // Out fast, and back at leisure
      const out = t < 0.22 ? smooth(t / 0.22) : 1 - smooth(clamp((t - 0.34) / 0.6))
      at[0] -= out * 0.07
      at[1] += out * 0.05
      at[2] -= out * 0.56
      turn[0] -= out * 0.08
      turn[1] -= out * 0.06
    } else if (id === 'bow') {
      const nocked = handling.bow.left() > 0 && handling.bow.waitShare() < 0.45
      const draw = handling.bow.drawn()
      this.bow.pose(draw - kick * 0.12 * Math.sin(clock * 90), nocked)
      // Full draw trembles a little
      if (draw >= 1) at[1] += Math.sin(clock * 31) * 0.0009
      at[2] -= kick * 0.05
    } else if (id === 'thumper') {
      at[2] += kick * 0.2
      at[1] += kick * 0.045
      turn[0] += kick * 0.42
      // Down to load it, and up again
      const left = handling.thumper.waitShare()
      const load = left > 0 ? smooth(clamp((0.86 - left) / 0.2)) * smooth(clamp(left / 0.18)) : 0
      at[1] -= load * 0.13
      at[0] -= load * 0.05
      turn[0] += load * (0.42 + Math.sin(left * 26) * 0.045)
      turn[2] += load * 0.5
    } else {
      at[2] += kick * 0.045
      turn[0] += kick * 0.035
      const heat = handling.rifle.getHeat()
      const vent = handling.rifle.isTooHot() ? smooth(clamp(heat * 3)) : 0
      at[1] -= vent * 0.05
      turn[2] += vent * 0.6
      turn[0] += vent * 0.12
      this.rifle.pose(heat, kick)
    }
  }
}
