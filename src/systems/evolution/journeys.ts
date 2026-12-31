/**
 * Going places in the Kinlands: the ways between camp sites, how far each temperament dares to
 * go, and what a journey is. The simulation moves groups along these ways a stretch a season; the
 * game walks real creatures along the same ones when the player is near.
 */

import type { Genome } from '@systems/creatures/genome/types'
import { NEIGHBOURS, SITES } from './layout'

/** Why a group set off. */
export type Reason = 'room' | 'crowded' | 'hungry' | 'suited' | 'danger'

/** How a journey ended, or 'walking' while it hasn't. */
export const FATES = ['walking', 'settled', 'joined', 'back', 'lost'] as const
export type Fate = (typeof FATES)[number]

/** A move from one region to another, for the map and the story. */
export type Journey = {
  id: number
  kind: number
  why: Reason
  /** Sites passed, the first home first. */
  route: number[]
  /** Where they meant to go. */
  goal: number
  set: number
  /** The season it ended, or -1. */
  ended: number
  fate: Fate
  /** How many set off, and how many arrived. */
  went: number
  came: number
  /** The kind their descendants became there, or -1. */
  became: number
}

/** How a temperament patrols, near and far. */
export type Habit = {
  /** How many stretches of way from home it scouts. */
  reach: number
  /** How far out it walks round its camp, in metres. */
  range: readonly [number, number]
  party: number
  pace: number
  /** What it does about a stranger: goes for a closer look, stands its ground, or turns home. */
  meets: 'approach' | 'stand' | 'retreat'
}

export const HABITS: Readonly<Record<Genome['temperament'], Habit>> = {
  shy: { reach: 2, range: [9, 14], party: 3, pace: 1.25, meets: 'retreat' },
  playful: { reach: 3, range: [12, 22], party: 3, pace: 1.7, meets: 'approach' },
  curious: { reach: 4, range: [16, 30], party: 2, pace: 1.5, meets: 'approach' },
  territorial: { reach: 3, range: [13, 20], party: 4, pace: 1.35, meets: 'stand' },
  aggressive: { reach: 5, range: [22, 38], party: 3, pace: 1.7, meets: 'stand' },
}

/** Metres between two sites. */
export const between = (a: number, b: number) =>
  Math.hypot(SITES[a].x - SITES[b].x, SITES[a].z - SITES[b].z)

/** The way from every site to every other: short hops from place to place, not one long march. */
const WAYS: ReadonlyArray<ReadonlyArray<readonly number[]>> = SITES.map(({ id: start }) => {
  const cost = SITES.map(() => Number.POSITIVE_INFINITY)
  const before = SITES.map(() => -1)
  const open = new Set(SITES.map((s) => s.id))
  cost[start] = 0
  while (open.size > 0) {
    const at = [...open].reduce((a, b) => (cost[b] < cost[a] ? b : a))
    open.delete(at)
    for (const next of NEIGHBOURS[at]) {
      const via = cost[at] + between(at, next) ** 1.6
      if (via >= cost[next]) continue
      cost[next] = via
      before[next] = at
    }
  }
  return SITES.map(({ id }) => {
    const way = [id]
    for (let at = id; at !== start && before[at] >= 0; at = before[at]) way.unshift(before[at])
    return way
  })
})

/** Sites from one to another, both included. */
export const wayTo = (from: number, to: number): readonly number[] => WAYS[from][to]

/** Stretches of way between two sites. */
export const stretches = (from: number, to: number) => WAYS[from][to].length - 1

/** A set of sites as one number, a bit for each. */
export const bit = (site: number) => 2 ** site
export const has = (sites: number, site: number) => Math.floor(sites / bit(site)) % 2 === 1
export const add = (sites: number, site: number) => (has(sites, site) ? sites : sites + bit(site))
export const join = (a: number, b: number) =>
  SITES.reduce((all, s) => (has(b, s.id) ? add(all, s.id) : all), a)

/** Every site within so many stretches of one. */
export const around = (site: number, reach: number) =>
  SITES.reduce((all, s) => (stretches(site, s.id) <= reach ? add(all, s.id) : all), 0)
