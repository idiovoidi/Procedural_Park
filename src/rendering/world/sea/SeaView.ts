import { WATER_LEVEL } from '@systems/terrain/terrain-height'
import * as THREE from 'three'
import type { SkyUniforms } from '../sky'
import type { SeaLook } from '../themes'
import { worldUniforms } from '../world-uniforms'
import { SeaFog, SINK, teachWater } from './sea-light'
import { seaUniforms } from './sea-uniforms'

/** Depths between which the diver's lamp comes on, in metres. */
const LAMP_FROM = 22
const LAMP_FULL = 42
const LAMP_REACH = 26
const LAMP_STRENGTH = 5

const _paint = new THREE.Color()

export interface SeaSetting {
  scene: THREE.Scene
  sky: SkyUniforms
  /** What is only seen from above the water: the sky and whatever stands on the horizon. */
  above: THREE.Object3D[]
}

/**
 * The sea's light and air, while the player is on a map in it: which side of the surface the view
 * is on, what colour the water is, and a lamp for the dark.
 */
export class SeaView {
  private readonly look: SeaLook
  private readonly setting: SeaSetting
  private readonly fog = new SeaFog()
  private readonly before: THREE.Scene['fog']
  private readonly water = new THREE.Color()
  private readonly lamp = new THREE.PointLight(0xffffff, 0, LAMP_REACH, 1)
  private under = false

  constructor(look: SeaLook, setting: SeaSetting) {
    teachWater()
    this.look = look
    this.setting = setting
    this.before = setting.scene.fog
    setting.scene.fog = this.fog
    setting.scene.add(this.lamp)
  }

  public isUnder(): boolean {
    return this.under
  }

  /** Call every frame, with the camera where it will draw from. */
  public follow(eye: THREE.Vector3): void {
    const { scene, sky, above } = this.setting
    const night = worldUniforms.uNight.value
    this.under = eye.y < WATER_LEVEL
    this.water.set(this.look.water).lerp(_paint.set(this.look.waterNight), night)

    seaUniforms.uWater.value.copy(this.water)
    seaUniforms.uZenith.value.copy(sky.uZenith.value)
    seaUniforms.uHorizon.value.copy(sky.uHorizon.value)
    seaUniforms.uSun.value.copy(sky.uSun.value).multiplyScalar(1 - 0.8 * night)
    seaUniforms.uSunFrom.value.copy(sky.uSunFrom.value)

    this.fog.set(
      this.under ? this.water : sky.uHorizon.value,
      this.under,
      worldUniforms.uTime.value
    )
    for (const thing of above) thing.visible = !this.under
    scene.background = null
    const air = worldUniforms.uSkyColor.value
    if (this.under) air.copy(this.water)
    else air.copy(sky.uHorizon.value).lerp(sky.uZenith.value, 0.35)

    // The water takes its share of the lamp as if it came from the surface, so give that back
    const depth = Math.max(0, WATER_LEVEL - eye.y)
    const on = Math.min(1, Math.max(0, (depth - LAMP_FROM) / (LAMP_FULL - LAMP_FROM)))
    this.lamp.intensity = LAMP_STRENGTH * on
    const back = (lost: number) => Math.min(9, Math.exp(depth * lost))
    this.lamp.color.setRGB(back(SINK[0]), back(SINK[1]), back(SINK[2]))
    this.lamp.position.copy(eye)
  }

  /** Back to dry land. */
  public leave(): void {
    const { scene, above } = this.setting
    scene.fog = this.before
    for (const thing of above) thing.visible = true
    this.lamp.removeFromParent()
    this.lamp.dispose()
  }
}
