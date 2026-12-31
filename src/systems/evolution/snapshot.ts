/**
 * Saving the Kinlands. Creatures are packed as bytes, so a few hundred of them take about ten
 * kilobytes. Reading back trusts nothing. A kind or a camp that doesn't add up is mended or left out,
 * and the rest of the world lives on. Only what is no world at all is refused, and the player gets a
 * new one instead of a broken one.
 */

import { EVOLUTION } from '@core/constants/evolution-config'
import { BODY_PLANS } from '@systems/creatures/genome/body-plans'
import { computeSpeciesId } from '@systems/creatures/genome/genome'
import type { Genome } from '@systems/creatures/genome/types'
import { validateGenome } from '@systems/creatures/genome/validate'
import { builtLongAgo, soundHomes } from '@systems/nests/homes'
import {
  type Camp,
  Evolution,
  type EvolutionState,
  type Kind,
  type Member,
  type Ruin,
  type Trek,
} from './Evolution'
import { around, FATES, type Fate, type Journey, type Reason } from './journeys'
import { SITES } from './layout'
import { AGES } from './regions'
import { type Form, TRAITS, tidyForm } from './traits'

export const KINLANDS_SAVE_VERSION = 1

export type KinlandsSnapshot = Omit<
  EvolutionState,
  'camps' | 'kinds' | 'treks' | 'journeys' | 'ruins'
> & {
  version: typeof KINLANDS_SAVE_VERSION
  camps: Array<Omit<Camp, 'members'> & { members: string }>
  /** Groups on the way and moves made. Absent in worlds saved before anyone travelled. */
  treks?: Array<Omit<Trek, 'members'> & { members: string }>
  journeys?: PackedJourney[]
  ruins?: Ruin[]
  kinds: Array<Omit<Kind, 'first' | 'look'> & { first: string; look: string }>
}

/** Seed (4), kind (4), age, fed, gift, then the traits. */
const HEAD = 11
const SIZE = HEAD + TRAITS.length

type PackedJourney = [
  id: number,
  kind: number,
  why: string,
  route: number[],
  set: number,
  ended: number,
  fate: string,
  went: number,
  came: number,
  became: number,
  goal: number,
]

const packJourney = (j: Journey): PackedJourney => [
  j.id,
  j.kind,
  j.why,
  [...j.route],
  j.set,
  j.ended,
  j.fate,
  j.went,
  j.came,
  j.became,
  j.goal,
]
/** One journey, or none if it makes no sense. */
const unpackJourney = (p: PackedJourney): Journey[] => {
  const [id, kind, why, route, set, ended, fate, went, came, became, goal] = p
  if (!(why in EVOLUTION.TREK.GO) || !FATES.includes(fate as Fate) || !Array.isArray(route))
    return []
  const [reason, end] = [why as Reason, fate as Fate]
  return [
    {
      id,
      kind,
      why: reason,
      route: [...route],
      goal,
      set,
      ended,
      fate: end,
      went,
      came,
      became,
    },
  ]
}

const toText = (bytes: Uint8Array) => {
  let text = ''
  for (const b of bytes) text += String.fromCharCode(b)
  return btoa(text)
}
const toBytes = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0))

function packMembers(members: readonly Member[]): string {
  const bytes = new Uint8Array(members.length * SIZE)
  const view = new DataView(bytes.buffer)
  members.forEach((m, i) => {
    const at = i * SIZE
    view.setUint32(at, m.seed)
    view.setUint32(at + 4, m.kind)
    bytes[at + 8] = Math.min(255, m.age)
    bytes[at + 9] = Math.round(m.fed * 100)
    bytes[at + 10] = m.gift
    bytes.set(m.traits, at + HEAD)
  })
  return toText(bytes)
}

function unpackMembers(text: string): Member[] {
  const bytes = toBytes(text)
  if (bytes.length % SIZE !== 0) throw new Error('Half a creature')
  const view = new DataView(bytes.buffer)
  return Array.from({ length: bytes.length / SIZE }, (_, i) => {
    const at = i * SIZE
    return {
      seed: view.getUint32(at),
      kind: view.getUint32(at + 4),
      age: bytes[at + 8],
      fed: bytes[at + 9] / 100,
      gift: Math.min(EVOLUTION.GIFT.SEASONS, bytes[at + 10]),
      traits: bytes.slice(at + HEAD, at + SIZE),
    }
  })
}

export function saveWorld({ state }: Evolution): KinlandsSnapshot {
  return {
    ...structuredClone({ ...state, camps: [], kinds: [], treks: [], journeys: [] }),
    journeys: state.journeys.map(packJourney),
    version: KINLANDS_SAVE_VERSION,
    camps: state.camps.map((camp) => ({ ...camp, members: packMembers(camp.members) })),
    treks: state.treks.map((trek) => ({
      ...trek,
      route: [...trek.route],
      members: packMembers(trek.members),
    })),
    kinds: state.kinds.map((kind) => ({
      ...kind,
      form: structuredClone(kind.form),
      first: toText(kind.first),
      look: toText(kind.look),
    })),
  }
}

/** What camps saved before there were patrols and journeys start with. */
const NEWER = { fear: 0, sent: 0, journey: -1, patrol: null }

const whole = (value: unknown): value is number => Number.isInteger(value)

/** The world as it was saved, or null if the data can't be one. */
export function loadWorld(data: unknown): Evolution | null {
  try {
    return read(data as KinlandsSnapshot)
  } catch {
    return null
  }
}

