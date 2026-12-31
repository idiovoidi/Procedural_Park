import type { CreatureInstance, Genome } from '@systems/creatures'
import type { CreatureDrive } from '@systems/creatures/types'
import {
  type Camp,
  type Cause,
  type Evolution,
  isHunter,
  type Member,
  type SeasonReport,
  SITES,
  T,
  type Trek,
} from '@systems/evolution'
import { WATER_LEVEL } from '@systems/terrain/terrain-height'
import { BUILDING, BuildJob } from './builders'
import { type Door, type HomeView, Plots } from './homes'
import { meet, muster, type Patrol, ROUNDS } from './patrol'
import { type Spot, Ways } from './ways'

/** How the camps near the player come to life. Distances in metres, times in seconds. */
export const HERD = {
  /** A camp this near is played out in full, until it is this far. */
  NEAR_M: 74,
  FAR_M: 92,
  /** The most creatures with bodies at once: the nearest camps come first. */
  MAX_BODIES: 40,
  /** A new body is this small as it comes out, and this long growing to its size. */
  EMERGE_S: 0.9,
  /** Size of the young by age in seasons, as a share of a grown one. */
  YOUNG: [0.45, 0.72],
  /** Let the player's presence decide what it does from this close. */
  SHY_OF_PLAYER_M: 7,
  /** At home they stand about in this ring, clear of the dens and in sight of the way in. */
  HOME_M: [2.4, 7.5],
  /** How far from the middle of the story stone a creature keeps its feet. */
  STONE_M: 0.95,
  FORAGE_M: [8, 18],
  HUNT_M: [14, 30],
  EAT_S: [4, 8],
  REST_S: [9, 24],
  WALK: 1.5,
  TRAVEL: 2.6,
  /** Space between those walking in a travelling group. */
  MARCH_M: 2.1,
  FLEE: 5.4,
  CHASE: 5.1,
  CHASE_S: 7,
  /** Nobody spends longer than this on the way somewhere: whatever is in the way wins. */
  WALK_S: 30,
} as const

type Task =
  | { kind: 'rest'; left: number }
  /** Walking somewhere, to do `arrive` there. */
  | {
      kind: 'go'
      x: number
      z: number
      pace: number
      arrive: 'eat' | 'rest' | 'den'
      spent?: number
    }
  | { kind: 'eat'; left: number }
  | { kind: 'flee'; left: number; from: Body | null }
  | { kind: 'chase'; left: number; after: Body }
  /** On the move with its group, or out on patrol. */
  | { kind: 'march' }
  | { kind: 'patrol'; patrol: Patrol; slot: number }
  /** Bringing something to a home that is going up. */
  | { kind: 'build'; job: BuildJob }

export type Body = {
  member: Member
  /** The camp it lives in, or the group it is travelling with. */
  campId: number
  creature: CreatureInstance
  task: Task
  drive: CreatureDrive
  /** 0 to 1, how far out of its den it has come (or gone back in). */
  out: number
  /** Leaving for good: once out of sight it is gone. */
  leaving: boolean
  size: number
  trips: number
}

export type HerdHost = {
  spawn: (genome: Genome, x: number, z: number) => CreatureInstance
  remove: (creature: CreatureInstance) => void
  heightAt: (x: number, z: number) => number
  /** A home in a camp with work to do, where the player can see it done. */
  openHome?: (site: number) => HomeView | null
}

/**
 * The near half of the simulation. Camps round the player get real bodies that walk out to feed,
 * rest among the dens, grow up, set out to found new camps, hunt and are hunted. How their
 * foraging goes is handed back, so for creatures near the player it decides how well they eat.
 */
export class Herd {
  private readonly bodies = new Map<number, Body>()
  private readonly near = new Set<number>()
  private readonly world: Evolution
  private readonly host: HerdHost
  /** What stands in the near camps, for creatures to walk round. */
  private solid: Array<{ x: number; z: number; r: number }> = []
  private look = 0
  private night = false
  private readonly patrols = new Map<number, Patrol>()
  /** Seconds until each near camp sends its next patrol. */
  private readonly due = new Map<number, number>()
  private readonly ways: Ways
  private readonly plots: Plots
  /** Where each near camp's creatures come out and go in. */
  private readonly doors = new Map<number, Door[]>()
  /** How much of this season has passed, run smoothly between the clock's ticks. */
  private progress = 0
  private clock = 0

