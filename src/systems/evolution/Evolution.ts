/**
 * Evolution
 * The Kinlands' creatures living, breeding, moving and dying, one season at a time. Nobody is
 * told what to become: each creature eats what its body lets it reach, survives as well as its
 * body suits the place, and passes its traits on with small changes. Camps that do well send
 * explorers out, and a camp whose creatures have drifted far enough becomes a new kind.
 *
 * It is plain numbers: no three.js, no page. Everything random comes from the seed and the
 * season, so the same world always lives through the same history, saved and reloaded or not.
 */

import { EVOLUTION } from '@core/constants/evolution-config'
import { computeSpeciesId, generateGenome } from '@systems/creatures/genome/genome'
import { createSeededRandom, hashSeed } from '@systems/creatures/genome/random'
import type { BodyPlanId, Genome } from '@systems/creatures/genome/types'
import { build, craftOfKind, type Home, shelterOf, weather } from '@systems/nests/homes'
import {
  add,
  around,
  type Fate,
  HABITS,
  has,
  type Journey,
  join,
  type Reason,
  stretches,
  wayTo,
} from './journeys'
import { NEIGHBOURS, type RegionId, SITES } from './layout'
import { AGE_IDS, AGES, type AgeId, HUNTING, REGION_IDS, REGIONS, type Want } from './regions'
import {
  averageTraits,
  expressGenome,
  type Form,
  formOf,
  inherit,
  nextForm,
  readTraits,
  T,
  type Traits,
  tidyForm,
  toByte,
} from './traits'

const { LIFE, HUNT, CAMP, KIND, NEWCOMERS, TREK, PATROL, HOMES } = EVOLUTION

/** One creature, as light as it can be. */
export type Member = {
  /** Its own number: tells it apart, and gives it its markings and habits. */
  seed: number
  kind: number
  /** Seasons lived. */
  age: number
  /** How much of what it needed it found last season; 1 is enough. */
  fed: number
  /** Seasons of plenty left after a player fed it. */
  gift: number
  /** How the foraging it was seen doing went, 1 as expected; only while a player is near. */
  forage?: number
  traits: Traits
}

export type Camp = {
  id: number
  site: number
  founded: number
  /** What its young are born as. */
  kind: number
  /** The season its creatures became this kind here. */
  since: number
  /** 0 a few nests, 1 a camp, 2 a village. */
  level: number
  /** Seasons in a row it has been full (above zero) or nearly empty (below). */
  streak: number
  members: Member[]
  /** The sites its patrols have been to, as bits (`journeys.ts`): only these can be moved to. */
  known: number
  /** 0 calm, and more the more of its own it has seen killed. */
  fear: number
  /** The season it last sent a group away. */
  sent: number
  /** The journey that founded it, until its creatures have become a kind of their own; or -1. */
  journey: number
  /** What its last patrol came across. */
  patrol: Patrol | null
  /** What its creatures have built, and what they found standing. */
  homes: Home[]
}

export type Patrol = {
  season: number
  site: number
  met: 'nobody' | 'kin' | 'strangers' | 'hunters'
  lost: boolean
}

/** A camp that was left, or whose last creature died: something may still stand there. */
export type Ruin = {
  site: number
  kind: number
  /** How big it had been. */
  level: number
  founded: number
  left: number
  /** They went elsewhere, or there was nobody left to go. */
  why: 'moved' | 'died'
  /** What they left standing. */
  homes: Home[]
}

/** A group on its way from one site to another. */
export type Trek = {
  id: number
  kind: number
  why: Reason
  route: number[]
  /** Which site of the route it has reached. It walks to the next one this season. */
  leg: number
  tries: number
  known: number
  /** For a few looking for room: the journey that brought their camp to this region, or -1. */
  came: number
  members: Member[]
}

/** A species of the Kinlands and where it came from. */
export type Kind = {
  id: number
  /** The kind it parted from, or -1 for a line's first. */
  parent: number
  /** The first kind of its line. */
  root: number
  /** Seed of the founder the line goes back to. */
  seed: number
  born: number
  /** The season the last one died, or -1 while any live. */
  died: number
  /** Where it began. */
  region: RegionId
  form: Form
  /** Its average when it began, and now (or when it died out). */
  first: Traits
  look: Traits
  /** Most alive at once. */
  peak: number
}

export type StoryEvent = {
  season: number
  type: 'arrived' | 'settled' | 'kind' | 'lost' | 'age' | 'village' | 'abandoned'
  kind: number
  site: number
  region: RegionId | null
}

export type SeasonReport = {
  born: Array<{ camp: Camp; member: Member }>
  /** `camp` is null for one that died on the way. */
  died: Array<{ camp: Camp | null; member: Member; cause: Cause }>
  moved: Array<{ from: Camp; to: Camp; member: Member }>
}

export type Cause = 'age' | 'hunger' | 'misfit' | 'hunted' | 'journey'

/** Who camped where at one moment: site, kind and members for each camp. */
export type MapPicture = {
  season: number
  camps: Array<[site: number, kind: number, size: number]>
}

