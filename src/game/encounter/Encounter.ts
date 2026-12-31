import { ENCOUNTER } from '@core/constants/encounter-config'
import { WEAPON_IDS, WEAPONS, type WeaponId } from '@core/constants/weapon-config'
import type { AudioManager } from '@systems/audio'
import type { CameraController } from '@systems/camera'
import type { BehaviorState, CreatureInstance } from '@systems/creatures'
import { createSeededRandom, generateSpeciesName, hashSeed } from '@systems/creatures/genome'
import { getRarityTier } from '@systems/economy'
import {
  type Body,
  catchChance,
  crateCost,
  type Flight,
  type Foe,
  flyStep,
  type Landed,
  type Landing,
  launch,
  type Mood,
  partnerStrikes,
  predict,
  type Senses,
  WildOne,
  wildStrikes,
} from '@systems/encounter'
import type { InputManager } from '@systems/input'
import type { Arsenal } from '@systems/weapons'
import * as THREE from 'three'
import { Passing, TRUST_LOST, WeaponRack, Weapons, WORDS } from '../weapons'
import { ThrowArc } from './arc'
import { type BoardView, CrateBoard } from './board'
import { bodyOf, middleOf, noteSize, reachOf, shapeOf, sizeOf } from './body'
import { Companion, type CompanionDeps } from './Companion'
import { CrateRound } from './catching'
import { EncounterEffects } from './effects'
import { Hands } from './hands'
import { KitBar, type Slot } from './kitbar'
import { type Mark, MarkSprite } from './marks'
import { FightTags } from './tags'
import { disposeBuilt, NetDrape } from './tools'
import { TOOLS, TOOLSET, type Tool } from './toolset'

const { THROW, KIT, FIGHT, PARTNER, COST, MOOD } = ENCOUNTER

/** How far around the player wild creatures take part. */
const NEAR_M = 34
/** And this far a shot can still hit. */
const SHOT_M = 60
/** Smaller than any young one that is out and about. */
const SMALLEST = 0.4
/** A creature this near is shown on the board even while the line misses it. */
const FOCUS_M = 26
/** A net that is thrown off falls away in this long; a hit shows in the body for this long. */
const FLING_S = 0.5
const FLINCH_S = 0.22

export interface EncounterDeps {
  scene: THREE.Scene
  camera: CameraController
  input: InputManager
  audio: AudioManager
  /** Wild creatures that can be seen right now. */
  creatures: () => CreatureInstance[]
  groundAt: (x: number, z: number) => number
  canStand: (creature: CreatureInstance, x: number, z: number) => boolean
  /** Trust as a share of what it takes to walk in, 0..1. */
  trust: (creature: CreatureInstance) => number
  /** Why it can't be taken from where it lives, or null. */
  refusal: (creature: CreatureInstance) => string | null
  loseTrust: (creature: CreatureInstance, amount: number) => void
  coins: () => number
  pay: (coins: number, why: string) => void
  toast: (message: string) => void
  /** The crate has latched: it is the player's now. */
  caught: (creature: CreatureInstance) => void
  /** Take it out of the world. */
  remove: (creature: CreatureInstance) => void
  /** Creatures that belong to a park, the player's or a friend's, and are drawn right now. */
  tame: () => CreatureInstance[]
  arsenal: Arsenal
  /** A weapon hit a wild creature that lives on. */
  hurt: (creature: CreatureInstance) => void
  /** A wild creature has died. It is taken out of the world a little later. */
  died: (creature: CreatureInstance) => void
  owned: CompanionDeps['owned']
  away: CompanionDeps['away']
}

/** The badge over a creature's head, by mood. */
const MARK: Partial<Record<Mood, Mark>> = {
  wary: 'noticed',
  windup: 'charge',
  charging: 'charge',
  winded: 'wornOut',
  wornOut: 'wornOut',
}

interface Thrown {
  flight: Flight
  mesh: THREE.Object3D
  carry: number
}

const STATE: Record<Mood, BehaviorState> = {
  calm: 'idle',
  wary: 'curious',
  fleeing: 'fleeing',
  fighting: 'territorial',
  netted: 'hiding',
  windup: 'territorial',
  charging: 'territorial',
  winded: 'resting',
  wornOut: 'resting',
  crated: 'hiding',
  dead: 'resting',
}

const WATCHING = {
  shy: 'Nervous, about to run',
  curious: 'Watching you',
  playful: 'Ready to play chase',
  aggressive: 'Sizing you up',
  territorial: 'Guarding its ground',
} as const

const DOING: Partial<Record<Mood, string>> = {
  calm: "Hasn't noticed you",
  fleeing: 'Running off',
  fighting: 'Fighting back',
  netted: 'Held by your net',
  windup: 'About to charge: step aside!',
  charging: 'Charging!',
  winded: 'Out of breath: throw now',
  wornOut: 'Worn out: throw a crate',
  crated: 'In the crate',
  dead: 'Gone',
}

