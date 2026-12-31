import { generateSpeciesName } from '@systems/creatures'
import {
  AGES,
  type Evolution,
  type Journey,
  type Kind,
  REGIONS,
  type Reason,
  type RegionId,
  SITES,
} from '@systems/evolution'
import { CRAFTS, craftOfKind } from '@systems/nests'

/** What happened between two visits, most telling first, in plain words. */
export interface News {
  seasons: number
  lines: string[]
  /** Kinds that came to be meanwhile and still live, the most numerous first. */
  newKinds: Kind[]
}

export const nameOf = (world: Evolution, kind: Kind) => generateSpeciesName(world.portrait(kind))

export const countOf = (world: Evolution, id: number) =>
  world.groups().reduce((n, c) => n + c.members.filter((m) => m.kind === id).length, 0)

/** Regions a kind camps in, the busiest first. */
export function homesOf(world: Evolution, id: number): RegionId[] {
  const count = new Map<RegionId, number>()
  for (const camp of world.state.camps) {
    if (camp.kind !== id) continue
    const { region } = SITES[camp.site]
    count.set(region, (count.get(region) ?? 0) + camp.members.length)
  }
  return [...count].sort((a, b) => b[1] - a[1]).map(([region]) => region)
}

/** From the first of its line down to this kind. */
export function lineOf(world: Evolution, kind: Kind): Kind[] {
  const line = [kind]
  for (let at = world.kind(kind.parent); at && !line.includes(at); at = world.kind(at.parent)) {
    line.unshift(at)
  }
  return line
}

const REASONS: Readonly<Record<Reason, string>> = {
  room: 'Looking for room',
  crowded: 'Too crowded at home',
  hungry: 'Not enough to eat at home',
  suited: 'Their bodies suited it better',
  danger: 'Driven out by hunters',
}

/** The regions a journey led from and to: to where it was headed, for one that never got there. */
export function endsOf(journey: Journey): { from: RegionId; to: RegionId } {
  const { route, goal, fate } = journey
  const arrived = fate === 'settled' || fate === 'joined'
  const end = arrived ? route[route.length - 1] : goal
  return { from: SITES[route[0]].region, to: SITES[end].region }
}

/** One journey in two lines: who went where, and how it went. */
export function tellJourney(world: Evolution, journey: Journey): { what: string; how: string } {
  const kind = world.kind(journey.kind)
  const who = kind ? nameOf(world, kind) : 'Travellers'
  const { from, to } = endsOf(journey)
  const became = journey.became >= 0 && world.kind(journey.became)
  const ends: Record<Journey['fate'], string> = {
    walking: `${journey.went} on the way`,
    settled: `${journey.came} of ${journey.went} settled`,
    joined: `${journey.came} of ${journey.went} moved in with their kin`,
    back: 'They turned back',
    lost: 'None of them made it',
  }
  return {
    what: `${who}: ${REGIONS[from].name} to ${REGIONS[to].name}`,
    how: `${REASONS[journey.why]}. ${ends[journey.fate]}${became ? `, and became the ${nameOf(world, became)}` : ''}`,
  }
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

const list = (words: string[]) =>
  words.length < 2 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`

export function newsSince(world: Evolution, season: number): News {
  const events = world.state.story.filter((e) => e.season > season)
  const lines: string[] = []
  const newKinds = world
    .livingKinds()
    .filter((k) => k.born > season && k.parent >= 0 && countOf(world, k.id) > 0)
    .sort((a, b) => countOf(world, b.id) - countOf(world, a.id))
  if (newKinds.length > 0) {
    const [first] = newKinds
    const where = REGIONS[homesOf(world, first.id)[0] ?? first.region].name
    lines.push(
      newKinds.length === 1
        ? `A new kind has evolved: the ${nameOf(world, first)} of ${where}`
        : `${newKinds.length} new kinds have evolved, led by the ${nameOf(world, first)} of ${where}`
    )
  }
  const hunters = events.filter((e) => {
    const kind = world.kind(e.kind)
    return (e.type === 'arrived' || e.type === 'kind') && kind?.form.temperament === 'aggressive'
  })
  const moves = world.state.journeys
    .filter((j) => j.ended > season && (j.fate === 'settled' || j.fate === 'joined'))
    .sort((a, b) => b.came - a.came)
  const [move] = moves
  const mover = move && world.kind(move.kind)
  if (mover) {
    const { from, to } = endsOf(move)
    const more = moves.length - 1
    lines.push(
      `${move.came} ${nameOf(world, mover)}s moved from ${REGIONS[from].name} to ${REGIONS[to].name}${more > 0 ? `, and ${plural(more, 'other group')} moved too` : ''}`
    )
  }
  // One of these at most: who moved, who took up building, or where they spread
  const builder = newKinds.find((k) => {
    const before = world.kind(k.parent)
    const craft = craftOfKind(k)
    return craft && (!before || craftOfKind(before) !== craft)
  })
  const craft = !mover && builder && craftOfKind(builder)
  if (craft)
    lines.push(`The ${nameOf(world, builder)}s have learned to build ${CRAFTS[craft].home}s`)
  if (hunters.some((e) => world.kind(e.kind)?.died === -1)) lines.push('Hunters are about')
  const settled = new Set(events.filter((e) => e.type === 'settled').map((e) => e.region))
  const reached = [...settled].filter(
    (r): r is RegionId => r !== null && world.state.camps.some((c) => SITES[c.site].region === r)
  )
  if (reached.length > 0 && !mover && !craft) {
    lines.push(`Camps have spread to ${list(reached.map((r) => REGIONS[r].name))}`)
  }
  const lost = events.filter((e) => e.type === 'lost').length
  if (lost > 0) lines.push(`${plural(lost, 'kind')} died out`)
  const age = events.filter((e) => e.type === 'age').at(-1)
  if (age) lines.push(`${AGES[world.state.age].name}: ${lowerFirst(AGES[world.state.age].blurb)}`)
  return { seasons: world.season - season, lines, newKinds }
}

/** What a kind builds, and how far they have got with it. */
export function buildsOf(world: Evolution, kind: Kind): string | null {
  const craft = craftOfKind(kind)
  if (!craft) return null
  const homes = world.state.camps.flatMap((c) => c.homes).filter((h) => h.kind === kind.id)
  const up = homes.filter((h) => h.stage >= 1).length
  const begun = homes.length - up
  const told = [up > 0 && `${up} standing`, begun > 0 && `${begun} going up`].filter(Boolean)
  return `Builds ${CRAFTS[craft].home}s${told.length > 0 ? `: ${told.join(', ')}` : ''}`
}

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1)
