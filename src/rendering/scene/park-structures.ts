import { disposeThreeObject } from '@core/utils'
import type { LampSpot } from '@rendering/world/lamps'
import { worldUniforms } from '@rendering/world/world-uniforms'
import { LAB_SITE, PLAZA_SITE, STORE_SITE } from '@systems/layout/park-sites'
import * as THREE from 'three'
import type { HoloGlobe } from './globe/HoloGlobe'
import type { Scenery } from './scenery-loader'
import type { LabSign } from './structures/experiment-lab'
import type { Structure } from './structures/structure'

/** How high over the lab's plinth its creature floats. */
const LAB_CREATURE_Y = 3.5

export class ParkStructures {
  private scene: THREE.Scene
  private structures: THREE.Group
  private labSign: LabSign | null = null
  private built: Structure[] = []
  private scenery: Scenery | null = null
  private globe: HoloGlobe | null = null
  private plain = false
  /** The creature last named on the lab's sign, kept in case the lab isn't up yet. */
  private labCreature: string | null = null

  constructor(scene: THREE.Scene) {
    this.scene = scene
    this.structures = new THREE.Group()
    this.structures.name = 'ParkStructures'
    this.scene.add(this.structures)
  }

  /** Put the buildings up, once the scenery has downloaded. */
  public buildAll(scenery: Scenery, heightAt: (x: number, z: number) => number) {
    this.scenery = scenery
    const lab = scenery.buildExperimentLab()
    this.labSign = lab.sign
    if (this.labCreature !== null) this.updateLabSign(this.labCreature)
    this.built = [
      scenery.buildMainGate(),
      scenery.buildEntrancePlaza(),
      scenery.buildRangerStation(),
      scenery.buildFoodStore(),
      lab.structure,
    ]
    this.globe = new scenery.HoloGlobe(worldUniforms.uTime, {
      x: PLAZA_SITE.x,
      y: 0,
      z: PLAZA_SITE.z,
      scale: 1,
      onFountain: true,
    })
    this.globe.setPlain(this.plain)
    this.structures.add(this.globe.group)
    this.structures.add(...this.built.map((s) => s.group), scenery.buildBoundaryFence(heightAt))
  }

  /** Every lamp on the buildings, in world space. */
  public getLamps(): LampSpot[] {
    return [...this.built.flatMap((s) => s.lamps), ...(this.globe?.lamps ?? [])]
  }

  /** The globe on the plaza, once it is up. */
  public getGlobe(): HoloGlobe | null {
    return this.globe
  }

  /** Simpler drawing for slow machines. */
  public setPlain(plain: boolean): void {
    this.plain = plain
    this.globe?.setPlain(plain)
  }

  public update(time: number) {
    if (!this.structures.visible) return
    for (const structure of this.built) structure.animate?.(time)
  }

  public getStructures(): THREE.Group {
    return this.structures
  }

  public getLabPosition(): THREE.Vector3 {
    return new THREE.Vector3(LAB_SITE.x, LAB_CREATURE_Y, LAB_SITE.z)
  }

  public updateLabSign(creatureName: string) {
    this.labCreature = creatureName
    if (this.labSign) this.scenery?.drawLabSignText(this.labSign, creatureName)
  }

  public getFoodStorePosition(): THREE.Vector3 {
    return new THREE.Vector3(STORE_SITE.x, 0, STORE_SITE.z)
  }

  public dispose(): void {
    if (this.labSign) {
      this.labSign.texture.dispose()
      this.labSign = null
    }
    this.globe?.dispose()
    this.globe = null
    disposeThreeObject(this.structures)
    this.scene.remove(this.structures)
  }
}