/** The same with a weapon in hand. */
const ARMED: Partial<Record<Mood, string>> = {
  winded: 'Dazed: hits count for more',
  wornOut: 'Worn out: you can still crate it',
}

const _look = new THREE.Vector3()
const _hand = new THREE.Vector3()
const _tag = new THREE.Vector3()

/**
 * The catching kit in the player's hands (crate, net, sleep darts), the creature that comes along
 * to help, and what the wild ones nearby make of it all. The rules are in systems/encounter; this
 * moves things and shows them.
 */
export class Encounter {
  private readonly deps: EncounterDeps
  private readonly wilds = new Map<CreatureInstance, WildOne>()
  private readonly drives = new Map<CreatureInstance, CreatureInstance['drive']>()
  private readonly marks = new Map<CreatureInstance, MarkSprite>()
  private readonly nets = new Map<CreatureInstance, { drape: NetDrape; age: number; off: number }>()
  private readonly flinches = new Map<CreatureInstance, number>()
  private readonly arc: ThrowArc
  private readonly board = new CrateBoard()
  private readonly bar: KitBar
  private readonly tags = new FightTags()
  private readonly effects: EncounterEffects
  private readonly hands: Hands
  private readonly companion: Companion
  private readonly weapons: Weapons
  private readonly rack: WeaponRack
  private readonly passing = new Set<Passing>()
  private out = false
  private hasThrown = false
  private eager = false
  private readonly thrown = new Set<Thrown>()
  private shut: CrateRound | null = null
  private shove: { x: number; z: number; t: number } | null = null
  private clock = 0
  private target: CreatureInstance | null = null
  /** The wild creature the player's own was sent at, and the dice of that fight. */
  private prey: { creature: CreatureInstance; rand: () => number } | null = null
  private lying = 0

  constructor(deps: EncounterDeps) {
    this.deps = deps
    this.arc = new ThrowArc(deps.scene)
    this.effects = new EncounterEffects(deps.scene)
    this.hands = new Hands(deps.scene)
    this.companion = new Companion(deps)
    this.bar = new KitBar((slot) => this.useSlot(slot))
    this.weapons = new Weapons({
      ...deps,
      effects: this.effects,
      arc: this.arc,
      targets: () => this.bodies(SHOT_M),
      tame: () => this.tameBodies(),
      wild: (creature) => this.wild(creature),
      struck: (creature, wild, lost, strong) => {
        this.weakened(creature, wild, lost, strong ? 'big' : 'plain', TRUST_LOST)
        if (wild.getMood() !== 'dead') deps.hurt(creature)
      },
    })
    this.rack = new WeaponRack({ ...deps, take: (id) => this.takeWeapon(id) })
    window.addEventListener('pointerdown', this.onPointerDown)
    window.addEventListener('wheel', this.onWheel, { passive: true })
  }

  // ---- What the player does --------------------------------------------------------------------

  public isOut(): boolean {
    return this.out
  }

  /** A crate is in the air or shut around something. */
  public isBusy(): boolean {
    return this.shut !== null || this.isFlying('crate')
  }

  private isFlying(tool: Tool): boolean {
    return [...this.thrown].some((t) => t.flight.what === tool)
  }

  public takeOut(): void {
    this.out = true
    this.hands.tool = 'crate'
    this.hands.wait('crate', 0.15)
  }

  public putAway(): void {
    if (!this.out) return
    this.out = false
    this.eager = false
    this.target = null
    this.arc.hide()
    this.board.show(null)
    this.bar.show(null)
    this.hands.show(null, 0)
    this.weapons.putDown()
    this.sendHome()
  }

  /** Throw or shoot what is in hand. */
  public use(): void {
    if (!this.out) return
    if (this.weapons.inHand()) {
      this.weapons.press()
      return
    }
    const { hands, deps } = this
    const { tool } = hands
    if (tool === 'crate' && this.isBusy()) return
    // Pressed a moment early: it goes as soon as it can
    this.eager = !hands.isReady() && hands.isSoon()
    if (!hands.isReady()) return
    const { price, paidAs, missile, again, label } = TOOLSET[tool]
    if (deps.coins() < price) {
      deps.toast(`❌ A ${label.toLowerCase()} costs 🪙 ${price}`)
      return
    }
    if (paidAs) deps.pay(price, paidAs)
    const mesh = missile()
    deps.scene.add(mesh)
    const flight = this.aim()
    mesh.position.copy(flight.at as THREE.Vector3)
    this.thrown.add({ flight, mesh, carry: 0 })
    hands.wait(tool, again)
    this.hasThrown = true
  }

  public pick(tool: Tool): void {
    this.weapons.putDown()
    this.hands.tool = tool
    this.eager = false
  }

  /** A weapon in hand instead of the kit, or the rack if the player doesn't own it yet. */
  public takeWeapon(id: WeaponId): void {
    if (!this.deps.arsenal.has(id)) {
      this.rack.open()
      return
    }
    if (!this.out) this.takeOut()
    this.eager = false
    this.hands.show(null, 0)
    this.weapons.take(id)
  }

