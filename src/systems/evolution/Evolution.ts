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

const { LIFE, HUNT, CAMP, KIND, NEWCOMERS } = EVOLUTION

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
  died: Array<{ camp: Camp; member: Member; cause: Cause }>
  moved: Array<{ from: Camp; to: Camp; member: Member }>
}

export type Cause = 'age' | 'hunger' | 'misfit' | 'hunted'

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
    for (const camp of this.state.camps) count += camp.members.length
    return count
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
    for (const camp of [...state.camps]) this.travel(camp, rand, report)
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

  private find(seed: number): { camp: Camp; member: Member } | null {
    for (const camp of this.state.camps) {
      const member = camp.members.find((m) => m.seed === seed)
      if (member) return { camp, member }
    }
    return null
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
    return found !== null && found.camp.members.length > EVOLUTION.LEAVE_ALONE
  }

  /** A player crated this creature: it is gone from its camp, and its traits with it. */
  public take(seed: number): boolean {
    const found = this.find(seed)
    if (!found) return false
    found.camp.members = found.camp.members.filter((m) => m !== found.member)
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
    for (const camp of this.state.camps) for (const m of camp.members) if (!isHunter(m)) count++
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
      camp.members = camp.members.filter((m) => {
        const row = (at.get(m) as number) * ways
        let fed = 0
        for (let w = 0; w < ways; w++) fed += eats[row + w] * share[w]
        const fit = this.comfort(m.traits, camp.site)
        m.fed = Math.min(1.5, (fed / upkeep(m, fit)) * (m.forage ?? 1))
        m.forage = undefined
        if (m.gift > 0) {
          m.gift--
          m.fed = 1.5
        }
        m.age++
        const cause = this.fate(m, fit, chase * exposure, rand)
        if (cause) report.died.push({ camp, member: m, cause })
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
    state.camps = state.camps.filter((camp) => {
      if (camp.members.length > 0) return true
      if (camp.level > 0) this.tell('abandoned', camp.kind, camp.site)
      return false
    })
  }

  /** A full camp sends explorers to found another; now and then somebody moves in next door. */
  private travel(camp: Camp, rand: () => number, report: SeasonReport): void {
    const { state } = this
    const full = camp.members.length >= CAMP.ROOM[camp.level] - 1
    const near = NEIGHBOURS[camp.site]
    if (full && camp.level > 0 && rand() < CAMP.EXPLORE_CHANCE) {
      const free = near.filter((site) => !state.camps.some((c) => c.site === site))
      if (free.length > 0) {
        const party = pickSome(
          camp.members.filter((m) => m.age >= 1),
          CAMP.EXPLORERS,
          rand
        )
        if (party.length === CAMP.EXPLORERS) {
          // They like the look of places that suit them, but will try anywhere
          const appeal = free.map((site) => {
            const fits = party.map((m) => this.comfort(m.traits, site))
            return 0.12 + fits.reduce((sum, f) => sum + f, 0) / fits.length
          })
          const site = free[pickIndex(appeal, rand)]
          const fresh = this.found(site, camp.kind, party)
          camp.members = camp.members.filter((m) => !party.includes(m))
          for (const member of party) report.moved.push({ from: camp, to: fresh, member })
        }
      }
      return
    }
    if (camp.members.length > 3 && rand() < CAMP.VISIT_CHANCE) {
      const hosts = state.camps.filter(
        (c) =>
          c.kind === camp.kind &&
          near.includes(c.site) &&
          c.members.length < CAMP.ROOM[c.level] &&
          SITES[c.site].region === SITES[camp.site].region
      )
      if (hosts.length === 0) return
      const to = hosts[Math.floor(rand() * hosts.length)]
      const [member] = pickSome(camp.members, 1, rand)
      camp.members = camp.members.filter((m) => m !== member)
      to.members.push(member)
      report.moved.push({ from: camp, to, member })
    }
  }

  private found(site: number, kind: number, members: Member[]): Camp {
    const { state } = this
    const { region } = SITES[site]
    const empty = !state.camps.some((c) => SITES[c.site].region === region)
    const camp: Camp = {
      id: state.nextId++,
      site,
      founded: state.season,
      kind,
      since: state.season,
      level: 0,
      streak: 0,
      members,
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
    this.tell('kind', kind.id, camp.site)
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
    for (const camp of state.camps) {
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
