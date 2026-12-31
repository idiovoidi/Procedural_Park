import { WEAPONS, type WeaponId } from '@core/constants/weapon-config'
import type { CreatureInstance } from '@systems/creatures'
import { type Body, REACH_M } from '@systems/encounter'
import {
  type Act,
  arrowDamage,
  arrowSpeed,
  fan,
  firstHit,
  flyOn,
  type Handlings,
  type Hit,
  type Missile,
  newHandlings,
  pelletDamage,
  weigh,
} from '@systems/weapons'
import * as THREE from 'three'
import { HeldWeapons } from './held'
import type { WeaponHost } from './host'
import { buildArrow, buildSpear } from './models'
import { ShotEffects } from './shots'
import { type Aim, Sight } from './sight'

const { spear, bow, thumper, rifle, HIT, KICK_RAD } = WEAPONS

/** The throw button of a controller (RT). */
const PAD_TRIGGER = 7
/** Things lying about are picked up from this near, and tidied away after this long. */
const PICK_UP_M = 1.9
const LIES_S = 60
const SPEAR_SPEED = 27
const SPEAR_GRAVITY = 11
const ARROW_GRAVITY = 9.8
const AIM_STEP_S = 1 / 40
const AIM_MAX_S = 2.6
const SAFE_NOTE_S = 4

const SMOKE = new THREE.Color(0xd8d2c4)
const STEAM = new THREE.Color(0xeef6f6)
const POWDER = new THREE.Color(0xffc46b)
const SPARK = new THREE.Color(0x7ff4f7)
const UP = new THREE.Vector3(0, 1, 0)

type Target = { creature: CreatureInstance; safe: boolean }
type Bodies = Array<readonly [Target, Body]>

/** An arrow or the spear, in the air or stuck in the ground. */
interface Loose {
  what: 'spear' | 'arrow'
  mesh: THREE.Object3D
  missile: Missile
  damage: number
  lies: number | null
}

type Trigger = 'pointer' | 'key' | 'pad'

const _look = new THREE.Vector3()

/**
 * The weapon in the player's hands: reads the trigger, sends off shots and says what they hit. The
 * encounter decides what that does to a creature's mood and shows it; how each weapon handles is in
 * systems/weapons.
 */
export class Weapons {
  private readonly host: WeaponHost
  private readonly held: HeldWeapons
  private readonly shots: ShotEffects
  private readonly sight = new Sight()
  private readonly handling: Handlings = newHandlings()
  private current: WeaponId | null = null
  /** The one last held, for the single slot on a phone. */
  private last: WeaponId = 'spear'
  private trigger: Trigger | null = null
  /** The finger or mouse button that went down last, and the one that holds the trigger. */
  private touched: number | null = null
  private finger: number | null = null
  private readonly loose = new Set<Loose>()
  private readonly sparks = new Map<CreatureInstance, { count: number; left: number }>()
  private aimed: Target | null = null
  private readonly known = new Set<WeaponId>()
  private kick = 0
  private braced = 0
  private noted = 0

  constructor(host: WeaponHost) {
    this.host = host
    this.held = new HeldWeapons(host.scene)
    this.shots = new ShotEffects(host.scene)
    window.addEventListener('pointerdown', this.onTouch, true)
    window.addEventListener('pointerup', this.letGo)
    window.addEventListener('pointercancel', this.letGo)
    window.addEventListener('blur', this.letGo)
    window.addEventListener('keyup', this.onKeyUp)
  }

  // ---- In hand or not ----------------------------------------------------------------------------

  public inHand(): WeaponId | null {
    return this.current
  }

  /** The one a single slot stands for. */
  public favourite(): WeaponId {
    return this.current ?? this.last
  }

  public take(id: WeaponId): void {
    if (!this.host.arsenal.has(id) || this.current === id) return
    this.putDown()
    this.current = this.last = id
  }