  /** The next thing along, tools first and then the weapons the player owns. */
  public next(step = 1): void {
    const all = [...TOOLS, ...this.deps.arsenal.list()]
    const at = all.indexOf(this.weapons.inHand() ?? this.hands.tool)
    const to = all[(at + Math.sign(step) + all.length) % all.length]
    if (isTool(to)) this.pick(to)
    else this.takeWeapon(to)
  }

  /** A tap on a weapon's slot. Small screens have one for all: each tap brings the next, then the rack. */
  private tapWeapon(id: WeaponId): void {
    const mine = this.deps.arsenal.list()
    const next = mine[mine.indexOf(id) + 1]
    if (this.weapons.inHand() !== id) this.takeWeapon(id)
    else if (next) this.takeWeapon(next)
    else if (mine.length < WEAPON_IDS.length) this.rack.open()
    else this.takeWeapon(mine[0])
  }

  /** A number key while the kit is out. False if it means nothing here. */
  public pressNumber(key: string): boolean {
    if (!this.out) return false
    const n = Number(key)
    if (n >= 1 && n <= TOOLS.length) this.pick(TOOLS[n - 1])
    else if (n > TOOLS.length && n <= TOOLS.length + WEAPON_IDS.length)
      this.takeWeapon(WEAPON_IDS[n - 1 - TOOLS.length])
    else if (n === 8) this.rack.open()
    else if (n === 9) this.swap()
    return true
  }

  private useSlot(slot: Slot): void {
    if (slot === 'partner') this.send()
    else if (slot === 'swap') this.swap()
    else if (slot === 'away') this.putAway()
    else if (slot === 'rack') this.rack.open()
    else if (isTool(slot)) this.pick(slot)
    else this.tapWeapon(slot)
  }

  private onPointerDown = (e: PointerEvent): void => {
    // Without the mouse captured, a click is for the game window or a button
    if (!this.out || !this.deps.input.isPointerLocked()) return
    if (e.button === 0) this.use()
    else if (e.button === 2) this.putAway()
  }

  private onWheel = (e: WheelEvent): void => {
    if (this.out && this.deps.input.isPointerLocked() && e.deltaY !== 0) this.next(e.deltaY)
  }

  /** What `creature` is up to, for whoever runs a fight. */
  public wild(creature: CreatureInstance): WildOne {
    let wild = this.wilds.get(creature)
    if (!wild) {
      noteSize(creature)
      wild = new WildOne(creature.genome)
      this.wilds.set(creature, wild)
    }
    return wild
  }

  // ---- The player's own creature ---------------------------------------------------------------

  /** Send it at the wild one in view; again calls it back. */
  public send(): void {
    if (!this.out) return
    const { companion, deps } = this
    const who = companion.who()
    if (!who) {
      deps.toast('❌ Nobody to bring yet: catch a creature first, or let one grow up')
      return
    }
    const target = this.focus()
    const wasOut = companion.mind !== null
    if (!wasOut) {
      if (!companion.come(this.besidePlayer())) {
        deps.toast(`❌ ${who.name} is still worn out. Bring someone else, or give it a while`)
        return
      }
      this.lying = 0
      this.arrive()
    }
    if (companion.mind?.getDoing() === 'wornOut') return
    if (!target || target === this.shut?.creature || (wasOut && target === this.prey?.creature)) {
      this.prey = null
      return
    }
    if (deps.trust(target) >= 1) {
      this.prey = null
      deps.toast('🤝 That one trusts you: no need to fight it')
      return
    }
    companion.mind?.engage()
    const seed = hashSeed(target.genome.seed, who.genome.seed)
    this.prey = { creature: target, rand: createSeededRandom(seed) }
    this.wild(target)
    if (companion.body) deps.audio.speak(who.genome, 'call', companion.body.group.position)
  }

  /** Someone else instead. */
  private swap(): void {
    const { companion } = this
    const wasOut = companion.mind !== null
    this.sendHome()
    companion.next()
    if (wasOut && companion.come(this.besidePlayer())) this.arrive()
  }

  private arrive(): void {
    const { body } = this.companion
    if (body) this.effects.dust(this.feet(body), shapeOf(body).width / 2, 22)
  }

  private sendHome(): void {
    this.prey = null
    const { body } = this.companion
    if (!body) return
    this.effects.dust(this.feet(body), shapeOf(body).width / 2, 22)
    this.flinches.delete(body)
    this.companion.goHome()
  }

  private besidePlayer(): { x: number; z: number } {
    const { camera } = this.deps
    const { x, z } = camera.getPlayerPosition()
    const yaw = camera.getYaw()
    // On the left, a step ahead, so you see it arrive
    const [side, ahead] = [1.9, 1.6]
    return {
      x: x - Math.cos(yaw) * side - Math.sin(yaw) * ahead,
      z: z + Math.sin(yaw) * side - Math.cos(yaw) * ahead,
    }
  }