  constructor(
    world: Evolution,
    host: HerdHost,
    ways = new Ways(host.heightAt),
    plots = new Plots(world, host.heightAt)
  ) {
    this.world = world
    this.host = host
    this.ways = ways
    this.plots = plots
  }

  public list(): Iterable<Body> {
    return this.bodies.values()
  }

  public count(): number {
    return this.bodies.size
  }

  public bodyOf(creature: CreatureInstance): Body | null {
    const body = this.bodies.get(creature.genome.seed)
    return body?.creature === creature ? body : null
  }

  /** How much of the season has passed (0 to 1): groups on the move are that far along. */
  public setClock(progress: number): void {
    this.clock = progress
    if (progress < this.progress - 0.2) this.progress = progress
  }

  public setNight(night: boolean): void {
    this.night = night
  }

  /** The body was crated: forget it without touching the creature. */
  public release(creature: CreatureInstance): void {
    const body = this.bodyOf(creature)
    if (body) this.assign(body, { kind: 'rest', left: 1 })
    creature.drive = null
    this.bodies.delete(creature.genome.seed)
  }

  public update(dt: number, player: { x: number; z: number }): void {
    this.progress += (this.clock - this.progress) * Math.min(1, dt * 1.5)
    this.look -= dt
    if (this.look <= 0) {
      this.look = 0.5
      this.gather(player)
    }
    this.goRounds(dt, player)
    for (const body of [...this.bodies.values()]) this.act(body, dt, player)
  }

  /** Bring near camps to life and let far ones go back to being numbers. */
  private gather(player: { x: number; z: number }, arriving = false): void {
    const camps = this.world
      .groups()
      .map((camp) => {
        const at = this.placeOf(camp)
        return { camp, away: Math.hypot(at.x - player.x, at.z - player.z) }
      })
      .sort((a, b) => a.away - b.away)
    const wanted = new Set<number>()
    let room: number = HERD.MAX_BODIES
    this.near.clear()
    this.solid = []
    this.doors.clear()
    // What others left behind stands in the way too
    for (const ruin of this.world.state.ruins) this.keepOff(this.plots.doorsOf(ruin))
    for (const { camp, away } of camps) {
      const already = camp.members.some((m) => this.bodies.has(m.seed))
      if (away > (already ? HERD.FAR_M : HERD.NEAR_M) || room <= 0) continue
      this.near.add(camp.id)
      if (!isTrek(camp)) this.stand(camp)
      for (const member of camp.members) {
        if (room-- <= 0) break
        wanted.add(member.seed)
        const body = this.bodies.get(member.seed)
        if (body) this.belong(body, camp)
        else this.embody(camp, member, arriving || away > 30 ? 'about' : 'den')
      }
    }
    for (const [seed, body] of this.bodies) {
      if (!wanted.has(seed) && !body.leaving) this.drop(body)
    }
  }

  private stand(camp: Camp): void {
    const site = SITES[camp.site]
    this.solid.push({ x: site.x, z: site.z, r: HERD.STONE_M })
    const doors = this.plots.doorsOf(camp)
    this.doors.set(camp.id, doors)
    this.keepOff(doors)
  }

  private keepOff(doors: readonly Door[]): void {
    for (const door of doors) if (door.solid) this.solid.push(door)
  }

  /** Fill the land at once, for a player who has just landed in it. */
  public arrive(player: { x: number; z: number }): void {
    this.gather(player, true)
    for (const body of this.bodies.values()) body.out = 1
  }

  public placeOf(group: Camp | Trek): Spot {
    return isTrek(group) ? this.ways.of(group, this.progress) : SITES[group.site]
  }

  /** Join a group: fall in with it on the move, or make itself at home where it settled. */
  private belong(body: Body, group: Camp | Trek): void {
    if (body.campId === group.id) return
    body.campId = group.id
    if (isTrek(group)) this.assign(body, { kind: 'march' })
    else {
      const at = this.spot(SITES[group.site], ...HERD.HOME_M)
      this.assign(body, { kind: 'go', ...at, pace: HERD.WALK, arrive: 'rest' })
    }
  }