function read(data: KinlandsSnapshot): Evolution | null {
  if (data?.version !== KINLANDS_SAVE_VERSION) return null
  const { version, camps, kinds, treks = [], journeys = [], ruins = [], ...rest } = data
  if (![rest.seed, rest.season, rest.ageEnds, rest.nextId, rest.seen].every(whole)) return null
  if (!(rest.age in AGES) || !(rest.lastHard in AGES) || rest.season < 0) return null
  if (!whole(rest.historyEvery) || rest.historyEvery < 1) return null

  const state: EvolutionState = {
    ...structuredClone(rest),
    kinds: kinds.map((kind) => ({
      ...structuredClone(kind),
      first: toBytes(kind.first),
      look: toBytes(kind.look),
    })),
    camps: camps.map((camp) => ({
      ...NEWER,
      ...camp,
      known: camp.known ?? (SITES[camp.site] ? around(camp.site, 2) : 0),
      members: unpackMembers(camp.members),
    })),
    treks: treks.map((trek) => ({ ...trek, members: unpackMembers(trek.members) })),
    ruins: ruins.map((ruin) => ({ ...structuredClone(ruin), homes: ruin.homes ?? [] })),
    journeys: journeys.flatMap(unpackJourney),
  }
  if (!Array.isArray(state.story) || !Array.isArray(state.history)) return null
  const soundKind = (k: Kind) =>
    [k.id, k.parent, k.root, k.seed, k.born, k.died, k.peak].every(whole) &&
    k.first.length === TRAITS.length &&
    k.look.length === TRAITS.length &&
    mend(k)
  const saved = state.kinds
  state.kinds = saved.filter((k, i) => soundKind(k) && saved.findIndex((o) => o.id === k.id) === i)
  const known = new Set(state.kinds.map((k) => k.id))
  const astray = state.kinds.some((k) => !known.has(k.root))
  if (state.kinds.length < saved.length || astray) relink(state.kinds, saved)
  const sites = new Set<number>()
  const soundCamp = (c: Camp) =>
    [c.id, c.founded, c.since, c.streak, c.known, c.sent, c.journey].every(whole) &&
    Number.isFinite(c.fear) &&
    SITES[c.site] !== undefined &&
    EVOLUTION.CAMP.ROOM[c.level] !== undefined &&
    known.has(c.kind) &&
    !sites.has(c.site)
  state.camps = state.camps.filter((camp) => {
    camp.members = camp.members.filter((m) => known.has(m.kind))
    if (!known.has(camp.kind) && camp.members.length > 0) camp.kind = camp.members[0].kind
    if (!soundCamp(camp) || camp.members.length === 0) return false
    sites.add(camp.site)
    // Builders in a save from before homes have long had theirs
    const kind = state.kinds.find((k) => k.id === camp.kind) as Kind
    camp.homes = camp.homes ? soundHomes(camp.homes, known) : builtLongAgo(camp, kind)
    return true
  })
  const soundRoute = (route: unknown) =>
    Array.isArray(route) && route.length > 1 && route.every((site) => SITES[site] !== undefined)
  const soundTrek = (t: Trek) =>
    [t.id, t.leg, t.tries, t.known, t.came].every(whole) &&
    known.has(t.kind) &&
    soundRoute(t.route) &&
    t.leg >= 0 &&
    t.leg < t.route.length - 1
  const soundJourney = (j: Journey) =>
    [j.id, j.set, j.ended, j.went, j.came, j.became].every(whole) &&
    known.has(j.kind) &&
    Array.isArray(j.route) &&
    j.route.length > 0 &&
    [...j.route, j.goal].every((site) => SITES[site] !== undefined)
  const soundRuin = (r: Ruin) =>
    [r.kind, r.founded, r.left].every(whole) &&
    known.has(r.kind) &&
    SITES[r.site] !== undefined &&
    EVOLUTION.CAMP.ROOM[r.level] !== undefined
  state.treks = state.treks.filter((trek) => {
    trek.members = trek.members.filter((m) => known.has(m.kind))
    return soundTrek(trek) && trek.members.length > 0
  })
  state.ruins = state.ruins.filter(soundRuin)
  for (const ruin of state.ruins) ruin.homes = soundHomes(ruin.homes, known)
  state.journeys = state.journeys.filter(soundJourney)
  // Nobody is left on the way of a group that was left out
  const walking = new Set(state.treks.map((t) => t.id))
  for (const journey of state.journeys) {
    if (journey.fate !== 'walking' || walking.has(journey.id)) continue
    Object.assign(journey, { fate: 'lost', ended: state.season, came: 0 })
  }
  // Nothing left of a world that had someone in it: that is not a world any more
  if (state.camps.length === 0 && camps.length > 0) return null
  return new Evolution(state)
}

/** Put a kind's body right if it can be. False if nothing can be grown from it. */
function mend(kind: Kind): boolean {
  if (!BODY_PLANS[kind.form?.bodyPlan]) return false
  if (!soundForm(kind.form)) kind.form = tidyForm(kind.form)
  return soundForm(kind.form)
}

/** Tie the kinds that are left to their nearest ancestor that is left too. */
function relink(kinds: Kind[], saved: readonly Kind[]): void {
  const left = new Map(kinds.map((k) => [k.id, k]))
  const before = new Map(saved.map((k) => [k.id, k]))
  for (const kind of kinds) {
    for (let i = 0; i < saved.length && !left.has(kind.parent) && kind.parent >= 0; i++) {
      kind.parent = before.get(kind.parent)?.parent ?? -1
    }
  }
  for (const kind of kinds) {
    let root = kind
    for (let i = 0; i < kinds.length; i++) root = left.get(root.parent) ?? root
    kind.root = root.id
  }
}

/** Whether a body can be grown from it: the same rules every generated creature keeps. */
function soundForm(form: Form): boolean {
  const genome = { ...form, rarity: 0 } as unknown as Genome
  return validateGenome(genome).length === 0 && Number.isFinite(computeSpeciesId(genome))
}