  private moveCompanion(dt: number): void {
    const { companion, deps } = this
    const { body, mind } = companion
    if (body && !companion.isOwned()) this.sendHome()
    const player = deps.camera.getPlayerPosition()
    const prey = this.prey?.creature
    const wild = prey && this.wilds.get(prey)
    if (
      prey &&
      (!wild || Math.hypot(prey.anchor.x - player.x, prey.anchor.z - player.z) > PARTNER.GIVE_UP_M)
    )
      this.prey = null
    const mood = wild?.getMood()
    const foe =
      this.prey && prey
        ? {
            x: prey.anchor.x,
            z: prey.anchor.z,
            reach: reachOf(prey),
            down: mood === 'wornOut' || mood === 'crated' || mood === 'dead',
          }
        : null
    const playerFacing = deps.camera.getYaw() + Math.PI
    companion.update(dt, this.clock, deps.camera.camera, { player, playerFacing, foe })
    if (!body || !mind || companion.body !== body) return

    for (const event of mind.takeEvents()) {
      if (event === 'lost') {
        companion.catchUp(this.besidePlayer())
        this.arrive()
      } else if (event === 'wornOut') {
        this.prey = null
        this.effects.dust(this.feet(body), shapeOf(body).width / 2, 18)
        deps.audio.speak(body.genome, 'startled', body.group.position)
        deps.toast(`⚠️ ${companion.who()?.name ?? 'It'} is worn out and goes home to rest`)
      } else if (this.prey && prey && wild) this.partnerHits(body, prey, wild)
    }
    if (mind.getDoing() === 'wornOut') {
      this.lying += dt
      if (this.lying > PARTNER.LIES_S) this.sendHome()
    }
  }

  private partnerHits(body: CreatureInstance, prey: CreatureInstance, wild: WildOne): void {
    const { mind } = this.companion
    if (!mind || !this.prey) return
    const hit = partnerStrikes(mind, wild, this.prey.rand)
    const lost = hit ? wild.hurt(hit.damage, body.anchor, prey.anchor) : 0
    if (lost > 0) this.deps.loseTrust(prey, (lost / wild.stats.maxHp) * FIGHT.TRUST_LOST)
    this.showHit(body, prey, hit && { ...hit, damage: lost }, false)
  }

  private wildHits(creature: CreatureInstance, wild: WildOne): void {
    const { mind, body } = this.companion
    if (!mind || !body || this.prey?.creature !== creature) return
    const hit = wildStrikes(wild, mind, this.prey.rand)
    const lost = hit ? mind.hurt(hit.damage) : 0
    this.showHit(creature, body, hit && { ...hit, damage: lost }, true)
  }

  /** Sparks, a flinch and the number, where the blow lands. */
  private showHit(
    by: CreatureInstance,
    on: CreatureInstance,
    hit: Landed | null,
    mine: boolean
  ): void {
    if (hit && hit.damage <= 0) return
    const { camera } = this.deps.camera
    const [from, to] = [bodyOf(by), bodyOf(on)]
    const away = Math.hypot(from.x - to.x, from.z - to.z) || 1
    const at = new THREE.Vector3(
      to.x + ((from.x - to.x) / away) * to.radius,
      to.low + (to.high - to.low) * 0.55,
      to.z + ((from.z - to.z) / away) * to.radius
    )
    const top = _tag.set(to.x, to.high, to.z)
    if (!hit) {
      this.tags.pop('Dodged', 'plain', top, camera)
      return
    }
    const strong = hit.crit || hit.open
    this.effects.sparks(at, strong ? 1.4 : 0.6)
    if (strong) this.effects.dust(this.feet(on), to.radius, 10)
    this.flinches.set(on, FLINCH_S)
    this.tags.pop(
      String(Math.max(1, Math.round(hit.damage))),
      mine ? 'mine' : strong ? 'big' : 'plain',
      top,
      camera
    )
  }

  private moveFlinches(dt: number): void {
    for (const [creature, left] of this.flinches) {
      const t = Math.max(0, left - dt)
      if (creature !== this.shut?.creature) {
        const squash = Math.sin((t / FLINCH_S) * Math.PI) * 0.16
        const size = sizeOf(creature)
        const wide = size * (1 + squash * 0.6)
        creature.group.scale.set(wide, size * (1 - squash), wide)
      }
      if (t > 0) this.flinches.set(creature, t)
      else this.flinches.delete(creature)
    }
  }

  // ---- Every frame -----------------------------------------------------------------------------

  public update(dt: number): void {
    this.clock += dt
    this.hands.update(dt)
    const { camera, input } = this.deps
    if (this.out && (camera.getMode() !== 'freeroam' || input.getPadLayout() !== 'walk'))
      this.putAway()
    this.moveWild(dt)
    this.moveCompanion(dt)
    this.moveNets(dt)
    for (const thrown of [...this.thrown]) this.moveThrown(dt, thrown)
    this.weapons.update(dt, this.clock, this.out)
    this.movePassing(dt)
    this.moveShut(dt)
    this.moveFlinches(dt)
    this.moveShove(dt)
    this.effects.update(dt)
    if (this.eager && this.hands.isReady()) this.use()
    this.showTags()
    if (this.out) this.showAim()
  }