  private embody(camp: Camp | Trek, member: Member, where: 'about' | 'den'): Body {
    const at = isTrek(camp)
      ? this.slotOf(camp, member)
      : where === 'den'
        ? this.den(camp)
        : this.spot(SITES[camp.site], 3, 11)
    const creature = this.host.spawn(this.world.genomeOf(member), at.x, at.z)
    const body: Body = {
      member,
      campId: camp.id,
      creature,
      task: isTrek(camp)
        ? { kind: 'march' }
        : { kind: 'rest', left: Math.random() * HERD.REST_S[1] },
      drive: {
        state: 'idle',
        heading: 0,
        pace: 0,
        face: Math.random() * 6.28,
        crouch: 0,
        tired: 0,
      },
      out: 0,
      leaving: false,
      size: 1,
      trips: 0,
    }
    body.size = this.sizeOf(member)
    creature.group.scale.setScalar(0.01)
    this.bodies.set(member.seed, body)
    return body
  }

  private drop(body: Body): void {
    this.assign(body, { kind: 'rest', left: 1 })
    this.bodies.delete(body.member.seed)
    this.host.remove(body.creature)
  }

  private sizeOf(member: Member): number {
    return HERD.YOUNG[member.age] ?? 1
  }

  // ---- What the simulation decided ------------------------------------------------------------

  /** Before a season is worked out: tell the simulation how each creature's foraging went. */
  public handBack(): void {
    for (const body of this.bodies.values()) {
      if (body.leaving) continue
      body.member.forage = Math.min(1.25, 0.85 + body.trips * 0.2)
      body.trips = 0
    }
  }

  /** After it: play out what happened to those the player can see. */
  public play(report: SeasonReport): void {
    for (const { member, cause } of report.died) this.farewell(member, cause)
    for (const { camp, member } of report.born) {
      if (this.near.has(camp.id) && this.bodies.size < HERD.MAX_BODIES) {
        this.embody(camp, member, 'den')
      }
    }
    for (const { to, member } of report.moved) {
      const body = this.bodies.get(member.seed)
      if (!body) continue
      body.campId = to.id
      const site = SITES[to.site]
      const at = this.spot(site, 2, 5)
      this.assign(body, { kind: 'go', ...at, pace: HERD.TRAVEL, arrive: 'rest' })
    }
  }

  /** The travellers passing within reach of a spot, if any are. */
  public passing(at: Spot, reach: number): Trek | null {
    return (
      this.world.state.treks.find((trek) => {
        if (trek.why === 'room') return false
        const place = this.placeOf(trek)
        return Math.hypot(place.x - at.x, place.z - at.z) < reach
      }) ?? null
    )
  }

  // ---- On the move ----------------------------------------------------------------------------

  /** Its place in the file: the strong in front and behind, the young in the middle. */
  private slotOf(trek: Trek, member: Member): Spot {
    const old = trek.members.filter((m) => m.age >= 2)
    const young = trek.members.filter((m) => m.age < 2)
    const half = Math.ceil(old.length / 2)
    const file = [...old.slice(0, half), ...young, ...old.slice(half)]
    const place = Math.max(0, file.indexOf(member))
    const from = trek.route[trek.leg]
    const to = trek.route[trek.leg + 1] ?? from
    const length = Math.max(1, Math.hypot(SITES[to].x - SITES[from].x, SITES[to].z - SITES[from].z))
    // The leader is a little ahead of the group's middle, and the last one behind it
    const t = this.progress + ((file.length - 1) / 2 - place) * (HERD.MARCH_M / length)
    const at = this.ways.at(from, to, Math.min(1, Math.max(0, t)))
    const on = this.ways.at(from, to, Math.min(1, Math.max(0, t + 0.02)))
    const way = Math.atan2(on.x - at.x, on.z - at.z)
    const aside = ((member.seed % 7) - 3) * 0.22
    return { x: at.x + Math.cos(way) * aside, z: at.z - Math.sin(way) * aside }
  }

  private march(body: Body, dt: number): void {
    const trek = this.world.state.treks.find((t) => t.id === body.campId)
    if (!trek) {
      this.assign(body, { kind: 'rest', left: 1 })
      return
    }
    this.follow(body, this.slotOf(trek, body.member), HERD.WALK, dt)
  }