export type EvolutionState = {
  seed: number
  season: number
  age: AgeId
  ageEnds: number
  /** The last hard age, so the next one is another. */
  lastHard: AgeId
  nextId: number
  camps: Camp[]
  treks: Trek[]
  /** Moves between regions, the oldest first. */
  journeys: Journey[]
  /** The last camp to have been left at each site that is empty now. */
  ruins: Ruin[]
  kinds: Kind[]
  story: StoryEvent[]
  /** From the first season on, evenly spread, the newest last. */
  history: MapPicture[]
  /** Seasons between pictures: doubles each time they are thinned out. */
  historyEvery: number
  /** The season the player last left, or -1 if they have never been. */
  seen: number
}

/** Founders looked through for a plain one, and the bodies this world begins with. */
const FOUNDER_TRIES = 4000
const FIRST_PLANS = ['quadruped', 'biped', 'hexapod'] as const

export class Evolution {
  public readonly state: EvolutionState
  private readonly kindById = new Map<number, Kind>()

  constructor(state: EvolutionState) {
    this.state = state
    for (const kind of state.kinds) this.kindById.set(kind.id, kind)
  }

  /** A new world: three kinds of plain creature, each with one small camp near the middle. */
  public static begin(seed: number = EVOLUTION.SEED): Evolution {
    const world = new Evolution({
      seed,
      season: 0,
      age: 'mild',
      ageEnds: EVOLUTION.AGE_SEASONS[0],
      lastHard: 'mild',
      nextId: 1,
      camps: [],
      treks: [],
      journeys: [],
      ruins: [],
      kinds: [],
      story: [],
      history: [],
      historyEvery: EVOLUTION.HISTORY.EVERY,
      seen: -1,
    })
    for (const [i, plan] of FIRST_PLANS.entries()) world.arrive([0, 1, 3][i], i + 1, plan)
    world.record()
    return world
  }

  public kind(id: number): Kind | undefined {
    return this.kindById.get(id)
  }

  public get season(): number {
    return this.state.season
  }

  public population(): number {
    let count = 0
    for (const { members } of this.groups()) count += members.length
    return count
  }

  /** Everyone, in camps and on the way between them. */
  public groups(): Array<Camp | Trek> {
    return [...this.state.camps, ...this.state.treks]
  }

  public livingKinds(): Kind[] {
    return this.state.kinds.filter((kind) => kind.died < 0)
  }

  /** The body of one creature, ready to be grown or crated. */
  public genomeOf(member: Member): Genome {
    const kind = this.kindById.get(member.kind)
    if (!kind) throw new Error(`Unknown kind ${member.kind}`)
    return this.portrait(kind, member.traits, member.seed)
  }

  /** What a kind looks like with these traits (its average now, unless told otherwise). */
  public portrait(kind: Kind, traits: Traits = kind.look, seed = hashSeed(kind.id, 77)): Genome {
    const palette = generateGenome(kind.seed).palette
    const root = this.kindById.get(kind.root) ?? kind
    return expressGenome(
      kind.form,
      hashSeed(kind.seed, 0x6b696e),
      {
        scheme: palette.scheme,
        accent: palette.accentHue - palette.baseHue,
        pattern: palette.patternHue - palette.baseHue,
      },
      traits,
      seed,
      this.rarity(kind, root)
    )
  }

  /** The further a kind has come from its founders, the rarer it counts. Never nocturnal-rare. */
  private rarity(kind: Kind, root: Kind): number {
    let steps = 0
    for (let at: Kind | undefined = kind; at && at !== root; at = this.kindById.get(at.parent)) {
      steps++
    }
    return Math.min(0.74, 0.14 + steps * 0.07)
  }

  // ---- One season -----------------------------------------------------------------------------

  public step(): SeasonReport {
    const { state } = this
    state.season++
    const rand = createSeededRandom(hashSeed(state.seed, state.season))
    const report: SeasonReport = { born: [], died: [], moved: [] }

    this.turnAge(rand)
    const game = this.countGame()
    for (const region of REGION_IDS) this.live(region, game, rand, report)
    for (const camp of [...state.camps]) this.breed(camp, rand, report)
    this.settleCamps()
    this.buildHomes()
    this.walk(rand, report)
    for (const camp of [...state.camps]) this.travel(camp, rand, report)
    this.clearEmpty()
    for (const camp of state.camps) this.sendPatrol(camp, rand, report)
    for (const camp of state.camps) this.becomeKind(camp)
    this.countKinds()
    this.newcomers(rand)
    if (state.season % state.historyEvery === 0) this.record()
    return report
  }

  /** Keep a picture of the map as it is, and every other old one once there are too many. */
  private record(): void {
    const { state } = this
    state.history.push({
      season: state.season,
      camps: state.camps.map((c) => [c.site, c.kind, c.members.length]),
    })
    if (state.history.length <= EVOLUTION.HISTORY.PICTURES) return
    state.historyEvery *= 2
    state.history = state.history.filter((p) => p.season % state.historyEvery === 0)
  }

  // ---- What the player does -------------------------------------------------------------------

  private find(seed: number): { group: Camp | Trek; member: Member } | null {
    for (const group of this.groups()) {
      const member = group.members.find((m) => m.seed === seed)
      if (member) return { group, member }
    }
    return null
  }

  /**
   * Something hurt or killed this creature where its camp could see: enough of it and they leave.
   * 1 is one death. Hunters among the creatures do the same by themselves.
   */
  public frighten(seed: number, amount: number): boolean {
    const found = this.find(seed)
    if (!found || !('fear' in found.group)) return false
    found.group.fear = Math.min(2, found.group.fear + amount * TREK.FEAR_PER_KILL * 2)
    return true
  }

