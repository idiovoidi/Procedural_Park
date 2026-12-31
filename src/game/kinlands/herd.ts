import { denSpots } from '@rendering/world/kin-camp'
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
} from '@systems/evolution'
import { WATER_LEVEL } from '@systems/terrain/terrain-height'
import { mouthOf } from './camps'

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
  /** How far from the middle of a den, and of the story stone, a creature keeps its feet. */
  DEN_M: 1.75,
  STONE_M: 0.95,
  FORAGE_M: [8, 18],
  HUNT_M: [14, 30],
  EAT_S: [4, 8],
  REST_S: [9, 24],
  WALK: 1.5,
  TRAVEL: 2.6,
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

export type Body = {
  member: Member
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

  constructor(world: Evolution, host: HerdHost) {
    this.world = world
    this.host = host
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

  public setNight(night: boolean): void {
    this.night = night
  }

  /** The body was crated: forget it without touching the creature. */
  public release(creature: CreatureInstance): void {
    creature.drive = null
    this.bodies.delete(creature.genome.seed)
  }

  public update(dt: number, player: { x: number; z: number }): void {
    this.look -= dt
    if (this.look <= 0) {
      this.look = 0.5
      this.gather(player)
    }
    for (const body of [...this.bodies.values()]) this.act(body, dt, player)
  }

  /** Bring near camps to life and let far ones go back to being numbers. */
  private gather(player: { x: number; z: number }, arriving = false): void {
    const camps = this.world.state.camps
      .map((camp) => {
        const site = SITES[camp.site]
        return { camp, away: Math.hypot(site.x - player.x, site.z - player.z) }
      })
      .sort((a, b) => a.away - b.away)
    const wanted = new Set<number>()
    let room: number = HERD.MAX_BODIES
    this.near.clear()
    this.solid = []
    for (const { camp, away } of camps) {
      const already = camp.members.some((m) => this.bodies.has(m.seed))
      if (away > (already ? HERD.FAR_M : HERD.NEAR_M) || room <= 0) continue
      this.near.add(camp.id)
      this.stand(camp)
      for (const member of camp.members) {
        if (room-- <= 0) break
        wanted.add(member.seed)
        const body = this.bodies.get(member.seed)
        if (body) body.campId = camp.id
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
    for (const den of denSpots(camp.level, camp.id, mouthOf(site))) {
      this.solid.push({ x: site.x + den.x, z: site.z + den.z, r: HERD.DEN_M })
    }
  }

  /** Fill the land at once, for a player who has just landed in it. */
  public arrive(player: { x: number; z: number }): void {
    this.gather(player, true)
    for (const body of this.bodies.values()) body.out = 1
  }

  private embody(camp: Camp, member: Member, where: 'about' | 'den'): Body {
    const site = SITES[camp.site]
    const at = where === 'den' ? this.den(camp) : this.spot(site, 3, 11)
    const creature = this.host.spawn(this.world.genomeOf(member), at.x, at.z)
    const body: Body = {
      member,
      campId: camp.id,
      creature,
      task: { kind: 'rest', left: Math.random() * HERD.REST_S[1] },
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
      body.task = { kind: 'go', ...at, pace: HERD.TRAVEL, arrive: 'rest' }
    }
  }

  private farewell(member: Member, cause: Cause): void {
    const body = this.bodies.get(member.seed)
    if (!body) return
    body.leaving = true
    if (cause === 'hunted') {
      const hunter = this.nearestHunter(body)
      body.task = { kind: 'flee', left: HERD.CHASE_S, from: hunter }
      if (hunter) hunter.task = { kind: 'chase', left: HERD.CHASE_S, after: body }
      return
    }
    const camp = this.campOf(body)
    const at = camp ? this.den(camp) : body.creature.anchor
    body.task = { kind: 'go', x: at.x, z: at.z, pace: HERD.WALK, arrive: 'den' }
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
    task.left -= dt
    if (task.kind === 'rest') {
      drive.crouch = this.night ? 1 : task.left > 3 && body.member.seed % 3 === 0 ? 0.9 : 0
      drive.state = this.night ? 'resting' : 'idle'
      if (task.left <= 0) this.setOut(body)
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
    if (next === 'eat') body.task = { kind: 'eat', left: between(HERD.EAT_S) }
    else if (next === 'rest') body.task = { kind: 'rest', left: between(HERD.REST_S) }
    // Into its den for the last time
    else body.task = { kind: 'rest', left: 1 }
  }

  /** Off to find food, wherever this one's kind finds it. */
  private setOut(body: Body): void {
    const camp = this.campOf(body)
    if (!camp) return
    if (this.night && Math.random() < 0.7) {
      body.task = { kind: 'rest', left: between(HERD.REST_S) }
      return
    }
    const [from, to] = isHunter(body.member) ? HERD.HUNT_M : HERD.FORAGE_M
    const at = this.spot(SITES[camp.site], from, to)
    body.task = { kind: 'go', ...at, pace: HERD.WALK, arrive: 'eat' }
  }

  private goHome(body: Body): void {
    const camp = this.campOf(body)
    if (!camp) return
    const at = this.spot(SITES[camp.site], ...HERD.HOME_M)
    body.task = { kind: 'go', ...at, pace: HERD.WALK, arrive: 'rest' }
  }

  private campOf(body: Body): Camp | undefined {
    return this.world.state.camps.find((c) => c.id === body.campId)
  }

  /** The mouth of one of a camp's dens. */
  private den(camp: Camp): { x: number; z: number } {
    const site = SITES[camp.site]
    const dens = denSpots(camp.level, camp.id, mouthOf(site))
    const den = dens[Math.floor(Math.random() * dens.length)]
    return { x: site.x + den.x * 0.72, z: site.z + den.z * 0.72 }
  }

  /** Somewhere dry between two distances from a place. */
  private spot(
    centre: { x: number; z: number },
    from: number,
    to: number
  ): { x: number; z: number } {
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2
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

const between = ([from, to]: readonly [number, number]) => from + Math.random() * (to - from)

const apart = (a: Body, b: Body) =>
  Math.hypot(a.creature.anchor.x - b.creature.anchor.x, a.creature.anchor.z - b.creature.anchor.z)

/** Swing toward a heading rather than snap to it. */
function steer(drive: CreatureDrive, goal: number, dt: number): void {
  const turn = Math.atan2(Math.sin(goal - drive.heading), Math.cos(goal - drive.heading))
  drive.heading += turn * Math.min(1, dt * 3.5)
  drive.face = drive.heading
}