  /** Walk after a moving spot: hurry when behind, stop when there. */
  private follow(body: Body, to: Spot, pace: number, dt: number): void {
    const { drive } = body
    const { anchor } = body.creature
    const [dx, dz] = [to.x - anchor.x, to.z - anchor.z]
    const behind = Math.hypot(dx, dz)
    if (behind < 0.35) return
    steer(drive, Math.atan2(dx, dz), dt)
    drive.pace = Math.min(HERD.FLEE, pace * Math.min(2, behind / 1.4))
    drive.state = 'wandering'
  }

  // ---- Patrols --------------------------------------------------------------------------------

  /** Send patrols out from the near camps, and move the ones that are out. */
  private goRounds(dt: number, player: Spot): void {
    for (const camp of this.world.state.camps) {
      if (!this.near.has(camp.id) || this.patrols.has(camp.id)) continue
      const left = (this.due.get(camp.id) ?? Math.random() * ROUNDS.EVERY_S[0]) - dt
      this.due.set(camp.id, left)
      if (left > 0) continue
      this.due.set(camp.id, between(ROUNDS.EVERY_S))
      this.muster(camp)
    }
    for (const patrol of this.patrols.values()) this.patrolOn(patrol, dt, player)
  }

  /** Send a patrol out now, if the camp has anyone free to go. */
  public muster(camp: Camp): boolean {
    const free = [...this.bodies.values()].filter(
      (b) => b.campId === camp.id && !b.leaving && b.out === 1 && b.task.kind === 'rest'
    )
    const patrol = muster(this.world, camp, free, this.night, (centre, from, to, toward) =>
      this.spot(centre, from, to, toward)
    )
    if (!patrol) return false
    patrol.party.forEach((body, slot) => {
      this.assign(body, { kind: 'patrol', patrol, slot })
    })
    this.patrols.set(camp.id, patrol)
    return true
  }

  private patrolOn(patrol: Patrol, dt: number, player: Spot): void {
    patrol.party = patrol.party.filter(
      (b) => this.bodies.get(b.member.seed) === b && b.task.kind === 'patrol'
    )
    patrol.party.forEach((body, slot) => {
      this.assign(body, { kind: 'patrol', patrol, slot })
    })
    const [lead] = patrol.party
    patrol.spent += dt
    const stays = lead && meet(patrol, this.stranger(lead, player), dt)
    if (!lead || !stays || patrol.spent > ROUNDS.LONGEST_S || patrol.at >= patrol.stops.length) {
      for (const body of patrol.party) {
        body.trips++
        this.goHome(body, stays ? HERD.WALK : HERD.TRAVEL)
      }
      this.patrols.delete(patrol.camp)
      return
    }
    if (patrol.wait > 0) {
      patrol.wait -= dt
      if (patrol.wait <= 0) patrol.facing = null
      return
    }
    const stop = patrol.stops[patrol.at]
    const { anchor } = lead.creature
    if (Math.hypot(stop.x - anchor.x, stop.z - anchor.z) > 1.2) return
    patrol.at++
    patrol.wait = between(ROUNDS.LOOK_S)
  }

  /** The nearest one that doesn't belong: the player, or a creature of another line. */
  private stranger(lead: Body, player: Spot): Spot | null {
    const { anchor } = lead.creature
    const root = this.world.kind(lead.member.kind)?.root
    let best: Spot | null = null
    let near: number = ROUNDS.NOTICE_M
    const look = (at: Spot) => {
      const d = Math.hypot(at.x - anchor.x, at.z - anchor.z)
      if (d >= near) return
      near = d
      best = at
    }
    look(player)
    for (const other of this.bodies.values()) {
      if (other.campId === lead.campId || other.leaving) continue
      if (this.world.kind(other.member.kind)?.root !== root) look(other.creature.anchor)
    }
    return best
  }