  /** Leave everything as it is now: the player is off to another map. */
  public clear(): void {
    const { shut } = this
    if (shut) {
      // A crate that was going to hold still does
      if (shut.holds) {
        if (!shut.isLatched()) this.keep(shut)
        this.deps.remove(shut.creature)
      }
      shut.dispose()
      this.shut = null
    }
    for (const thrown of this.thrown) this.drop(thrown)
    this.weapons.clear()
    for (const passing of this.passing) {
      if (this.wilds.get(passing.creature)?.getMood() === 'dead') this.deps.remove(passing.creature)
      passing.dispose()
    }
    this.passing.clear()
    for (const creature of [...this.wilds.keys()]) this.forget(creature)
    this.shove = null
    this.putAway()
    this.effects.clear()
    this.tags.clear()
  }

  // ---- Wild creatures --------------------------------------------------------------------------

  private moveWild(dt: number): void {
    const { camera } = this.deps
    const player = camera.getPlayerPosition()
    if (this.out)
      for (const creature of this.deps.creatures()) {
        const { x, z } = creature.anchor
        if (Math.hypot(x - player.x, z - player.z) > NEAR_M || this.wilds.has(creature)) continue
        // One still coming out of its den has yet to reach its size
        if (creature.group.scale.y >= SMALLEST) this.wild(creature)
      }

    const present = new Set(this.wilds.size > 0 ? this.deps.creatures() : [])
    const fighter: Foe | null = this.prey ? this.companion.asFoe() : null
    for (const [creature, wild] of this.wilds) {
      if (!present.has(creature) && creature !== this.shut?.creature) {
        this.forget(creature)
        continue
      }
      const senses: Senses = {
        self: creature.anchor,
        facing: creature.group.rotation.y,
        player,
        running: camera.isSprint(),
        // One that trusts the player isn't bothered by a crate
        threat: this.out && this.deps.trust(creature) < 1,
        foe: creature === this.prey?.creature ? fighter : null,
        reach: reachOf(creature),
        canStand: (x, z) => this.deps.canStand(creature, x, z),
      }
      const move = wild.step(dt, senses)
      this.hear(creature, wild)
      const mood = wild.getMood()
      if (mood === 'calm') {
        this.letGo(creature)
        if (!this.flinches.has(creature)) noteSize(creature)
      } else {
        creature.drive = { ...move, state: STATE[mood] }
        this.drives.set(creature, creature.drive)
      }
      this.showMark(dt, creature, MARK[mood] ?? (wild.isDrowsy() ? 'wornOut' : null))
      if (wild.isSettled() && !this.out) this.forget(creature)
    }
  }

  private showMark(dt: number, creature: CreatureInstance, mark: Mark | null): void {
    let sprite = this.marks.get(creature)
    if (!sprite) {
      if (!mark) return
      sprite = new MarkSprite(this.deps.scene)
      this.marks.set(creature, sprite)
    }
    const { x, z, high } = bodyOf(creature)
    sprite.update(dt, mark, _hand.set(x, high, z), this.deps.camera.camera.position)
  }

  /** Hand it back to whoever moves it otherwise. Only takes off a drive that was put on here. */
  private letGo(creature: CreatureInstance): void {
    const mine = this.drives.get(creature)
    if (mine && creature.drive === mine) creature.drive = null
    this.drives.delete(creature)
  }

  /** It is itself again, or gone. */
  private forget(creature: CreatureInstance): void {
    this.letGo(creature)
    this.wilds.delete(creature)
    this.marks.get(creature)?.dispose()
    this.marks.delete(creature)
    this.nets.get(creature)?.drape.dispose()
    this.nets.delete(creature)
    if (this.flinches.delete(creature)) creature.group.scale.setScalar(sizeOf(creature))
    if (this.prey?.creature === creature) this.prey = null
  }

  private hear(creature: CreatureInstance, wild: WildOne): void {
    const { audio, toast } = this.deps
    for (const event of wild.takeEvents()) {
      const at = creature.group.position
      const wide = shapeOf(creature).width / 2
      switch (event) {
        case 'windup':
          audio.speak(creature.genome, 'angry', at)
          this.effects.dust(this.feet(creature), wide, 10)
          break
        case 'fled':
          audio.speak(creature.genome, 'startled', at)
          this.effects.dust(this.feet(creature), wide, 12)
          break
        case 'charged':
        case 'freed':
          this.effects.dust(this.feet(creature), wide, 12)
          break
        case 'struck':
          this.wildHits(creature, wild)
          break
        case 'bumped': {
          const player = this.deps.camera.getPlayerPosition()
          const away = Math.hypot(player.x - at.x, player.z - at.z) || 1
          this.shove = { x: (player.x - at.x) / away, z: (player.z - at.z) / away, t: 0 }
          this.eager = false
          for (const tool of TOOLS) this.hands.wait(tool, MOOD.FUMBLE_S)
          this.weapons.fumble()
          if (this.out) toast('⚠️ It knocked you back! Step aside when it crouches')
          break
        }
        case 'wornOut':
          this.weapons.holdFire()
          audio.speak(creature.genome, 'startled', at, 0.6)
          this.effects.dust(this.feet(creature), wide, 18)
          break
        case 'died':
          this.die(creature)
          break
      }
    }
  }

