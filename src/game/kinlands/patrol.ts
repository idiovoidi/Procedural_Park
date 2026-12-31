import {
  type Camp,
  type Evolution,
  HABITS,
  type Habit,
  type Member,
  SITES,
  T,
} from '@systems/evolution'
import type { Body } from './herd'
import type { Spot } from './ways'

/** Patrols played out near the player. What each temperament does is in `HABITS`. */
export const ROUNDS = {
  /** Seconds between a camp's patrols, from and to. */
  EVERY_S: [18, 45],
  /** Places it stops and looks about on the way round. */
  STOPS: 4,
  LOOK_S: [1.8, 3.6],
  /** How near a stranger is noticed, how near a curious one comes, and how long it is sized up. */
  NOTICE_M: 11,
  APPROACH_M: 3.2,
  MEET_S: 4.5,
  /** Seconds before the same patrol minds strangers again. */
  CALM_S: 25,
  /** Space between those walking in file. */
  FILE_M: 1.9,
  /** From this much eye, a kind goes round at night instead of by day. */
  NIGHT_EYES: 0.72,
  /** No patrol is out longer than this. */
  LONGEST_S: 110,
} as const

export type Patrol = {
  camp: number
  habit: Habit
  party: Body[]
  stops: Spot[]
  at: number
  /** Standing still for this much longer, to look about or to face someone. */
  wait: number
  facing: Spot | null
  calm: number
  spent: number
}

/** Whether a creature of these looks is up and about now. */
export const wakes = (member: Member, night: boolean) =>
  member.traits[T.eye] / 255 > ROUNDS.NIGHT_EYES ? night : !night

/** Set out from a camp with whoever is free, the oldest in front. Null if too few can go. */
export function muster(
  world: Evolution,
  camp: Camp,
  free: Body[],
  night: boolean,
  dry: (centre: Spot, from: number, to: number, toward: number) => Spot
): Patrol | null {
  const kind = world.kind(camp.kind)
  if (!kind) return null
  const habit = HABITS[kind.form.temperament]
  const party = free
    .filter(({ member }) => member.age >= 2 && wakes(member, night))
    .sort((a, b) => b.member.age - a.member.age)
    .slice(0, habit.party)
  if (party.length < 2) return null
  const site = SITES[camp.site]
  // Round one side of the camp: toward where the last patrol found something, if it did
  const news = camp.patrol && SITES[camp.patrol.site]
  const middle = news ? Math.atan2(news.x - site.x, news.z - site.z) : Math.random() * Math.PI * 2
  const sweep = Math.random() < 0.5 ? 1 : -1
  const stops = Array.from({ length: ROUNDS.STOPS }, (_, i) =>
    dry(site, ...habit.range, middle + sweep * (i / (ROUNDS.STOPS - 1) - 0.5) * 2.4)
  )
  return {
    camp: camp.id,
    habit,
    party,
    stops,
    at: 0,
    wait: 0,
    facing: null,
    calm: 0,
    spent: 0,
  }
}

/** What the patrol does about the nearest stranger. Returns false to turn for home. */
export function meet(patrol: Patrol, stranger: Spot | null, dt: number): boolean {
  patrol.calm -= dt
  if (!stranger || patrol.calm > 0) return true
  patrol.calm = ROUNDS.CALM_S
  if (patrol.habit.meets === 'retreat') return false
  patrol.wait = ROUNDS.MEET_S
  patrol.facing = stranger
  return true
}