  private keepRound(body: Body, patrol: Patrol, slot: number, dt: number): void {
    const { drive, creature } = body
    const { anchor } = creature
    const { facing, habit } = patrol
    const lead = patrol.party[0] ?? body
    if (facing) {
      const toward = Math.atan2(facing.x - anchor.x, facing.z - anchor.z)
      const away = Math.hypot(facing.x - anchor.x, facing.z - anchor.z)
      if (habit.meets === 'approach' && away > ROUNDS.APPROACH_M + slot * 1.2) {
        this.follow(body, facing, habit.pace, dt)
      } else {
        // Shoulder to shoulder, every eye on the stranger
        steer(drive, toward, dt)
      }
      drive.state = habit.meets === 'stand' ? 'territorial' : 'curious'
      return
    }
    if (patrol.wait > 0) {
      // Look about, each its own way
      drive.face = drive.heading + Math.sin(patrol.wait * 1.7 + slot * 2.1) * 0.9
      drive.state = 'curious'
      return
    }
    if (slot === 0) {
      const stop = patrol.stops[patrol.at]
      if (stop) this.follow(body, stop, habit.pace / 2, dt)
      return
    }
    const { x, z } = lead.creature.anchor
    const way = lead.drive.heading
    const back = slot * ROUNDS.FILE_M
    const aside = (slot % 2 ? 0.55 : -0.55) * (slot > 0 ? 1 : 0)
    this.follow(
      body,
      {
        x: x - Math.sin(way) * back + Math.cos(way) * aside,
        z: z - Math.cos(way) * back - Math.sin(way) * aside,
      },
      habit.pace,
      dt
    )
  }

  private farewell(member: Member, cause: Cause): void {
    const body = this.bodies.get(member.seed)
    if (!body) return
    body.leaving = true
    if (cause === 'hunted') {
      const hunter = this.nearestHunter(body)
      this.assign(body, { kind: 'flee', left: HERD.CHASE_S, from: hunter })
      if (hunter) this.assign(hunter, { kind: 'chase', left: HERD.CHASE_S, after: body })
      return
    }
    const camp = this.campOf(body)
    const at = camp ? this.den(camp) : body.creature.anchor
    this.assign(body, { kind: 'go', x: at.x, z: at.z, pace: HERD.WALK, arrive: 'den' })
  }

  private nearestHunter(prey: Body): Body | null {
    let best: Body | null = null
    let near = 60
    for (const body of this.bodies.values()) {
      if (body.leaving || !isHunter(body.member)) continue
      const d = apart(body, prey)
      if (d < near) {
        near = d
        best = body
      }
    }
    return best
  }

  // ---- One creature ---------------------------------------------------------------------------

  private act(body: Body, dt: number, player: { x: number; z: number }): void {
    const { creature, member } = body
    // Something else has it (a crate, a fight): leave it be
    if (creature.drive && creature.drive !== body.drive) return

    const goal = this.sizeOf(member)
    body.size += (goal - body.size) * Math.min(1, dt * 0.6)
    const fading = body.leaving && body.task.kind !== 'go'
    body.out = Math.min(1, Math.max(0, body.out + (fading ? -dt : dt) / HERD.EMERGE_S))
    if (body.task.kind === 'flee' && body.leaving && body.task.left > HERD.EMERGE_S) body.out = 1
    const rise = 1 - (1 - body.out) ** 2
    creature.group.scale.setScalar(Math.max(0.01, body.size * rise))
    if (fading && body.out === 0) {
      this.drop(body)
      return
    }

    const { anchor } = creature
    const toPlayer = Math.hypot(player.x - anchor.x, player.z - anchor.z)
    const calm = body.task.kind === 'rest' || body.task.kind === 'eat'
    if (calm && !body.leaving && toPlayer < HERD.SHY_OF_PLAYER_M) {
      creature.drive = null
      return
    }
    creature.drive = body.drive
    this.run(body, dt)
    this.keepDry(body)
    this.goRound(body)
  }