  /** A player fed this creature: it does well for a few seasons, and so do its young. */
  public favour(seed: number): boolean {
    const found = this.find(seed)
    if (!found) return false
    found.member.gift = EVOLUTION.GIFT.SEASONS
    return true
  }

  /** Whether its camp can spare it. */
  public canTake(seed: number): boolean {
    const found = this.find(seed)
    return found !== null && found.group.members.length > EVOLUTION.LEAVE_ALONE
  }

  /** A player crated this creature: it is gone from its camp, and its traits with it. */
  public take(seed: number): boolean {
    const found = this.find(seed)
    if (!found) return false
    found.group.members = found.group.members.filter((m) => m !== found.member)
    return true
  }

  private turnAge(rand: () => number): void {
    const { state } = this
    if (state.season < state.ageEnds) return
    const [from, to] = EVOLUTION.AGE_SEASONS
    state.ageEnds = state.season + Math.round(from + rand() * (to - from))
    // Mild years come between the hard ones
    if (state.age === 'mild') {
      const others = AGE_IDS.filter((id) => id !== 'mild' && id !== state.lastHard)
      state.age = others[Math.floor(rand() * others.length)]
      state.lastHard = state.age
    } else state.age = 'mild'
    this.tell('age', -1, -1, null)
  }

  /** Everyone in the world who can be hunted. */
  private countGame(): number {
    let count = 0
    for (const { members } of this.state.camps) for (const m of members) if (!isHunter(m)) count++
    return count
  }

  /** Eat, and survive or not. Everyone in a region shares what grows there. */
  private live(region: RegionId, game: number, rand: () => number, report: SeasonReport): void {
    const here = this.state.camps.filter((camp) => SITES[camp.site].region === region)
    if (here.length === 0) return
    const members = here.flatMap((camp) => camp.members)
    const { livings, exposure } = REGIONS[region]
    const ways = livings.length + 1
    const age = AGES[this.state.age]
    const plenty = age.food[region] ?? 1

    let prey = 0
    for (const m of members) if (!isHunter(m)) prey++
    // Hunters range further than anyone, so part of what they catch comes from other regions
    const catchable = prey + (game - prey) * HUNT.ROAM
    const food = [...livings.map((l) => l.food * plenty), catchable * HUNT.MEAT_PER_PREY]

    // How well each creature could live each way, and how it splits its days between them
    const eats = new Float64Array(members.length * ways)
    const demand = new Float64Array(ways)
    members.forEach((m, i) => {
      let total = 0
      const row = i * ways
      for (let w = 0; w < ways; w++) {
        // Jaws made for meat are poor at everything else
        const skill =
          w < livings.length
            ? suits(m.traits, livings[w].wants) * grinds(m)
            : suits(m.traits, HUNTING.wants)
        eats[row + w] = skill
        total += skill * skill * skill
      }
      const need = needs(m)
      for (let w = 0; w < ways; w++) {
        const skill = eats[row + w]
        eats[row + w] = total > 0 ? (skill * skill * skill * skill) / total : 0
        demand[w] += eats[row + w] * need
      }
    })
    const share = food.map((f, w) => (demand[w] > 0 ? Math.min(2.4, f / demand[w]) : 0))
    const chase = Math.min(1, demand[ways - 1] / Math.max(1, food[ways - 1]))

    const at = new Map<Member, number>(members.map((m, i) => [m, i]))
    for (const camp of here) {
      const watched = camp.patrol?.season === this.state.season - 1 ? PATROL.WATCHED : 1
      camp.fear *= TREK.FEAR_FADES
      const shelter = this.shelter(camp)
      const busy = camp.homes.length > 0 && this.craft(camp) ? HOMES.COST : 0
      camp.members = camp.members.filter((m) => {
        const row = (at.get(m) as number) * ways
        let fed = 0
        for (let w = 0; w < ways; w++) fed += eats[row + w] * share[w]
        const bare = this.comfort(m.traits, camp.site)
        const fit = bare + (1 - bare) * HOMES.SHELTER * shelter
        m.fed = Math.min(1.5, (fed / (upkeep(m, fit) + busy)) * (m.forage ?? 1))
        m.forage = undefined
        if (m.gift > 0) {
          m.gift--
          m.fed = 1.5
        }
        m.age++
        const hidden = m.age <= LIFE.ADULT ? 1 - HOMES.SAFE_YOUNG * shelter : 1
        const cause = this.fate(m, fit, chase * exposure * watched * hidden, rand)
        if (cause) report.died.push({ camp, member: m, cause })
        if (cause === 'hunted') camp.fear += TREK.FEAR_PER_KILL
        return !cause
      })
    }
  }

  private fate(m: Member, fit: number, danger: number, rand: () => number): Cause | null {
    if (rand() < LIFE.BASE_DEATH + Math.max(0, m.age - LIFE.OLD) * LIFE.AGE_DEATH) return 'age'
    if (rand() < LIFE.MISFIT_DEATH * (1 - fit)) return 'misfit'
    if (rand() < LIFE.HUNGER_DEATH * Math.max(0, 0.6 - m.fed)) return 'hunger'
    if (!isHunter(m) && rand() < HUNT.CATCH * danger * easyToCatch(m.traits, fit)) return 'hunted'
    return null
  }

