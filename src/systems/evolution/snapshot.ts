/**
 * Saving the Kinlands. Creatures are packed as bytes, so a few hundred of them take about ten
 * kilobytes. Reading back trusts nothing: a world that doesn't add up is refused whole, and the
 * player gets a new one instead of a broken one.
 */

import { EVOLUTION } from '@core/constants/evolution-config'
import { BODY_PLANS } from '@systems/creatures/genome/body-plans'
import { computeSpeciesId } from '@systems/creatures/genome/genome'
import type { Genome } from '@systems/creatures/genome/types'
import { validateGenome } from '@systems/creatures/genome/validate'
import { type Camp, Evolution, type EvolutionState, type Kind, type Member } from './Evolution'
import { SITES } from './layout'
import { AGES } from './regions'
import { type Form, TRAITS } from './traits'

export const KINLANDS_SAVE_VERSION = 1

export type KinlandsSnapshot = Omit<EvolutionState, 'camps' | 'kinds'> & {
  version: typeof KINLANDS_SAVE_VERSION
  camps: Array<Omit<Camp, 'members'> & { members: string }>
  kinds: Array<Omit<Kind, 'first' | 'look'> & { first: string; look: string }>
}

/** Seed (4), kind (4), age, fed, gift, then the traits. */
const HEAD = 11
const SIZE = HEAD + TRAITS.length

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
    ...structuredClone({ ...state, camps: [], kinds: [] }),
    version: KINLANDS_SAVE_VERSION,
    camps: state.camps.map((camp) => ({ ...camp, members: packMembers(camp.members) })),
    kinds: state.kinds.map((kind) => ({
      ...kind,
      form: structuredClone(kind.form),
      first: toText(kind.first),
      look: toText(kind.look),
    })),
  }
}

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
  const { version, camps, kinds, ...rest } = data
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
    camps: camps.map((camp) => ({ ...camp, members: unpackMembers(camp.members) })),
  }
  const known = new Set(state.kinds.map((k) => k.id))
  const soundKind = (k: Kind) =>
    [k.id, k.parent, k.root, k.seed, k.born, k.died, k.peak].every(whole) &&
    known.has(k.root) &&
    k.first.length === TRAITS.length &&
    k.look.length === TRAITS.length &&
    soundForm(k.form)
  const sites = new Set(state.camps.map((c) => c.site))
  const soundCamp = (c: Camp) =>
    [c.id, c.founded, c.since, c.streak].every(whole) &&
    SITES[c.site] !== undefined &&
    EVOLUTION.CAMP.ROOM[c.level] !== undefined &&
    known.has(c.kind) &&
    c.members.every((m) => known.has(m.kind))
  if (known.size !== state.kinds.length || sites.size !== state.camps.length) return null
  if (!state.kinds.every(soundKind) || !state.camps.every(soundCamp)) return null
  if (!Array.isArray(state.story) || !Array.isArray(state.history)) return null
  return new Evolution(state)
}

/** Whether a body can be grown from it: the same rules every generated creature keeps. */
function soundForm(form: Form): boolean {
  if (!BODY_PLANS[form.bodyPlan]) return false
  const genome = { ...form, rarity: 1 } as unknown as Genome
  return validateGenome(genome).length === 0 && Number.isFinite(computeSpeciesId(genome))
}