  private run(body: Body, dt: number): void {
    const { task, drive, creature } = body
    const { anchor } = creature
    const speed = 0.65 + (body.member.traits[T.limb] / 255) * 0.75
    drive.pace = 0
    drive.crouch = 0
    drive.state = 'idle'
    if (task.kind === 'go') {
      const dx = task.x - anchor.x
      const dz = task.z - anchor.z
      task.spent = (task.spent ?? 0) + dt
      if (Math.hypot(dx, dz) < 0.8 || task.spent > HERD.WALK_S) {
        this.reached(body, task.arrive)
        return
      }
      steer(drive, Math.atan2(dx, dz), dt)
      drive.pace = task.pace * speed
      drive.state = 'wandering'
      return
    }
    if (task.kind === 'march') {
      this.march(body, dt)
      return
    }
    if (task.kind === 'patrol') {
      this.keepRound(body, task.patrol, task.slot, dt)
      return
    }
    if (task.kind === 'build') {
      this.build(body, task.job, speed, dt)
      return
    }
    task.left -= dt
    if (task.kind === 'rest') {
      drive.crouch = this.night ? 1 : task.left > 3 && body.member.seed % 3 === 0 ? 0.9 : 0
      drive.state = this.night ? 'resting' : 'idle'
      if (task.left <= 0) this.choose(body)
    } else if (task.kind === 'eat') {
      drive.crouch = 0.35
      drive.tired = 0.55
      drive.state = 'curious'
      if (task.left > 0) return
      drive.tired = 0
      body.trips++
      this.goHome(body)
    } else {
      const other = task.kind === 'flee' ? task.from : task.after
      const away = task.kind === 'flee'
      if (other) {
        const toOther = Math.atan2(
          other.creature.anchor.x - anchor.x,
          other.creature.anchor.z - anchor.z
        )
        steer(drive, away ? toOther + Math.PI : toOther, dt)
      }
      drive.pace = (away ? HERD.FLEE : HERD.CHASE) * (0.8 + speed * 0.2)
      drive.state = away ? 'shy' : 'territorial'
      if (task.left <= 0 && !body.leaving) this.goHome(body)
    }
  }

  private reached(body: Body, next: 'eat' | 'rest' | 'den'): void {
    if (next === 'eat') this.assign(body, { kind: 'eat', left: between(HERD.EAT_S) })
    else if (next === 'rest') this.assign(body, { kind: 'rest', left: between(HERD.REST_S) })
    // Into its den for the last time
    else this.assign(body, { kind: 'rest', left: 1 })
  }

  /**
   * What a rested creature does next: the first of these that has something for it. A new job is
   * one more line here, a kind of `Task`, and whatever carries it out in `run`.
   */
  private readonly jobs: ReadonlyArray<(body: Body, camp: Camp) => Task | null> = [
    () => this.sleepOn(),
    (body, camp) => this.goBuild(body, camp),
    (body, camp) => this.goForage(body, camp),
  ]

  private choose(body: Body): void {
    const camp = this.campOf(body)
    if (!camp) return
    for (const job of this.jobs) {
      const task = job(body, camp)
      if (!task) continue
      this.assign(body, task)
      return
    }
  }

  /** Most of them stay in at night. */
  private sleepOn(): Task | null {
    if (!this.night || Math.random() >= 0.7) return null
    return { kind: 'rest', left: between(HERD.REST_S) }
  }

  /** Lend a hand with a home that is going up, if its camp has one. The young only watch. */
  private goBuild(body: Body, camp: Camp): Task | null {
    if (body.member.age < HERD.YOUNG.length || Math.random() >= BUILDING.LIKELY) return null
    const home = this.host.openHome?.(camp.site)
    if (!home) return null
    let busy = 0
    for (const { campId, task } of this.bodies.values()) {
      if (campId === camp.id && task.kind === 'build') busy++
    }
    if (busy >= BUILDING.AT_ONCE) return null
    const from = this.spot(SITES[camp.site], ...BUILDING.FETCH_M)
    return { kind: 'build', job: new BuildJob(home, from) }
  }

  private build(body: Body, job: BuildJob, speed: number, dt: number): void {
    const { drive, creature } = body
    const { anchor } = creature
    const done = job.run(
      body,
      {
        walk: ({ x, z }) => {
          const [dx, dz] = [x - anchor.x, z - anchor.z]
          job.spent += dt
          if (Math.hypot(dx, dz) < 0.6 || job.spent > HERD.WALK_S) {
            job.spent = 0
            return true
          }
          steer(drive, Math.atan2(dx, dz), dt)
          drive.pace = HERD.WALK * speed
          drive.state = 'wandering'
          return false
        },
        face: ({ x, z }) => steer(drive, Math.atan2(x - anchor.x, z - anchor.z), dt),
      },
      dt
    )
    if (!done) return
    body.trips++
    this.goHome(body)
  }

  /** Give a creature something else to do. Whatever it had in hand is left where it is. */
  private assign(body: Body, task: Task): void {
    if (body.task.kind === 'build') body.task.job.drop()
    body.task = task
  }