  /** How well a body suits a camp site's weather and ground right now, 0 to 1. */
  public comfort(traits: Traits, site: number): number {
    const { region, depth } = SITES[site]
    let miss = misses(traits, REGIONS[region].climate)
    const lean = AGES[this.state.age].lean[region]
    if (lean) miss += (misses(traits, REGIONS[lean[0]].climate) - miss) * lean[1]
    return 1 / (1 + miss * depth * LIFE.HARDSHIP)
  }

  private breed(camp: Camp, rand: () => number, report: SeasonReport): void {
    const room = CAMP.ROOM[camp.level]
    const adults = camp.members.filter((m) => m.age >= LIFE.ADULT && m.fed >= LIFE.FED_TO_BREED)
    if (adults.length < 2) return
    for (const parent of adults) {
      if (camp.members.length >= room) return
      const luck = parent.gift > 0 ? EVOLUTION.GIFT.BIRTHS : 1
      if (rand() > LIFE.BIRTHS * Math.min(1.25, parent.fed) * luck) continue
      // The better fed of two takes the other half
      const a = adults[Math.floor(rand() * adults.length)]
      const b = adults[Math.floor(rand() * adults.length)]
      const other = a === parent ? b : b === parent ? a : a.fed > b.fed ? a : b
      const child: Member = {
        seed: this.newSeed(),
        kind: camp.kind,
        age: 0,
        fed: 1,
        gift: 0,
        traits: inherit(parent.traits, other.traits, rand),
      }
      camp.members.push(child)
      report.born.push({ camp, member: child })
    }
  }

  /** Camps grow when they stay full, shrink when they thin out, and end when nobody is left. */
  private settleCamps(): void {
    const { state } = this
    for (const camp of state.camps) {
      const room = CAMP.ROOM[camp.level]
      if (camp.members.length >= room - 1) camp.streak = Math.max(1, camp.streak + 1)
      else if (camp.level > 0 && camp.members.length <= CAMP.ROOM[camp.level - 1] - 2) {
        camp.streak = Math.min(-1, camp.streak - 1)
      } else camp.streak = 0
      if (camp.streak >= CAMP.GROW_SEASONS && camp.level < CAMP.ROOM.length - 1) {
        camp.level++
        camp.streak = 0
        if (camp.level === CAMP.ROOM.length - 1) this.tell('village', camp.kind, camp.site)
      } else if (camp.streak <= -CAMP.GROW_SEASONS) {
        camp.level--
        camp.streak = 0
      }
    }
    this.clearEmpty()
  }

  // ---- Homes ----------------------------------------------------------------------------------

  private craft(camp: Camp) {
    const kind = this.kindById.get(camp.kind)
    return kind ? craftOfKind(kind) : null
  }

  private shelter(camp: Camp): number {
    const kind = this.kindById.get(camp.kind)
    return kind ? shelterOf(camp, kind) : 0
  }

  /** A season's building, and a season's weather on everything that stands. */
  private buildHomes(): void {
    const { state } = this
    const harsh = state.age === 'winter' || state.age === 'rains'
    for (const camp of state.camps) {
      const craft = this.craft(camp)
      camp.homes = weather(camp.homes, harsh, craft !== null)
      const kind = this.kindById.get(camp.kind)
      if (craft && kind) build(camp, kind, craft, state.season)
    }
    for (const ruin of state.ruins) ruin.homes = weather(ruin.homes, harsh, false)
  }

  /** Camps end when nobody is left in them. */
  private clearEmpty(): void {
    const { state } = this
    state.camps = state.camps.filter((camp) => {
      if (camp.members.length > 0) return true
      if (camp.level > 0) this.tell('abandoned', camp.kind, camp.site)
      const { site, kind, level, founded, sent, homes } = camp
      const why = sent === state.season ? 'moved' : 'died'
      state.ruins.push({ site, kind, level, founded, left: state.season, why, homes })
      return false
    })
  }

  // ---- Moving ---------------------------------------------------------------------------------

  /** Now and then somebody moves in next door; and a group sets off when there is reason to. */
  private travel(camp: Camp, rand: () => number, report: SeasonReport): void {
    const { state } = this
    const full = camp.members.length >= CAMP.ROOM[camp.level] - 1
    if (full && camp.level > 0) {
      const free = NEIGHBOURS[camp.site].filter((site) => this.isFree(site))
      if (free.length > 0) {
        if (rand() < TREK.GO.room) this.explore(camp, free, rand)
        return
      }
    }
    if ((state.season + camp.id) % TREK.THINK_EVERY === 0 && this.migrate(camp, full, rand)) return
    if (camp.members.length <= 3 || rand() >= CAMP.VISIT_CHANCE) return
    const hosts = state.camps.filter(
      (c) =>
        c.kind === camp.kind &&
        NEIGHBOURS[camp.site].includes(c.site) &&
        c.members.length < CAMP.ROOM[c.level] &&
        SITES[c.site].region === SITES[camp.site].region
    )
    if (hosts.length === 0) return
    const to = hosts[Math.floor(rand() * hosts.length)]
    const [member] = pickSome(camp.members, 1, rand)
    camp.members = camp.members.filter((m) => m !== member)
    to.members.push(member)
    to.known = join(to.known, camp.known)
    report.moved.push({ from: camp, to, member })
  }

