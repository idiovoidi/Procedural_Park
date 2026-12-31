import { WEAPONS } from '@core/constants/weapon-config'
import { Kit } from '@rendering/world/kit'
import type { CreatureInstance } from '@systems/creatures'
import type { Body } from '@systems/encounter'
import * as THREE from 'three'
import { sizeOf } from '../encounter/body'
import type { EncounterEffects } from '../encounter/effects'

const { DEATH } = WEAPONS
const UP = new THREE.Vector3(0, 1, 0)
/** It lies still this long before it starts to go, and flowers take this long to open. */
const STILL_S = 0.9
const OPEN_S = 1.6

const smooth = (t: number) => t * t * (3 - 2 * t)
const clamp = (t: number) => Math.min(1, Math.max(0, t))

/** A ring of small flowers in the creature's own colour. */
function buildFlowers(radius: number, color: THREE.Color, roll: number): THREE.Mesh {
  const kit = new Kit()
  const count = Math.round(9 + radius * 9)
  const hex = color.getHex()
  for (let i = 0; i < count; i++) {
    const turn = i * 2.39996 + roll
    const out = radius * Math.sqrt((i + 0.6) / count)
    const tall = 0.24 + 0.17 * Math.abs(Math.sin(i * 12.9 + roll))
    const [x, z] = [Math.sin(turn) * out, Math.cos(turn) * out]
    const lean = 0.24 * Math.sin(i * 5.1)
    kit.group({ at: [x, 0, z], turn: [lean, turn, 0] }, () => {
      const stem = new THREE.CylinderGeometry(0.006, 0.009, tall, 5)
      kit.shape(stem, { at: [0, tall / 2, 0] }, 0x54793a)
      for (const side of [-1, 1]) {
        const leaf = new THREE.SphereGeometry(1, 6, 5).scale(0.045, 0.006, 0.016)
        const at = [side * 0.035, tall * 0.35, 0] as [number, number, number]
        kit.shape(leaf, { at, turn: [0, 0, side * 0.5] }, 0x5f8841)
      }
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2
        const petal = new THREE.SphereGeometry(1, 7, 5).scale(0.052, 0.01, 0.028)
        const at = [Math.cos(a) * 0.055, tall + 0.008, Math.sin(a) * 0.055] as [
          number,
          number,
          number,
        ]
        kit.shape(petal, { at, turn: [0, -a, 0.32] }, hex)
      }
      kit.shape(new THREE.SphereGeometry(0.024, 8, 6), { at: [0, tall + 0.012, 0] }, 0xf6c945)
    })
  }
  const mesh = kit.build('Flowers')
  mesh.castShadow = false
  return mesh
}

/** A wild creature's end: it lies still, goes up in motes of light, and flowers grow there. */
export class Passing {
  public readonly creature: CreatureInstance
  private readonly scene: THREE.Scene
  private readonly effects: EncounterEffects
  private readonly body: Body
  private readonly color: THREE.Color
  private readonly flowers: THREE.Mesh
  /** Young ones are smaller than grown ones. */
  private readonly size: number
  private age = 0
  private motes = 0
  private gone = false

  constructor(
    scene: THREE.Scene,
    effects: EncounterEffects,
    creature: CreatureInstance,
    body: Body,
    ground: THREE.Vector3
  ) {
    this.scene = scene
    this.effects = effects
    this.creature = creature
    this.size = sizeOf(creature)
    this.body = body
    const { baseHue, saturation } = creature.genome.palette
    this.color = new THREE.Color().setHSL(baseHue % 1, 0.35 + saturation * 0.4, 0.8)
    const petals = new THREE.Color().setHSL(baseHue % 1, 0.45 + saturation * 0.35, 0.66)
    this.flowers = buildFlowers(Math.min(1.6, body.radius * 1.05), petals, creature.genome.seed % 6)
    this.flowers.position.copy(ground)
    this.flowers.scale.setScalar(0.001)
    scene.add(this.flowers)
  }

  /** 'gone' once, when there is nothing left of it; 'over' when the flowers have wilted. */
  public update(dt: number): 'gone' | 'over' | null {
    this.age += dt
    const t = clamp((this.age - STILL_S) / (DEATH.FADES_S - STILL_S))
    if (!this.gone) {
      const size = 1 - smooth(t)
      this.creature.group.scale.setScalar(Math.max(0.001, size * this.size))
      if (t > 0) this.glow(dt, size)
    }
    const open = smooth(clamp((this.age - DEATH.FADES_S * 0.6) / OPEN_S))
    const wilt = smooth(clamp((DEATH.FLOWERS_S - this.age) / 6))
    this.flowers.scale.setScalar(Math.max(0.001, open * wilt))
    if (!this.gone && t >= 1) {
      this.gone = true
      return 'gone'
    }
    return this.age > DEATH.FLOWERS_S ? 'over' : null
  }

  private glow(dt: number, size: number): void {
    const { x, z, low, high, radius } = this.body
    this.motes += dt * (40 + radius * 44)
    for (; this.motes >= 1; this.motes--) {
      const turn = Math.random() * Math.PI * 2
      const out = radius * size * Math.sqrt(Math.random())
      const y = low + (high - low) * size * Math.random()
      const at = new THREE.Vector3(x + Math.sin(turn) * out, y, z + Math.cos(turn) * out)
      this.effects.puff(at, UP, {
        color: this.color,
        count: 1,
        speed: 0.7,
        size: 0.2,
        life: 1.9,
        scatter: 0.5,
        rise: 0.5,
        bright: true,
      })
    }
  }

  public dispose(): void {
    this.scene.remove(this.flowers)
    this.flowers.geometry.dispose()
  }
}