  public putDown(): void {
    if (this.current) this.handling[this.current].cancel()
    this.current = null
    this.trigger = null
    this.aimed = null
    this.held.hide()
    this.sight.show(null)
    this.host.arc.hide()
  }

  /** Knocked aside: it takes a moment to get it up again. */
  public fumble(): void {
    if (this.current) this.handling[this.current].cancel()
    this.trigger = null
    this.held.hide()
  }

  /** A creature went down: hold fire. To go on, the player has to pull the trigger again. */
  public holdFire(): void {
    if (this.current) this.handling[this.current].cancel()
  }

  /** Off to another map. */
  public clear(): void {
    this.putDown()
    for (const thing of this.loose) this.tidy(thing)
    this.handling.spear.fetch()
    this.sparks.clear()
    this.shots.clear()
  }

  /** The wild creature a shot would hit. */
  public target(): CreatureInstance | null {
    return this.aimed && !this.aimed.safe ? this.aimed.creature : null
  }

  /** The player has used this one before. */
  public isKnown(id: WeaponId): boolean {
    return this.known.has(id)
  }

  public waitShare(id: WeaponId): number {
    return this.handling[id].waitShare()
  }

  public left(id: WeaponId): number | null {
    return this.handling[id].left()
  }

  // ---- The trigger -------------------------------------------------------------------------------

  private onTouch = (e: PointerEvent): void => {
    this.touched = e.pointerId
  }

  /** The trigger is pulled. It stays pulled until whatever pulled it lets go. */
  public press(): void {
    if (!this.current || this.trigger) return
    if (this.host.input.isKeyDown('y')) this.trigger = 'key'
    else if (padTrigger()) this.trigger = 'pad'
    else {
      this.trigger = 'pointer'
      this.finger = this.touched
    }
    if (this.isSafe()) return
    this.handling[this.current].press()
  }

  private letGo = (e: Event): void => {
    if (e instanceof PointerEvent) {
      if (e.pointerId === this.touched) this.touched = null
      if (this.trigger !== 'pointer' || e.pointerId !== this.finger) return
    }
    this.release()
  }

  private onKeyUp = (e: KeyboardEvent): void => {
    if (this.trigger === 'key' && e.key.toLowerCase() === 'y') this.release()
  }

  private release(): void {
    if (!this.trigger) return
    this.trigger = null
    if (!this.current) return
    if (this.isSafe()) this.handling[this.current].cancel()
    else this.handling[this.current].release()
  }

  private watchTrigger(): void {
    if (this.trigger === 'pad' && !padTrigger()) this.release()
    if (this.trigger === 'pointer' && this.finger === null) this.release()
  }

  /** Someone who must not be hurt is in front: the weapon stays silent. */
  private isSafe(): boolean {
    if (!this.aimed?.safe) return false
    if (this.noted <= 0) this.host.toast('🐾 That one belongs to a park: your weapon stays down')
    this.noted = SAFE_NOTE_S
    return true
  }

  // ---- Every frame -------------------------------------------------------------------------------

  /** `up` while the kit is out. */
  public update(dt: number, clock: number, up: boolean): void {
    this.noted -= dt
    this.watchTrigger()
    for (const handling of Object.values(this.handling)) handling.update(dt)
    for (const thing of [...this.loose]) this.move(dt, thing)
    this.shots.update(dt)
    for (const [creature, sparks] of this.sparks) {
      sparks.left -= dt
      if (sparks.left <= 0) this.sparks.delete(creature)
    }
    this.settle(dt)
    const id = this.current
    if (!id || !up) return
    this.brace(dt)
    this.takeAim(id)
    if (this.trigger && this.aimed?.safe) this.handling[id].cancel()
    for (const act of this.handling[id].takeActs()) this.act(id, act)
    this.held.show(dt, clock, id, this.host.camera.camera, this.handling)
    if (id === 'thumper' || id === 'rifle') this.shots.followMuzzle(this.held.muzzle(id))
    this.showSight(id)
  }