  /** Off to find food, wherever this one's kind finds it. */
  private goForage(body: Body, camp: Camp): Task {
    const [from, to] = isHunter(body.member) ? HERD.HUNT_M : HERD.FORAGE_M
    const at = this.spot(SITES[camp.site], from, to)
    return { kind: 'go', ...at, pace: HERD.WALK, arrive: 'eat' }
  }

  private goHome(body: Body, pace: number = HERD.WALK): void {
    const camp = this.campOf(body)
    if (!camp) return
    const at = this.spot(SITES[camp.site], ...HERD.HOME_M)
    this.assign(body, { kind: 'go', ...at, pace, arrive: 'rest' })
  }

  private campOf(body: Body): Camp | undefined {
    return this.world.state.camps.find((c) => c.id === body.campId)
  }

  /** The mouth of one of a camp's dens. */
  private den(camp: Camp): { x: number; z: number } {
    const doors = this.doors.get(camp.id) ?? this.plots.doorsOf(camp)
    const door = doors[Math.floor(Math.random() * doors.length)]
    // Nothing built yet: from among the others
    if (!door) return this.spot(SITES[camp.site], 2, 4)
    return { x: door.x + Math.sin(door.turn) * door.r, z: door.z + Math.cos(door.turn) * door.r }
  }

  /** Somewhere dry between two distances from a place. */
  private spot(centre: Spot, from: number, to: number, toward?: number): Spot {
    for (let i = 0; i < 12; i++) {
      // Near the way asked for, and further from it with every try
      const a =
        toward === undefined
          ? Math.random() * Math.PI * 2
          : toward + (Math.random() - 0.5) * (0.4 + i * 0.35)
      const r = from + Math.random() * (to - from)
      const x = centre.x + Math.sin(a) * r
      const z = centre.z + Math.cos(a) * r
      if (this.solid.some((s) => Math.hypot(s.x - x, s.z - z) < s.r + 0.5)) continue
      if (this.host.heightAt(x, z) > WATER_LEVEL + 0.15) return { x, z }
    }
    return { x: centre.x + from * 0.5, z: centre.z }
  }

  /** Slide past dens and stones instead of through them. The dying go in, the young come out. */
  private goRound({ creature: { anchor }, drive, leaving, out }: Body): void {
    if (leaving || out < 1) return
    for (const { x, z, r } of this.solid) {
      const dx = anchor.x - x
      const dz = anchor.z - z
      const d = Math.hypot(dx, dz)
      if (d >= r || d === 0) continue
      anchor.x = x + (dx / d) * r
      anchor.z = z + (dz / d) * r
      // Dead ahead: pick a side
      if (Math.cos(Math.atan2(-dx, -dz) - drive.heading) > 0.9) drive.heading += 0.3
    }
  }

  /** Turn back at the water's edge rather than walk along the bottom. */
  private keepDry({ creature, drive }: Body): void {
    if (drive.pace === 0) return
    const { anchor } = creature
    const ahead = (turn: number) =>
      this.host.heightAt(
        anchor.x + Math.sin(drive.heading + turn) * 2.2,
        anchor.z + Math.cos(drive.heading + turn) * 2.2
      )
    if (ahead(0) > WATER_LEVEL - 0.1) return
    const left = ahead(0.9)
    const right = ahead(-0.9)
    drive.heading += left > right ? 0.5 : -0.5
    drive.face = drive.heading
  }

  public dispose(): void {
    for (const body of [...this.bodies.values()]) this.drop(body)
  }
}

const isTrek = (group: Camp | Trek): group is Trek => 'route' in group

const between = ([from, to]: readonly [number, number]) => from + Math.random() * (to - from)

const apart = (a: Body, b: Body) =>
  Math.hypot(a.creature.anchor.x - b.creature.anchor.x, a.creature.anchor.z - b.creature.anchor.z)

/** Swing toward a heading rather than snap to it. */
function steer(drive: CreatureDrive, goal: number, dt: number): void {
  const turn = Math.atan2(Math.sin(goal - drive.heading), Math.cos(goal - drive.heading))
  drive.heading += turn * Math.min(1, dt * 3.5)
  drive.face = drive.heading
}