  /** Nobody lives there, and nobody is on the way. */
  private isFree(site: number): boolean {
    const { camps, treks } = this.state
    return !camps.some((c) => c.site === site) && !treks.some((t) => t.route.at(-1) === site)
  }

  /** A few from a full camp try their luck next door. */
  private explore(camp: Camp, free: readonly number[], rand: () => number): void {
    const party = pickSome(
      camp.members.filter((m) => m.age >= 1),
      CAMP.EXPLORERS,
      rand
    )
    if (party.length < CAMP.EXPLORERS) return
    // They like the look of places that suit them, but will try anywhere
    const appeal = free.map((site) => 0.12 + mean(party.map((m) => this.comfort(m.traits, site))))
    this.setOff(camp, party, free[pickIndex(appeal, rand)], 'room')
  }

  /** Why this camp would want to be somewhere else, if it does. */
  private unrest(camp: Camp, full: boolean): Reason {
    if (camp.fear > TREK.AFRAID) return 'danger'
    if (mean(camp.members.map((m) => m.fed)) < TREK.HUNGRY) return 'hungry'
    return full ? 'crowded' : 'suited'
  }

  /** Leave for another region if life looks better in a place the patrols have seen. */
  private migrate(camp: Camp, full: boolean, rand: () => number): boolean {
    const { state } = this
    const { members, site } = camp
    if (members.length < TREK.PARTY[0] || state.season - camp.sent < TREK.REST) return false
    if (state.treks.filter((t) => t.why !== 'room').length >= TREK.AT_ONCE) return false
    const why = this.unrest(camp, full)
    const home = SITES[site].region
    const stay = 1 + HOMES.STAY * this.shelter(camp)
    const enough = this.outlook(members, site) * TREK.BETTER[why] * stay
    let best = -1
    let life = enough
    for (const { id, region } of SITES) {
      if (region === home || !has(camp.known, id) || stretches(site, id) > TREK.FAR) continue
      if (!this.isFree(id)) continue
      const there = this.outlook(members, id)
      if (there > life) {
        life = there
        best = id
      }
    }
    if (best < 0 || rand() >= TREK.GO[why]) return false

    // Driven out, they go together. Otherwise those go who suit the new place best, and that is
    // how one kind becomes two
    const driven = why === 'danger' || why === 'hungry'
    const whole = driven && members.length <= TREK.WHOLE
    const [least, most] = TREK.PARTY
    const count = Math.max(least, Math.min(most, Math.floor(members.length * (driven ? 0.7 : 0.5))))
    const party = whole
      ? members
      : [...members]
          .sort((a, b) => this.comfort(b.traits, best) - this.comfort(a.traits, best))
          .slice(0, count)
    this.setOff(camp, party, best, why)
    return true
  }

  /** How good life in a place looks to a group: weather, a way to eat, and food to go round. */
  private outlook(group: readonly Member[], site: number): number {
    const { livings } = REGIONS[SITES[site].region]
    const life = group.map((m) => {
      const eats = livings.map((l) => suits(m.traits, l.wants) * grinds(m))
      if (isHunter(m)) eats.push(suits(m.traits, HUNTING.wants))
      return this.comfort(m.traits, site) * (0.25 + 0.75 * Math.max(...eats))
    })
    return mean(life) * this.plentyAt(SITES[site].region)
  }

  /** Food in a region for each mouth there, 1 or more being enough. */
  private plentyAt(region: RegionId): number {
    const grows = REGIONS[region].livings.reduce((sum, l) => sum + l.food, 0)
    let mouths = 2
    for (const c of this.state.camps)
      if (SITES[c.site].region === region) mouths += c.members.length
    return Math.min(1.2, (grows * (AGES[this.state.age].food[region] ?? 1)) / mouths)
  }

  private setOff(camp: Camp, party: readonly Member[], to: number, why: Reason): void {
    const { state } = this
    const trek: Trek = {
      id: state.nextId++,
      kind: camp.kind,
      why,
      route: [...wayTo(camp.site, to)],
      leg: 0,
      tries: 0,
      known: camp.known,
      came: why === 'room' ? camp.journey : -1,
      members: [...party],
    }
    camp.members = camp.members.filter((m) => !party.includes(m))
    state.treks.push(trek)
    if (why === 'room') return
    camp.sent = state.season
    camp.fear = 0
    state.journeys.push({
      id: trek.id,
      kind: camp.kind,
      why,
      route: [...trek.route],
      goal: to,
      set: state.season,
      ended: -1,
      fate: 'walking',
      went: party.length,
      came: 0,
      became: -1,
    })
    if (state.journeys.length > TREK.REMEMBER) state.journeys.shift()
  }

  /** Every group on the move gets one stretch further, if the country lets it. */
  private walk(rand: () => number, report: SeasonReport): void {
    const { state } = this
    const hunted = new Set<RegionId>()
    for (const c of state.camps) if (c.members.some(isHunter)) hunted.add(SITES[c.site].region)
    for (const trek of [...state.treks]) {
      const site = trek.route[trek.leg + 1]
      const risk = trek.why === 'room' ? 0 : TREK.RISK
      trek.members = trek.members.filter((m) => {
        m.age++
        const hard = TREK.HARD_COUNTRY * (1 - this.comfort(m.traits, site))
        const hunters = hunted.has(SITES[site].region) && !isHunter(m) ? TREK.HUNTERS : 0
        if (risk === 0 || rand() >= risk + hard + hunters) return true
        report.died.push({ camp: null, member: m, cause: 'journey' })
        return false
      })
      trek.leg++
      if (trek.members.length < 2) this.finish(trek, 'lost', report)
      else if (trek.leg >= trek.route.length - 1) this.reach(trek, report)
    }
  }