  private bodies(): Bodies {
    const { host } = this
    return [
      ...host.targets().map(([creature, body]) => [{ creature, safe: false }, body] as const),
      ...host.tame().map(([creature, body]) => [{ creature, safe: true }, body] as const),
    ]
  }

  private look(): THREE.Vector3 {
    return this.host.camera.camera.getWorldDirection(_look).clone()
  }

  /** What is in the way of a straight shot from the eye. */
  private along(way: THREE.Vector3, metres: number, assist = 0, bodies = this.bodies()) {
    const from = this.host.camera.camera.position
    const to = from.clone().addScaledVector(way, metres)
    return { to, hit: firstHit(from, to, bodies, this.host.groundAt, assist) }
  }

  private takeAim(id: WeaponId): void {
    const { arc } = this.host
    const drawn = this.handling[id].drawn()
    const throws = (id === 'bow' && drawn > 0) || (id === 'spear' && drawn > 0.5)
    if (!throws) {
      arc.hide()
      const reach = {
        spear: spear.REACH_M,
        bow: 34,
        thumper: thumper.RANGE_M[1],
        rifle: rifle.RANGE_M,
      }[id]
      const { hit } = this.along(this.look(), reach, id === 'spear' ? 0.25 : 0.05)
      this.aimed = hit?.on === 'body' ? hit.target : null
      return
    }
    const missile = this.missile(id === 'spear' ? 'spear' : 'arrow', drawn)
    const points = [{ ...missile.at }]
    const bodies = this.bodies()
    let hit: Hit<Target> | null = null
    while (!hit && missile.seconds < AIM_MAX_S) {
      hit = flyOn(missile, AIM_STEP_S, bodies, this.host.groundAt)
      points.push({ ...missile.at })
    }
    this.aimed = hit?.on === 'body' ? hit.target : null
    const landing = this.target()
      ? ({ on: 'creature', target: null } as const)
      : ({ on: 'ground' } as const)
    arc.show({ points, landing }, this.host.camera.camera.position, null)
  }

  private showSight(id: WeaponId): void {
    const { aimed, host, handling } = this
    let aim: Aim = 'free'
    if (aimed) {
      const { creature, safe } = aimed
      aim = safe ? 'friend' : host.wild(creature).isMortal() ? 'mortal' : 'target'
    }
    const steady = id === 'rifle' ? 1 - handling.rifle.getHeat() : handling[id].drawn()
    const ready = handling[id].waitShare() <= 0 && handling[id].left() !== 0
    this.sight.show({ weapon: id, aim, steady, ready })
  }

  /** The view comes back down after a shot. */
  private settle(dt: number): void {
    if (this.kick <= 0) return
    const next = this.kick < 1e-4 ? 0 : this.kick * Math.exp(-dt * 9)
    this.tip(next - this.kick)
    this.kick = next
  }

  private tip(radians: number): void {
    const { camera } = this.host
    if (camera.getMode() !== 'freeroam') return
    const pitch = Math.asin(THREE.MathUtils.clamp(this.look().y, -1, 1))
    camera.face(camera.getYaw(), THREE.MathUtils.clamp(pitch + radians, -1.45, 1.45))
  }

  private recoil(id: WeaponId): void {
    this.held.fire()
    const kick = KICK_RAD[id]
    this.kick += kick
    this.tip(kick)
  }

  // ---- Using them --------------------------------------------------------------------------------

