import { disposeThreeObject } from '@core/utils'
import type { LampSpot } from '@rendering/world/lamps'
import { LAB_SITE, STORE_SITE } from '@systems/layout/park-sites'
import * as THREE from 'three'
import { buildBoundaryFence } from './structures/boundary-fence'
import { buildEntrancePlaza } from './structures/entrance-plaza'
import { buildExperimentLab, drawLabSignText, type LabSign } from './structures/experiment-lab'
import { buildFoodStore } from './structures/food-store'
import { buildMainGate } from './structures/main-gate'
import { buildRangerStation } from './structures/ranger-station'
import type { Structure } from './structures/structure'

/** How high over the lab's plinth its creature floats. */
const LAB_CREATURE_Y = 3.5

export class ParkStructures {
  private scene: THREE.Scene
  private structures: THREE.Group
  private labSign: LabSign | null = null
  private built: Structure[] = []

  constructor(scene: THREE.Scene) {
    this.scene = scene
    this.structures = new THREE.Group()
    this.structures.name = 'ParkStructures'
    this.scene.add(this.structures)
  }

  public buildAll(heightAt: (x: number, z: number) => number) {
    const lab = buildExperimentLab()
    this.labSign = lab.sign
    this.built = [
      buildMainGate(),
      buildEntrancePlaza(),
      buildRangerStation(),
      buildFoodStore(),
      lab.structure,
    ]
    this.structures.add(...this.built.map((s) => s.group), buildBoundaryFence(heightAt))
  }

  /** Every lamp on the buildings, in world space. */
  public getLamps(): LampSpot[] {
    return this.built.flatMap((s) => s.lamps)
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
    if (this.labSign) drawLabSignText(this.labSign, creatureName)
  }

  public getFoodStorePosition(): THREE.Vector3 {
    return new THREE.Vector3(STORE_SITE.x, 0, STORE_SITE.z)
  }

  public dispose(): void {
    if (this.labSign) {
      this.labSign.texture.dispose()
      this.labSign = null
    }
    disposeThreeObject(this.structures)
    this.scene.remove(this.structures)
  }
}