  /** A weapon went on after it lay down: it is gone, and the others saw it. */
  private die(creature: CreatureInstance): void {
    const { deps } = this
    const body = bodyOf(creature)
    this.flinches.delete(creature)
    this.nets.get(creature)?.drape.dispose()
    this.nets.delete(creature)
    if (this.prey?.creature === creature) this.prey = null
    this.passing.add(new Passing(deps.scene, this.effects, creature, body, this.feet(creature)))
    deps.audio.speak(creature.genome, 'startled', creature.group.position, 0.4)
    deps.died(creature)
    const player = deps.camera.getPlayerPosition()
    for (const other of deps.creatures()) {
      const { x, z } = other.anchor
      const near = Math.hypot(x - body.x, z - body.z) < WEAPONS.DEATH.SEEN_M
      if (other === creature || !near || other.group.scale.y < SMALLEST) continue
      deps.loseTrust(other, WEAPONS.DEATH.SEEN_TRUST)
      this.wild(other).alarm(player, other.anchor)
    }
  }

  private movePassing(dt: number): void {
    for (const passing of this.passing) {
      const news = passing.update(dt)
      if (news === 'gone') {
        this.forget(passing.creature)
        this.deps.remove(passing.creature)
      } else if (news === 'over') {
        passing.dispose()
        this.passing.delete(passing)
      }
    }
  }

  private feet(creature: CreatureInstance): THREE.Vector3 {
    const { x, z } = middleOf(creature)
    return new THREE.Vector3(x, this.deps.groundAt(x, z), z)
  }

  private moveShove(dt: number): void {
    const { shove } = this
    if (!shove) return
    const { camera } = this.deps
    const left = 1 - shove.t / MOOD.SHOVE_S
    shove.t += dt
    const step = (MOOD.SHOVE_M / MOOD.SHOVE_S) * 2 * Math.max(0, left) * dt
    const at = camera.getPlayerPosition()
    if (camera.getMode() === 'freeroam')
      camera.teleport(at.x + shove.x * step, at.z + shove.z * step)
    if (shove.t >= MOOD.SHOVE_S) this.shove = null
  }

  // ---- Throwing --------------------------------------------------------------------------------

  private aim(): Flight {
    const { camera } = this.deps.camera
    camera.getWorldDirection(_look)
    _hand.set(0.22, -0.18, -0.4).applyQuaternion(camera.quaternion).add(camera.position)
    return launch(_hand, _look, this.hands.tool)
  }

  private bodies(within = NEAR_M): Array<readonly [CreatureInstance, Body]> {
    const { camera, creatures } = this.deps
    const { x, z } = camera.getPlayerPosition()
    return creatures()
      .filter((c) => c !== this.shut?.creature && this.wilds.get(c)?.getMood() !== 'dead')
      .filter((c) => Math.hypot(c.anchor.x - x, c.anchor.z - z) < within)
      .map((c) => [c, bodyOf(c)] as const)
  }

  private tameBodies(): Array<readonly [CreatureInstance, Body]> {
    const { x, z } = this.deps.camera.getPlayerPosition()
    return this.deps
      .tame()
      .filter(({ group: { position: p } }) => Math.hypot(p.x - x, p.z - z) < SHOT_M)
      .map((c) => [c, bodyOf(c)] as const)
  }

  private moveThrown(dt: number, thrown: Thrown): void {
    const { flight, mesh } = thrown
    thrown.carry += dt
    const bodies = this.bodies()
    let landing: Landing<CreatureInstance> | null = null
    while (!landing && thrown.carry >= THROW.STEP_S) {
      thrown.carry -= THROW.STEP_S
      landing = flyStep(flight, this.deps.groundAt, bodies)
    }
    const { at, what } = flight
    const { fly, missed, heard, dust } = TOOLSET[what]
    mesh.position.set(at.x, at.y, at.z)
    fly(mesh, flight)
    if (!landing) return

    this.drop(thrown)
    const spot = new THREE.Vector3(at.x, at.y, at.z)
    if (landing.on === 'creature') {
      this.hits[what](landing.target, this.wild(landing.target), spot)
      return
    }
    this.effects.dust(spot, dust.radius, dust.count)
    this.hands.wait(what, missed)
    // It made a noise: whatever is close by looks up
    const player = this.deps.camera.getPlayerPosition()
    for (const [creature, wild] of this.wilds)
      if (creature.group.position.distanceTo(spot) < heard) wild.startle(player, creature.anchor)
  }