  private act(id: WeaponId, act: Act): void {
    if (act.type !== 'thrust') this.known.add(id)
    switch (act.type) {
      case 'thrust':
        this.thrust()
        break
      case 'throw':
        this.send('spear', 1, spear.THROWN)
        this.makeNoise(spear.NOISE_M)
        break
      case 'loose':
        this.recoil('bow')
        this.send('arrow', act.draw, arrowDamage(act.draw))
        break
      case 'shot':
        if (id === 'thumper') this.blast()
        else this.fireSpark()
        break
      case 'overheated': {
        const at = this.held.muzzle('rifle').lerp(this.host.camera.camera.position, 0.5)
        const steam = { color: STEAM, count: 14, speed: 0.7, size: 0.12, life: 1, rise: 1.2 }
        this.host.effects.puff(at, UP, steam)
        break
      }
      case 'empty':
        this.host.toast(
          id === 'bow' ? '❌ No arrows left: pick some up' : '❌ Your spear is where you threw it'
        )
        break
    }
  }

  private thrust(): void {
    this.braced = spear.BRACE_WINDOW_S
    const { hit } = this.along(this.look(), spear.REACH_M, 0.25)
    if (hit?.on === 'body') this.lands(hit.target, spear.THRUST, new THREE.Vector3().copy(hit.at))
    this.makeNoise(spear.NOISE_M)
  }

  /** The point is out while something charges: it runs onto it. */
  private brace(dt: number): void {
    if (this.braced <= 0) return
    this.braced -= dt
    const { host } = this
    const eye = host.camera.camera.position
    const look = this.look()
    for (const [creature, body] of host.targets()) {
      const wild = host.wild(creature)
      if (wild.getMood() !== 'charging') continue
      const way = new THREE.Vector3(body.x - eye.x, 0, body.z - eye.z)
      const gap = way.length() - REACH_M[creature.genome.size]
      if (gap > spear.BRACE_REACH_M || way.angleTo(look.setY(0)) > 0.6) continue
      this.braced = 0
      const at = new THREE.Vector3(eye.x, eye.y - 0.3, eye.z).addScaledVector(way.normalize(), 1.9)
      this.lands({ creature, safe: false }, spear.BRACED, at)
      wild.stagger(thumper.STAGGER_S * 1.6)
      host.effects.dust(new THREE.Vector3(body.x, body.low, body.z), body.radius, 16)
      this.held.fire(0.6)
      return
    }
  }

  private missile(what: Loose['what'], draw: number): Missile {
    const { camera } = this.host.camera
    const way = this.look()
    const speed = what === 'spear' ? SPEAR_SPEED : arrowSpeed(draw)
    const at = new THREE.Vector3(0.05, -0.06, -0.5)
      .applyQuaternion(camera.quaternion)
      .add(camera.position)
    // A touch up, so that near things are hit where the sight is
    const velocity = way.multiplyScalar(speed)
    velocity.y += what === 'spear' ? 1.4 : 0.7
    return {
      at: { x: at.x, y: at.y, z: at.z },
      velocity: { x: velocity.x, y: velocity.y, z: velocity.z },
      gravity: what === 'spear' ? SPEAR_GRAVITY : ARROW_GRAVITY,
      assist: what === 'spear' ? 0.18 : 0.08,
      seconds: 0,
    }
  }

  private send(what: Loose['what'], draw: number, damage: number): void {
    const mesh = what === 'spear' ? buildSpear() : buildArrow()
    const missile = this.missile(what, draw)
    this.host.scene.add(mesh)
    const thing = { what, mesh, missile, damage, lies: null }
    this.point(thing)
    this.loose.add(thing)
  }

  /** Turn it the way it flies. Both are built with their point towards -z. */
  private point({ what, mesh, missile: { at, velocity: v } }: Loose): void {
    mesh.position.set(at.x, at.y, at.z)
    mesh.lookAt(at.x - v.x, at.y - v.y, at.z - v.z)
    // The spear is held by the middle, the arrow by its point
    if (what === 'spear') mesh.translateZ(1.1)
  }