  /** At the end of its way: settle, move in with its own kind, or look further. */
  private reach(trek: Trek, report: SeasonReport): void {
    const { state } = this
    const site = trek.route[trek.leg]
    const home = SITES[site].region === SITES[trek.route[0]].region
    const here = state.camps.find((c) => c.site === site)
    if (!here) {
      const camp = this.found(site, trek.kind, trek.members, trek.known)
      camp.journey = trek.why === 'room' ? trek.came : trek.id
      this.finish(trek, home ? 'back' : 'settled', report)
      return
    }
    if (
      here.kind === trek.kind &&
      here.members.length + trek.members.length <= CAMP.ROOM[CAMP.ROOM.length - 1]
    ) {
      here.members.push(...trek.members)
      here.known = join(here.known, trek.known)
      this.finish(trek, home ? 'back' : 'joined', report)
      return
    }
    // Taken. Somewhere near, then, or home again
    const near = NEIGHBOURS[site].find((id) => this.isFree(id))
    const next = trek.tries < TREK.TRIES ? near : undefined
    trek.tries++
    const onward = next ?? (trek.tries <= TREK.TRIES + 1 ? trek.route[0] : undefined)
    if (onward === undefined || onward === site) {
      for (const member of trek.members) report.died.push({ camp: null, member, cause: 'journey' })
      trek.members = []
      this.finish(trek, 'lost', report)
      return
    }
    trek.route.push(...wayTo(site, onward).slice(1))
    const journey = state.journeys.find((j) => j.id === trek.id)
    if (journey) journey.route = [...trek.route]
  }

  private finish(trek: Trek, fate: Fate, report: SeasonReport): void {
    const { state } = this
    // One alone doesn't make it
    if (fate === 'lost') {
      for (const member of trek.members) report.died.push({ camp: null, member, cause: 'journey' })
      trek.members = []
    }
    state.treks = state.treks.filter((t) => t !== trek)
    const journey = state.journeys.find((j) => j.id === trek.id)
    if (!journey) return
    journey.fate = fate
    journey.ended = state.season
    journey.came = trek.members.length
    journey.route = trek.route.slice(0, trek.leg + 1)
  }

  // ---- Patrols --------------------------------------------------------------------------------

  /** Some of the camp go and look what is out there: bold kinds far, shy ones hardly at all. */
  private sendPatrol(camp: Camp, rand: () => number, report: SeasonReport): void {
    if (rand() >= PATROL.CHANCE || camp.members.length < 3) return
    const kind = this.kindById.get(camp.kind)
    if (!kind) return
    const { reach } = HABITS[kind.form.temperament]
    const inReach = SITES.filter(({ id }) => id !== camp.site && stretches(camp.site, id) <= reach)
    const unseen = inReach.filter(({ id }) => !has(camp.known, id))
    // Mostly somewhere new, and the next place along rather than one far beyond what they know
    const fresh = unseen.filter(({ id }) => NEIGHBOURS[id].some((n) => has(camp.known, n)))
    const from = fresh.length > 0 && rand() < 0.7 ? fresh : inReach
    if (from.length === 0) return
    const { id: site } = from[Math.floor(rand() * from.length)]
    camp.known = add(camp.known, site)
    const there = this.state.camps.find((c) => c.site === site)
    const met = !there
      ? 'nobody'
      : there.members.some(isHunter)
        ? 'hunters'
        : there.kind === camp.kind
          ? 'kin'
          : 'strangers'
    const lost = met === 'hunters' && camp.members.length > 3 && rand() < PATROL.LOST
    if (lost) {
      const [member] = pickSome(camp.members, 1, rand)
      camp.members = camp.members.filter((m) => m !== member)
      camp.fear += TREK.FEAR_PER_KILL
      report.died.push({ camp, member, cause: 'hunted' })
    }
    if (met === 'kin' && there) there.known = camp.known = join(there.known, camp.known)
    camp.patrol = { season: this.state.season, site, met, lost }
  }

  private found(site: number, kind: number, members: Member[], known = 0): Camp {
    const { state } = this
    const { region } = SITES[site]
    const empty = !state.camps.some((c) => SITES[c.site].region === region)
    const left = state.ruins.find((r) => r.site === site)
    state.ruins = state.ruins.filter((r) => r !== left)
    const camp: Camp = {
      id: state.nextId++,
      site,
      founded: state.season,
      kind,
      since: state.season,
      level: 0,
      streak: 0,
      members,
      known: join(known, around(site, 1)),
      fear: 0,
      sent: state.season,
      journey: -1,
      patrol: null,
      homes: left?.homes ?? [],
    }
    state.camps.push(camp)
    if (empty && state.season > 0) this.tell('settled', kind, site)
    return camp
  }