  /** What each tool does to the creature it hits. */
  private readonly hits: Record<
    Tool,
    (creature: CreatureInstance, wild: WildOne, spot: THREE.Vector3) => void
  > = {
    crate: (creature, wild, spot) => {
      const refusal = this.deps.refusal(creature)
      if (refusal) {
        this.deps.toast(`❌ ${refusal}`)
        this.hands.wait('crate', THROW.RETURN_S)
        this.effects.dust(spot, 0.3, 10)
        return
      }
      const chance = this.chance(creature)
      this.nets.get(creature)?.drape.dispose()
      this.nets.delete(creature)
      this.shut?.dispose()
      const at = this.feet(creature)
      this.shut = new CrateRound(this.deps.scene, this.effects, creature, wild, chance, at)
      this.effects.sparks(spot, 0.7)
    },
    net: (creature, wild) => {
      this.hands.wait('net', KIT.NET_AGAIN_S)
      this.effects.dust(this.feet(creature), shapeOf(creature).width / 2, 14)
      if (!wild.net()) return
      this.nets.get(creature)?.drape.dispose()
      const drape = new NetDrape(shapeOf(creature))
      this.deps.scene.add(drape.group)
      this.nets.set(creature, { drape, age: 0, off: 0 })
      this.deps.audio.speak(creature.genome, 'startled', creature.group.position)
    },
    dart: (creature, wild, spot) => {
      this.effects.sparks(spot, 0.3)
      const player = this.deps.camera.getPlayerPosition()
      this.weakened(creature, wild, wild.dart(player, creature.anchor))
    },
  }

  /** The player took `lost` of its strength: the flinch, the number, and what it thinks of that. */
  private weakened(
    creature: CreatureInstance,
    wild: WildOne,
    lost: number,
    tone: 'plain' | 'big' = 'plain',
    trust: number = FIGHT.TRUST_LOST
  ): void {
    if (lost <= 0) return
    this.deps.loseTrust(creature, (lost / wild.stats.maxHp) * trust)
    this.flinches.set(creature, FLINCH_S)
    const { x, z, high } = bodyOf(creature)
    const damage = String(Math.max(1, Math.round(lost)))
    this.tags.pop(damage, tone, _tag.set(x, high, z), this.deps.camera.camera)
  }

  private moveNets(dt: number): void {
    for (const [creature, net] of this.nets) {
      net.age += dt
      const { drape } = net
      if (net.off === 0 && this.wilds.get(creature)?.getMood() === 'netted') {
        drape.group.position.copy(this.feet(creature))
        drape.group.rotation.y = creature.group.rotation.y
        drape.strain(net.age)
        continue
      }
      net.off += dt
      drape.fling(net.off / FLING_S)
      if (net.off < FLING_S) continue
      drape.dispose()
      this.nets.delete(creature)
    }
  }

  private drop(thrown: Thrown): void {
    disposeBuilt(thrown.mesh)
    this.thrown.delete(thrown)
  }

  private chance(creature: CreatureInstance): number {
    const state = this.wild(creature).catchState(this.deps.trust(creature))
    return catchChance(creature.genome, state)
  }

  // ---- The crate round a creature ----------------------------------------------------------------

  private moveShut(dt: number): void {
    const { shut } = this
    if (!shut) return
    const news = shut.update(dt)
    if (news === 'latched') this.keep(shut)
    else if (news === 'burst') this.breakOut(shut)
    else if (news === 'over') {
      shut.dispose()
      this.shut = null
      if (!shut.holds) return
      this.forget(shut.creature)
      this.deps.remove(shut.creature)
    }
  }

  /** The latch drops. */
  private keep(shut: CrateRound): void {
    const top = shut.at.clone()
    top.y += shut.radius * 1.2
    this.effects.sparks(top, 1.3, true)
    this.deps.pay(crateCost('holds'), 'Transport crate')
    this.putAway()
    this.deps.caught(shut.creature)
  }

  private breakOut({ creature, wild, at, radius }: CrateRound): void {
    const middle = at.clone()
    middle.y += radius
    this.effects.sparks(middle, 1.2)
    this.effects.dust(at, radius, 26)
    this.deps.pay(crateCost('bursts'), 'Crate repair')
    this.deps.loseTrust(creature, COST.BURST_TRUST)
    wild.breakOut(this.deps.camera.getPlayerPosition(), creature.anchor)
    this.companion.mind?.engage()
    this.deps.toast(
      wild.isSpooked()
        ? `⚠️ It broke out and is spooked now: give it a minute (repair 🪙 ${COST.BURST})`
        : `⚠️ It broke out! (repair 🪙 ${COST.BURST})`
    )
  }

  // ---- What the player sees ----------------------------------------------------------------------