  private move(dt: number, thing: Loose): void {
    const { host } = this
    if (thing.lies !== null) {
      thing.lies += dt
      const at = host.camera.getPlayerPosition()
      const near = Math.hypot(at.x - thing.missile.at.x, at.z - thing.missile.at.z) < PICK_UP_M
      if (near && thing.lies > 0.4) {
        if (thing.what === 'spear') this.handling.spear.fetch()
        else if (!this.handling.bow.give()) return
        this.tidy(thing)
      } else if (thing.what === 'spear' ? !this.handling.spear.isAway() : thing.lies > LIES_S)
        this.tidy(thing)
      return
    }
    const hit = flyOn(thing.missile, dt, this.bodies(), host.groundAt)
    this.point(thing)
    if (!hit) {
      if (thing.missile.seconds > 5) this.tidy(thing)
      return
    }
    thing.lies = 0
    const spot = new THREE.Vector3().copy(hit.at)
    if (hit.on === 'body') {
      this.lands(hit.target, thing.damage, spot)
      // It drops beside whatever it hit
      const v = thing.missile.velocity
      const flat = Math.hypot(v.x, v.z) || 1
      spot.x -= (v.x / flat) * 0.5
      spot.z -= (v.z / flat) * 0.5
      spot.y = host.groundAt(spot.x, spot.z)
      Object.assign(thing.missile, {
        at: { x: spot.x, y: spot.y, z: spot.z },
        velocity: { x: (v.x / flat) * 0.35, y: -1, z: (v.z / flat) * 0.35 },
      })
    } else host.effects.dust(spot, 0.12, 5)
    this.point(thing)
    // Its point goes into the ground
    if (thing.what === 'arrow') thing.mesh.translateZ(-0.06)
    else thing.mesh.translateZ(0.28)
    this.makeNoise(thing.what === 'spear' ? spear.NOISE_M : bow.NOISE_M, spot, false)
  }