  /** When a camp's average has left its kind's body behind, its young are born a new kind. */
  private becomeKind(camp: Camp): void {
    const { state } = this
    if (camp.members.length < 4 || state.season - camp.since < KIND.SETTLED_SEASONS) return
    const from = this.kindById.get(camp.kind)
    if (!from) return
    const mean = averageTraits(camp.members.map((m) => m.traits))
    const form = nextForm(from.form, mean, hashSeed(from.seed, 0x7374796c))
    if (form === from.form) return

    const same = speciesOf(form)
    const cousin = state.kinds.find(
      (k) => k.died < 0 && k.root === from.root && speciesOf(k.form) === same
    )
    camp.since = state.season
    if (cousin) {
      camp.kind = cousin.id
      this.becameAfter(camp, cousin.id)
      return
    }
    const look = Uint8Array.from(mean, toByte)
    const kind = this.addKind({
      parent: from.id,
      root: from.root,
      seed: from.seed,
      region: SITES[camp.site].region,
      form,
      first: look,
    })
    camp.kind = kind.id
    this.becameAfter(camp, kind.id)
    this.tell('kind', kind.id, camp.site)
  }

  /** The journey that brought them here led to something new. */
  private becameAfter(camp: Camp, kind: number): void {
    const journey = this.state.journeys.find((j) => j.id === camp.journey)
    if (journey && journey.became < 0 && journey.kind !== kind) journey.became = kind
    camp.journey = -1
  }

  private addKind(from: Omit<Kind, 'id' | 'born' | 'died' | 'look' | 'peak'>): Kind {
    const { state } = this
    const kind: Kind = {
      ...from,
      id: state.nextId++,
      born: state.season,
      died: -1,
      look: from.first.slice(),
      peak: 0,
    }
    state.kinds.push(kind)
    this.kindById.set(kind.id, kind)
    return kind
  }

  /** Bring every kind's numbers and looks up to date, and note the ones that are gone. */
  private countKinds(): void {
    const { state } = this
    const groups = new Map<number, Traits[]>()
    for (const camp of this.groups()) {
      if (!groups.has(camp.kind)) groups.set(camp.kind, [])
      for (const m of camp.members) {
        const group = groups.get(m.kind)
        if (group) group.push(m.traits)
        else groups.set(m.kind, [m.traits])
      }
    }
    for (const kind of state.kinds) {
      if (kind.died >= 0) continue
      const group = groups.get(kind.id)
      // A kind whose first young are still to come has a camp but nobody in it: it lives
      if (!group) {
        kind.died = state.season
        this.tell('lost', kind.id, -1, kind.region)
      } else if (group.length > 0) {
        kind.look = Uint8Array.from(averageTraits(group), toByte)
        kind.peak = Math.max(kind.peak, group.length)
      }
    }
    if (state.kinds.length > KIND.REMEMBER) this.forget()
  }

  /** Let go of the oldest dead ends: kinds that died out and left nobody. */
  private forget(): void {
    const { state } = this
    while (state.kinds.length > KIND.REMEMBER) {
      const parents = new Set(state.kinds.map((k) => k.parent))
      const roots = new Set(state.kinds.filter((k) => k.died < 0).map((k) => k.root))
      const index = state.kinds.findIndex(
        (k) => k.died >= 0 && !parents.has(k.id) && !roots.has(k.id)
      )
      const at = index >= 0 ? index : this.shortenOldest()
      if (at < 0) return
      const [gone] = state.kinds.splice(at, 1)
      this.kindById.delete(gone.id)
    }
    state.journeys = state.journeys.filter((j) => this.kindById.has(j.kind))
    state.ruins = state.ruins.filter((r) => this.kindById.has(r.kind))
    for (const place of [...state.camps, ...state.ruins]) {
      place.homes = place.homes.filter((h) => this.kindById.has(h.kind))
    }
  }

  /** No dead ends left: drop the oldest dead link of a line, joining its children to its parent. */
  private shortenOldest(): number {
    const { kinds } = this.state
    const at = kinds.findIndex((k) => k.died >= 0 && k.id !== k.root)
    if (at < 0) return -1
    for (const kind of kinds) if (kind.parent === kinds[at].id) kind.parent = kinds[at].parent
    return at
  }

  /** Too few left, or just by luck: a plain new kind wanders in and camps in the middle. */
  private newcomers(rand: () => number): void {
    const { state } = this
    const luck = rand()
    const scarce =
      this.livingKinds().length < NEWCOMERS.MIN_KINDS || this.population() < NEWCOMERS.MIN_CREATURES
    const people = this.population()
    const hunters = state.camps.reduce((n, camp) => n + camp.members.filter(isHunter).length, 0)
    const hunt = hunters === 0 && people >= NEWCOMERS.HUNTERS_NEED_PREY
    const chance = scarce
      ? NEWCOMERS.SCARCE_CHANCE
      : hunt
        ? NEWCOMERS.HUNTERS_CHANCE
        : NEWCOMERS.CHANCE
    if (luck > chance) return
    // Hunters come in wherever there is room; anyone else tries the mild middle first
    const free = SITES.filter(
      (site) => (hunt || site.region === 'crossing') && !state.camps.some((c) => c.site === site.id)
    )
    if (free.length === 0) return
    this.arrive(free[Math.floor(rand() * free.length)].id, state.season + 100, undefined, hunt)
  }

