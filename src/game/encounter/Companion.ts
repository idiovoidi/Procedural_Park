import { ENCOUNTER } from '@core/constants/encounter-config'
import { disposeThreeObject } from '@core/utils'
import { type CreatureInstance, spawnCreatureAt } from '@systems/creatures'
import { type Foe, fightingWorth, Partner, type PartnerSenses } from '@systems/encounter'
import type { OwnedCreature } from '@systems/roster'
import * as THREE from 'three'
import { reachOf } from './body'

const { PARTNER } = ENCOUNTER

type Owned = Readonly<OwnedCreature>

const worths = new WeakMap<Owned['genome'], number>()

/** fightingWorth, worked out once for each creature: the bar asks every frame. */
function worthOf(genome: Owned['genome']): number {
  let worth = worths.get(genome)
  if (worth === undefined) {
    worth = fightingWorth(genome)
    worths.set(genome, worth)
  }
  return worth
}

export interface CompanionDeps {
  scene: THREE.Scene
  /** Everyone the player owns. */
  owned: () => ReadonlyArray<Owned>
  /** It has left its pen to come along (or null: whoever was out is back). */
  away: (creatureId: string | null) => void
  groundAt: (x: number, z: number) => number
  canStand: (creature: CreatureInstance, x: number, z: number) => boolean
}

/**
 * The one of the player's own creatures that comes along to a fight: who it is, its body in the
 * world, and how tired each of them still is from last time.
 */
export class Companion {
  private readonly deps: CompanionDeps
  private chosen: string | null = null
  /** How tired they came home: share of strength, and when. */
  private readonly tired = new Map<string, { strength: number; at: number }>()
  private clock = 0
  private out: { id: string; name: string; body: CreatureInstance; mind: Partner } | null = null

  constructor(deps: CompanionDeps) {
    this.deps = deps
  }

  public get body(): CreatureInstance | null {
    return this.out?.body ?? null
  }

  public get mind(): Partner | null {
    return this.out?.mind ?? null
  }

  /** The strongest grown creatures, best first. */
  private choices(): Owned[] {
    return this.deps
      .owned()
      .filter((c) => c.ageStage === 'adult')
      .map((c) => ({ c, worth: worthOf(c.genome) }))
      .sort((a, b) => b.worth - a.worth)
      .slice(0, PARTNER.CHOICES)
      .map(({ c }) => c)
  }

  /** Who would come (or has), and how rested they are. Null if the player has nobody grown up. */
  public who(): { id: string; name: string; genome: Owned['genome']; strength: number } | null {
    const list = this.choices()
    const pick =
      list.find((c) => c.id === this.chosen) ??
      list.find((c) => this.strengthOf(c.id) >= PARTNER.READY_FROM) ??
      list[0]
    if (!pick) return null
    const { id, name, genome } = pick
    return { id, name, genome, strength: this.strengthOf(id) }
  }

  private strengthOf(id: string): number {
    if (this.out?.id === id) return this.out.mind.getStrength()
    const rest = this.tired.get(id)
    if (!rest) return 1
    return Math.min(1, rest.strength + (this.clock - rest.at) * PARTNER.HOME_REST_PER_S)
  }

  /** Someone else instead. */
  public next(): void {
    const list = this.choices()
    if (list.length === 0) return
    const now = list.findIndex((c) => c.id === this.who()?.id)
    this.goHome()
    this.chosen = list[(now + 1) % list.length].id
  }

  /** Whether the one that is out is still the player's: it can be sold or sent off meanwhile. */
  public isOwned(): boolean {
    const id = this.out?.id
    return this.deps.owned().some((c) => c.id === id)
  }

  /** Bring them out beside `at`. False if nobody can come. */
  public come(at: { x: number; z: number }): boolean {
    if (this.out) return true
    const who = this.who()
    if (!who || who.strength < PARTNER.READY_FROM) return false
    const { scene, groundAt, away } = this.deps
    const body = spawnCreatureAt(
      scene,
      new THREE.Vector3(at.x, groundAt(at.x, at.z), at.z),
      who.genome,
      { groundHeightAt: groundAt }
    )
    this.chosen = who.id
    this.out = { id: who.id, name: who.name, body, mind: new Partner(who.genome, who.strength) }
    away(who.id)
    return true
  }

  /** Back to its pen, remembering how tired it is. */
  public goHome(): void {
    const { out } = this
    if (!out) return
    this.tired.set(out.id, { strength: out.mind.getStrength(), at: this.clock })
    this.deps.scene.remove(out.body.group)
    disposeThreeObject(out.body.group)
    this.deps.away(null)
    this.out = null
  }

  /** What the wild one it goes for has to reckon with. */
  public asFoe(): Foe | null {
    const { out } = this
    if (!out || out.mind.getDoing() === 'wornOut') return null
    const { x, z } = out.body.anchor
    return { x, z, reach: reachOf(out.body) }
  }

  public update(
    dt: number,
    now: number,
    camera: THREE.Camera,
    around: Pick<PartnerSenses, 'player' | 'playerFacing' | 'foe'>
  ): void {
    this.clock += dt
    const { out } = this
    if (!out) return
    const { body, mind } = out
    const move = mind.step(dt, {
      ...around,
      self: body.anchor,
      facing: body.group.rotation.y,
      reach: reachOf(body),
      canStand: (x, z) => this.deps.canStand(body, x, z),
    })
    const doing = mind.getDoing()
    const angry = doing === 'closing' || doing === 'lunge' || doing === 'back'
    body.drive = {
      ...move,
      state: doing === 'wornOut' ? 'resting' : angry ? 'territorial' : 'curious',
    }
    body.update(dt, now, camera, [])
  }

  /** Put it right beside the player again. */
  public catchUp(at: { x: number; z: number }): void {
    const { anchor } = this.out?.body ?? {}
    anchor?.set(at.x, this.deps.groundAt(at.x, at.z), at.z)
  }
}