  private tidy(thing: Loose): void {
    thing.mesh.removeFromParent()
    thing.mesh.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose()
    })
    this.loose.delete(thing)
  }

  private blast(): void {
    const { host } = this
    if (host.coins() < thumper.SHOT_COST) {
      this.handling.thumper.undo()
      host.toast(`❌ A shot costs 🪙 ${thumper.SHOT_COST}`)
      return
    }
    host.pay(thumper.SHOT_COST, 'Thumper shot')
    const look = this.look()
    const mouth = this.held.muzzle('thumper')
    const bodies = this.bodies()
    const hits = new Map<Target, { damage: number; pellets: number; at: THREE.Vector3 }>()
    for (const way of fan(look, thumper.PELLETS, thumper.SPREAD_RAD, Math.random())) {
      const line = new THREE.Vector3(way.x, way.y, way.z)
      const { to, hit } = this.along(line, thumper.RANGE_M[1], 0.03, bodies)
      const end = hit ? new THREE.Vector3().copy(hit.at) : to
      this.shots.streak(mouth, end, POWDER, 0.011, 0.09)
      if (hit?.on === 'ground') host.effects.dust(end, 0.06, 2)
      if (hit?.on !== 'body') continue
      const damage = pelletDamage(hit.share * thumper.RANGE_M[1])
      const sum = hits.get(hit.target) ?? { damage: 0, pellets: 0, at: end }
      sum.damage += damage
      sum.pellets++
      hits.set(hit.target, sum)
    }
    this.shots.muzzle(mouth, 0.85, POWDER)
    const smoke = { color: SMOKE, count: 20, speed: 5.5, size: 0.3, life: 1.1, scatter: 0.35 }
    host.effects.puff(mouth, look, smoke)
    this.recoil('thumper')
    for (const [target, { damage, pellets, at }] of hits) {
      this.lands(target, damage, at)
      if (target.safe) continue
      const wild = host.wild(target.creature)
      if (pellets < thumper.STAGGER_PELLETS) continue
      wild.stagger(thumper.STAGGER_S)
      this.knock(target.creature, look, pellets / thumper.PELLETS)
    }
    this.makeNoise(thumper.NOISE_M)
  }

  /** Shove a creature back, less the bigger it is. */
  private knock(creature: CreatureInstance, way: THREE.Vector3, share: number): void {
    const far = (thumper.KNOCK_M * share * REACH_M.small) / REACH_M[creature.genome.size]
    const flat = Math.hypot(way.x, way.z) || 1
    const x = creature.anchor.x + (way.x / flat) * Math.min(2, far)
    const z = creature.anchor.z + (way.z / flat) * Math.min(2, far)
    if (!this.host.canStand(creature, x, z)) return
    creature.anchor.x = x
    creature.anchor.z = z
  }

  private fireSpark(): void {
    const { host } = this
    const [way] = fan(this.look(), 1, rifle.SPREAD_RAD * Math.SQRT2 * Math.random(), Math.random())
    const { to, hit } = this.along(new THREE.Vector3(way.x, way.y, way.z), rifle.RANGE_M, 0.06)
    const end = hit ? new THREE.Vector3().copy(hit.at) : to
    const mouth = this.held.muzzle('rifle')
    this.shots.spark(mouth, end, SPARK)
    this.shots.muzzle(mouth, 0.34, SPARK)
    const crackle = { color: SPARK, count: 5, speed: 1.6, size: 0.1, life: 0.3, bright: true }
    host.effects.puff(end, UP, { ...crackle, scatter: 1.2, rise: -3 })
    this.recoil('rifle')
    this.makeNoise(rifle.NOISE_M)
    if (hit?.on !== 'body') return
    this.lands(hit.target, rifle.DAMAGE, end, false)
    if (!hit.target.safe) this.charge(hit.target.creature, end)
  }

  /** Sparks pile up on it until it stands there stunned. */
  private charge(creature: CreatureInstance, at: THREE.Vector3): void {
    const count = (this.sparks.get(creature)?.count ?? 0) + 1
    if (count < rifle.STUN_SPARKS) {
      this.sparks.set(creature, { count, left: rifle.SPARK_LASTS_S })
      return
    }
    this.sparks.delete(creature)
    this.host.wild(creature).stagger(rifle.STUN_S)
    const burst = { color: SPARK, count: 26, speed: 2.6, size: 0.17, life: 0.7, bright: true }
    this.host.effects.puff(at, UP, { ...burst, scatter: 1.4, rise: 0 })
  }

  private lands({ creature, safe }: Target, base: number, at: THREE.Vector3, sparks = true): void {
    const { host } = this
    if (safe) {
      host.effects.dust(at, 0.1, 4)
      return
    }
    const wild = host.wild(creature)
    const { damage, strong } = weigh(base, wild)
    const mortal = wild.isMortal()
    const lost = wild.strike(damage, host.camera.getPlayerPosition(), creature.anchor)
    if (sparks) host.effects.sparks(at, lost > 0 ? 0.4 + base / 22 : 0.2)
    if (lost <= 0) return
    this.sight.hit(strong || mortal)
    host.struck(creature, wild, lost, strong || mortal)
  }

  /** Whatever hears it looks up; a gun close by sends them running, or at you. */
  private makeNoise(
    metres: number,
    from: THREE.Vector3 = this.host.camera.getPlayerPosition(),
    fromPlayer = true
  ): void {
    const { host } = this
    const player = host.camera.getPlayerPosition()
    for (const [creature] of host.targets()) {
      const { anchor } = creature
      if (Math.hypot(anchor.x - from.x, anchor.z - from.z) > metres) continue
      const wild = host.wild(creature)
      if (fromPlayer && metres >= rifle.NOISE_M) wild.alarm(player, anchor)
      else wild.startle(player, anchor)
    }
  }
}

export const TRUST_LOST = HIT.TRUST_LOST

function padTrigger(): boolean {
  const pads = navigator.getGamepads?.() ?? []
  return [...pads].some((pad) => {
    const button = pad?.buttons[PAD_TRIGGER]
    return button !== undefined && (button.pressed || button.value > 0.5)
  })
}