  /** A group of a kind this world hasn't seen makes camp. */
  private arrive(site: number, salt: number, plan?: BodyPlanId, hunter = false): void {
    const { state } = this
    const founder = plainFounder(hashSeed(state.seed, salt, 0x666f), plan)
    const first = readTraits(founder)
    // Nothing special about any of it yet: they are all still to become something
    for (const trait of ['girth', 'length', 'head', 'limb', 'tail', 'eye'] as const) {
      first[T[trait]] = Math.round((first[T[trait]] + 128) / 2)
    }
    if (hunter) {
      first[T.bite] = toByte(NEWCOMERS.HUNTER_BITE)
      for (const trait of ['head', 'limb', 'eye'] as const) {
        first[T[trait]] = Math.max(first[T[trait]], toByte(0.72))
      }
      founder.temperament = 'aggressive'
    }
    const kind = this.addKind({
      parent: -1,
      root: -1,
      seed: founder.seed,
      region: SITES[site].region,
      form: tidyForm(formOf(founder)),
      first,
    })
    kind.root = kind.id
    const rand = createSeededRandom(hashSeed(founder.seed, state.season))
    const members = Array.from(
      { length: NEWCOMERS.GROUP },
      (): Member => ({
        seed: this.newSeed(),
        kind: kind.id,
        age: 2 + Math.floor(rand() * 3),
        fed: 1,
        gift: 0,
        traits: inherit(first, first, rand),
      })
    )
    this.found(site, kind.id, members)
    this.tell('arrived', kind.id, site)
  }

  private newSeed(): number {
    return hashSeed(this.state.seed, this.state.nextId++, 0x6d656d)
  }

  private tell(
    type: StoryEvent['type'],
    kind: number,
    site: number,
    region: RegionId | null = site >= 0 ? SITES[site].region : null
  ): void {
    const { story, season } = this.state
    story.push({ season, type, kind, site, region })
    if (story.length > EVOLUTION.STORY_LENGTH) story.shift()
  }
}

/** A middling creature with no frills, so there is everything still to become. */
function plainFounder(seed: number, plan?: BodyPlanId): Genome {
  let founder = generateGenome(hashSeed(seed, 0))
  for (let i = 0; i < FOUNDER_TRIES; i++) {
    founder = generateGenome(hashSeed(seed, i))
    if (
      (plan ? founder.bodyPlan === plan && founder.archetype === 'terrestrial' : true) &&
      founder.size === 'medium' &&
      founder.head.present &&
      founder.head.eyeCount === 2 &&
      founder.horns.count === 0 &&
      founder.spines.count === 0 &&
      founder.palette.scheme === 'analogous' &&
      (founder.wings.pairs === 0 || founder.locomotion === 'fly') &&
      founder.bodyType !== 'bulky' &&
      founder.bodyType !== 'lanky'
    ) {
      break
    }
  }
  return founder
}

/** How far a body is from a list of wants: 0 is perfect. */
function misses(traits: Traits, wants: readonly Want[]): number {
  let miss = 0
  for (const { trait, best, weight } of wants) {
    let gap = Math.abs(traits[T[trait]] / 255 - best)
    if (trait === 'hue' && gap > 0.5) gap = 1 - gap
    miss += weight * gap * gap
  }
  return miss
}

/** 0 to 1: how well a body can live a certain way. */
export const suits = (traits: Traits, wants: readonly Want[]) => Math.exp(-misses(traits, wants))

export const isHunter = (m: Member) => m.traits[T.bite] / 255 > HUNT.HUNTER

const grinds = (m: Member) => 1 - Math.max(0, m.traits[T.bite] / 255 - 0.45) * 1.2

/** Big bodies eat more. */
const needs = (m: Member) => 0.55 + 0.9 * (m.traits[T.size] / 255)

/** Horns, plates, wings and jaws have to be fed too, and so does shivering or panting. */
function upkeep(m: Member, fit: number): number {
  const over = (trait: 'horns' | 'armour' | 'flight' | 'bite') =>
    Math.max(0, m.traits[T[trait]] / 255 - 0.4)
  const parts = over('horns') + over('armour') + over('flight') + over('bite')
  return 1 + LIFE.PART_COST * parts + LIFE.MISFIT_COST * (1 - fit)
}

/** Seen easily, slow, soft or bite-sized: any of them helps a hunter. */
function easyToCatch(traits: Traits, fit: number): number {
  const at = (i: number) => traits[i] / 255
  const giant = Math.max(0, at(T.size) - 0.7) * 2.4
  const defence = at(T.limb) * 0.35 + at(T.armour) * 0.35 + at(T.horns) * 0.25 + giant
  return Math.max(0.08, (1 - 0.6 * fit) * (1.15 - defence))
}

const mean = (list: readonly number[]) =>
  list.reduce((sum, v) => sum + v, 0) / Math.max(1, list.length)

const speciesOf = (form: Form) => computeSpeciesId(form as unknown as Genome)

function pickIndex(weights: readonly number[], rand: () => number): number {
  let roll = rand() * weights.reduce((sum, w) => sum + w, 0)
  for (let i = 0; i < weights.length; i++) {
    roll -= weights[i]
    if (roll < 0) return i
  }
  return weights.length - 1
}

function pickSome<T>(from: readonly T[], count: number, rand: () => number): T[] {
  const pool = [...from]
  const picked: T[] = []
  while (picked.length < count && pool.length > 0) {
    picked.push(...pool.splice(Math.floor(rand() * pool.length), 1))
  }
  return picked
}
