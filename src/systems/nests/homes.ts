/**
 * Homes that creatures build, a season's work at a time. A camp of builders mends what is worn,
 * finishes what it has begun, builds until there is room for everyone, and adds to its homes when
 * it is doing well. What nobody looks after falls down. Only numbers: how a home looks follows
 * from its kind and its seed whenever somebody is there to see it.
 */

import { EVOLUTION } from '@core/constants/evolution-config'
import { hashSeed } from '@systems/creatures/genome/random'
import type { Camp, Kind, Member } from '@systems/evolution/Evolution'
import { type CraftId, craftOf } from './crafts'

const { HOMES, LIFE, CAMP } = EVOLUTION

export type Home = {
  /** Its place in the camp. */
  slot: number
  /** The kind that built it, whose way of building it shows. */
  kind: number
  seed: number
  /** 0 begun, 1 a home, 2 with everything they can think of added. */
  stage: number
  /** 0 new, 1 fallen in. */
  wear: number
  begun: number
  /** Who laid the first piece: a member's seed. */
  maker: number
}

const crafts = new WeakMap<Kind, CraftId | null>()

/** What a kind builds, if it builds. It is settled when the kind begins, and stays. */
export function craftOfKind(kind: Kind): CraftId | null {
  let craft = crafts.get(kind)
  if (craft === undefined) {
    craft = craftOf(asBuilder(kind))
    crafts.set(kind, craft)
  }
  return craft
}

export const asBuilder = ({ form, first, seed, region }: Kind) => ({
  form,
  traits: first,
  line: seed,
  region,
})

/** Big creatures need fewer, bigger homes. */
export const homesFor = ({ form }: Pick<Kind, 'form'>, level: number): number =>
  HOMES.COUNT[form.size === 'large' || form.size === 'huge' ? 'BIG' : 'SMALL'][level]

/** Stage and wear are kept to a thousandth, so a saved world goes on exactly as it was. */
const tidy = (value: number) => Math.round(value * 1000) / 1000

/** Weather and time wear every home; one that is past saving is gone. */
export function weather(homes: Home[], harsh: boolean, tended: boolean): Home[] {
  const { WEAR, HARSH, UNTENDED } = HOMES
  for (const home of homes) {
    home.wear = tidy(home.wear + WEAR * (harsh ? HARSH : 1) * (tended ? 1 : UNTENDED))
  }
  return homes.filter((home) => home.wear < 1)
}

const working = (m: Member) => m.age >= LIFE.ADULT && m.fed >= HOMES.FED_TO_WORK

/** One season of building. */
export function build(camp: Camp, kind: Kind, craft: CraftId, season: number): void {
  const { homes, members } = camp
  const hands = members.filter(working)
  let work = hands.length / HOMES.EFFORT[craft]
  if (work === 0) return
  const theirs = homes.filter((home) => home.kind === kind.id || home.kind === kind.parent)

  // Mend first, the worst before the rest
  for (const home of [...theirs].sort((a, b) => b.wear - a.wear)) {
    if (home.wear < HOMES.MEND_FROM || work <= 0) break
    const mended = Math.min(home.wear, work / HOMES.MEND)
    home.wear = tidy(home.wear - mended)
    work -= mended * HOMES.MEND
  }

  // Then whatever is unfinished, then room for everyone
  const wanted = homesFor(kind, camp.level)
  for (;;) {
    if (work <= 1e-6) return
    let home = theirs.find((h) => h.stage < 1)
    if (!home) {
      if (homes.length >= wanted) {
        // Somebody else's old place is in the way: down it comes
        const old = homes.reduce<Home | null>(
          (a, b) => (theirs.includes(b) || (a && a.wear >= b.wear) ? a : b),
          null
        )
        if (!old || old.wear < HOMES.CLEAR_FROM) break
        homes.splice(homes.indexOf(old), 1)
      }
      const slot = firstFree(homes)
      home = {
        slot,
        kind: kind.id,
        seed: hashSeed(camp.id, slot, season),
        stage: 0,
        wear: 0,
        begun: season,
        maker: hands[slot % hands.length].seed,
      }
      homes.push(home)
      theirs.push(home)
    }
    const done = Math.min(1 - home.stage, work / HOMES.WORK)
    home.stage = done >= 1 - home.stage - 1e-6 ? 1 : tidy(home.stage + done)
    work -= done * HOMES.WORK
  }

  // Everyone housed and nobody hungry: make the plainest one better
  if (camp.level === 0 || meanFed(members) < HOMES.FED_TO_ADD) return
  const plain = theirs.reduce<Home | null>((a, b) => (!a || b.stage < a.stage ? b : a), null)
  if (plain && plain.stage < 2) {
    plain.stage = tidy(Math.min(2, plain.stage + work / HOMES.WORK))
  }
}

const meanFed = (members: readonly Member[]) =>
  members.reduce((sum, m) => sum + m.fed, 0) / Math.max(1, members.length)

function firstFree(homes: readonly Home[]): number {
  for (let slot = 0; ; slot++) if (!homes.some((home) => home.slot === slot)) return slot
}

/** The share of a camp (0 to 1) with a sound roof over it. */
export function shelterOf(camp: Pick<Camp, 'homes' | 'members' | 'level'>, kind: Kind): number {
  if (camp.homes.length === 0 || camp.members.length === 0) return 0
  const beds = CAMP.ROOM[camp.level] / homesFor(kind, camp.level)
  let room = 0
  for (const { stage, wear } of camp.homes) {
    if (stage >= HOMES.ROOFED) room += beds * (1 - wear) * (stage > 1 ? stage : 1)
  }
  return Math.min(1, room / camp.members.length)
}

/** What stood in a camp saved before anyone could build: as many finished homes as it had dens. */
export function builtLongAgo(camp: Pick<Camp, 'id' | 'level' | 'members'>, kind: Kind): Home[] {
  if (!craftOfKind(kind)) return []
  return Array.from({ length: homesFor(kind, camp.level) }, (_, slot) => ({
    slot,
    kind: kind.id,
    seed: hashSeed(camp.id, slot),
    stage: 1,
    wear: 0,
    begun: kind.born,
    maker: camp.members[slot % Math.max(1, camp.members.length)]?.seed ?? 0,
  }))
}

/** The homes in saved data that can be ones, copied. */
export function soundHomes(saved: unknown, known: ReadonlySet<number>): Home[] {
  const slots = new Set<number>()
  const from = (value: unknown, low: number, high: number) =>
    typeof value === 'number' && value >= low && value <= high
  return (Array.isArray(saved) ? saved : []).flatMap((home: Partial<Home> | null) => {
    if (!home || slots.has(home.slot ?? -1)) return []
    const { slot, kind, seed, stage, wear, begun, maker } = home
    const whole = [slot, seed, begun, maker].every((n) => Number.isInteger(n) && (n ?? -1) >= 0)
    if (!whole || !known.has(kind ?? -1) || !from(stage, 0, 2) || !from(wear, 0, 1)) return []
    slots.add(slot as number)
    return [{ slot, kind, seed, stage, wear, begun, maker } as Home]
  })
}