  private showTags(): void {
    const { tags, companion } = this
    const { camera } = this.deps.camera
    const eye = camera.position
    tags.begin()
    for (const [creature, wild] of this.wilds) {
      const fights = creature === this.prey?.creature || wild.getStrength() < 0.995
      const mood = wild.getMood()
      if (!fights || mood === 'crated' || mood === 'dead') continue
      if (creature.group.position.distanceTo(eye) > NEAR_M) continue
      const { x, z, high } = bodyOf(creature)
      const at = _tag.set(x, high + 0.12, z)
      // Worn out, a weapon goes for what is left of its life: the bar shows that instead
      const life = mood === 'wornOut' && (wild.getLife() < 1 || this.weapons.inHand() !== null)
      tags.bar(creature, life ? wild.getLife() : wild.getStrength(), false, at, camera, life)
    }
    if (companion.body && companion.mind && (this.prey || companion.mind.getStrength() < 0.995)) {
      const { x, z, high } = bodyOf(companion.body)
      const at = _tag.set(x, high + 0.12, z)
      tags.bar(companion.body, companion.mind.getStrength(), true, at, camera)
    }
    tags.end()
  }

  private showAim(): void {
    const { hands } = this
    const { camera } = this.deps.camera
    if (this.weapons.inHand()) {
      camera.getWorldDirection(_look)
      this.target = this.weapons.target()
      this.board.show(this.boardView(false))
      this.showBar()
      return
    }
    const { tool } = hands
    const ready = hands.isReady() && !(tool === 'crate' && this.isBusy())
    const { stays, ring: landing, catches } = TOOLSET[tool]
    hands.show(ready || stays ? camera : null, this.clock)

    const flight = this.aim()
    const path = predict(flight.at, _look, this.deps.groundAt, this.bodies(), tool)
    this.target = path.landing.on === 'creature' ? path.landing.target : null
    if (ready) {
      const end = path.points[path.points.length - 1]
      const ring = this.target
        ? { ...this.feet(this.target), radius: Math.max(0.8, bodyOf(this.target).radius * 1.25) }
        : path.landing.on === 'ground' && landing > 0
          ? { ...end, radius: landing }
          : null
      this.arc.show(path, camera.position, ring)
    } else this.arc.hide()
    this.board.show(this.boardView(catches && !this.isBusy()))
    this.showBar()
  }

  private showBar(): void {
    const { hands, weapons } = this
    const who = this.companion.who()
    this.bar.show({
      tool: weapons.inHand() ?? hands.tool,
      wait: (of) => (isTool(of) ? hands.waitShare(of) : weapons.waitShare(of)),
      weapon: weapons.favourite(),
      owns: (id) => this.deps.arsenal.has(id),
      left: (id) => weapons.left(id),
      partner: who && {
        name: who.name,
        strength: Math.round(who.strength * 50) / 50,
        out: this.companion.mind !== null,
        fighting: this.prey !== null,
      },
    })
  }

  /** The creature the throw would hit, else the one nearest the middle of the view. */
  private focus(): CreatureInstance | null {
    if (this.shut?.isShut()) return this.shut.creature
    // One that is coming at you matters most
    for (const [creature, wild] of this.wilds) {
      const mood = wild.getMood()
      if (mood === 'windup' || mood === 'charging') return creature
    }
    if (this.target) return this.target
    const { camera } = this.deps.camera
    let best: CreatureInstance | null = null
    let least = 0.5
    for (const [creature, wild] of this.wilds) {
      if (wild.getMood() === 'dead') continue
      _hand.copy(creature.group.position).sub(camera.position)
      if (_hand.length() > FOCUS_M) continue
      const off = _hand.angleTo(_look)
      if (off < least) {
        best = creature
        least = off
      }
    }
    return best ?? this.prey?.creature ?? null
  }

  private boardView(aiming: boolean): BoardView {
    const creature = this.focus()
    const wild = creature ? this.wild(creature) : null
    const mood = wild?.getMood() ?? 'calm'
    const weapon = this.weapons.inHand()
    return {
      creature:
        creature && wild
          ? {
              name: generateSpeciesName(creature.genome),
              rarity: getRarityTier(creature.genome.rarity).name,
              strength: wild.getStrength(),
              doing:
                wild.isSpooked() && mood !== 'crated'
                  ? 'Spooked: give it a minute'
                  : ((weapon ? ARMED[mood] : null) ??
                    DOING[mood] ??
                    WATCHING[creature.genome.temperament]),
            }
          : null,
      chance:
        this.target && aiming && !this.deps.refusal(this.target) ? this.chance(this.target) : null,
      keys: weapon
        ? this.weapons.isKnown(weapon)
          ? []
          : [['Click', WORDS[weapon].about]]
        : this.hasThrown
          ? []
          : [
              ['Click', 'Throw'],
              ['Q', 'Next tool'],
              ['Right-click', 'Put away'],
            ],
    }
  }
}

function isTool(id: Slot): id is Tool {
  return id in TOOLSET
}
