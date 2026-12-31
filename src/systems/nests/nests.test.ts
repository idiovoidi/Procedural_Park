import { EVOLUTION } from '@core/constants/evolution-config'
import { Evolution, type Kind, loadWorld, SITES, saveWorld, T } from '@systems/evolution'
import { describe, expect, it } from 'vitest'
import {
  asBuilder,
  build,
  CRAFT_IDS,
  craftOf,
  craftOfKind,
  type Home,
  homesFor,
  shelterOf,
  styleOf,
  weather,
} from '.'

const { HOMES } = EVOLUTION

function grow(seed: number, seasons: number): Evolution {
  const world = Evolution.begin(seed)
  for (let i = 0; i < seasons; i++) world.step()
  return world
}

const worlds = [1, 2, 3, 4].map((seed) => grow(seed, 400))
const everyKind = worlds.flatMap((world) => world.livingKinds())
const homes = (world: Evolution) => world.state.camps.flatMap((camp) => camp.homes)

/** A camp of builders with homes, and its kind. */
function buildersIn(world: Evolution) {
  for (const camp of world.state.camps) {
    const kind = world.kind(camp.kind)
    const craft = kind && craftOfKind(kind)
    if (kind && craft && camp.homes.length > 0) return { camp, kind, craft }
  }
  throw new Error('nobody builds')
}

describe('who builds', () => {
  it('is some kinds and not others, each in one of several ways', () => {
    const builders = everyKind.filter((kind) => craftOfKind(kind))
    expect(builders.length).toBeGreaterThan(everyKind.length * 0.3)
    expect(builders.length).toBeLessThan(everyKind.length * 0.85)
    const crafts = new Set(builders.map((kind) => craftOfKind(kind)))
    expect(crafts.size).toBeGreaterThanOrEqual(4)
    for (const craft of crafts) expect(CRAFT_IDS).toContain(craft)
  })

  it('is never hunters, nor those with nothing to hold a stick with', () => {
    for (const { form, ...kind } of everyKind.map(asBuilder)) {
      const fierce = { ...form, temperament: 'aggressive' as const }
      const bare = { ...form, limbSets: [], wings: { ...form.wings, pairs: 0 as const } }
      expect(craftOf({ ...kind, form: fierce })).toBeNull()
      expect(craftOf({ ...kind, form: bare })).toBeNull()
    }
  })

  it('has a style that follows the family and changes with the body', () => {
    const kind = everyKind.find((k) => craftOfKind(k)) as Kind
    const builder = asBuilder(kind)
    expect(styleOf(builder)).toEqual(styleOf(asBuilder({ ...kind })))
    const bigger = Uint8Array.from(builder.traits)
    bigger[T.size] = 250
    const grown = styleOf({ ...builder, traits: bigger })
    expect(grown.scale).toBeGreaterThan(0.95)
    expect(grown.clan).toBe(styleOf(builder).clan)
    for (const other of everyKind) {
      for (const value of Object.values(styleOf(asBuilder(other)))) {
        expect(value).toBeGreaterThanOrEqual(0)
        expect(value).toBeLessThanOrEqual(1)
      }
    }
  })
})

describe('building', () => {
  const { camp: busy, kind, craft } = buildersIn(worlds[0])
  const crew = (count: number, fed = 1) => ({
    ...busy,
    level: 1 as const,
    homes: [] as Home[],
    members: Array.from({ length: count }, (_, i) => ({
      ...busy.members[0],
      seed: i + 1,
      age: 5,
      fed,
    })),
  })

  it('raises a home over several seasons, then the rest, then adds to them', () => {
    const camp = crew(6)
    build(camp, kind, craft, 1)
    expect(camp.homes).toHaveLength(1)
    expect(camp.homes[0].stage).toBeGreaterThan(0)
    expect(camp.homes[0].stage).toBeLessThan(1)
    for (let season = 2; season < 60; season++) build(camp, kind, craft, season)
    expect(camp.homes).toHaveLength(homesFor(kind, 1))
    expect(camp.homes.every((home) => home.stage >= 1)).toBe(true)
    expect(camp.homes.some((home) => home.stage > 1)).toBe(true)
    expect(new Set(camp.homes.map((home) => home.slot)).size).toBe(camp.homes.length)
    expect(shelterOf(camp, kind)).toBe(1)
  })

  it('goes faster with more of them, and not at all when they are hungry', () => {
    const [few, many, hungry] = [crew(2), crew(8), crew(8, 0.2)]
    for (const camp of [few, many, hungry]) build(camp, kind, craft, 1)
    expect(many.homes[0].stage).toBeGreaterThan(few.homes[0].stage)
    expect(hungry.homes).toHaveLength(0)
    expect(shelterOf(hungry, kind)).toBe(0)
  })

  it('mends what is worn, and what nobody mends falls down', () => {
    const camp = crew(8)
    for (let season = 1; season < 40; season++) build(camp, kind, craft, season)
    for (const home of camp.homes) home.wear = 0.6
    for (let season = 40; season < 60; season++) build(camp, kind, craft, season)
    expect(Math.max(...camp.homes.map((home) => home.wear))).toBeLessThan(HOMES.MEND_FROM + 0.05)

    let left = camp.homes
    let seasons = 0
    while (left.length > 0 && seasons < 500) {
      left = weather(left, false, false)
      seasons++
    }
    expect(seasons).toBeGreaterThan(20)
    expect(seasons).toBeLessThan(200)
  })

  it("clears away others' worn homes when there is no room for its own", () => {
    const camp = crew(6)
    const old = { slot: 0, kind: 999, seed: 1, stage: 1, wear: 0.5, begun: 0, maker: 1 }
    camp.homes = Array.from({ length: homesFor(kind, 1) }, (_, slot) => ({ ...old, slot }))
    const sound = structuredClone(camp)
    for (const home of sound.homes) home.wear = 0
    for (let season = 1; season < 90; season++) {
      build(camp, kind, craft, season)
      build(sound, kind, craft, season)
    }
    expect(camp.homes.every((home) => home.kind === kind.id)).toBe(true)
    expect(sound.homes.every((home) => home.kind === 999)).toBe(true)
  })
})

describe('homes in the Kinlands', () => {
  it('stand in the camps of builders, and stay behind for a while when they leave', () => {
    let left = 0
    for (const world of worlds) {
      expect(homes(world).length).toBeGreaterThan(5)
      for (const { homes, site } of [...world.state.camps, ...world.state.ruins]) {
        expect(SITES[site]).toBeDefined()
        expect(new Set(homes.map((home) => home.slot)).size).toBe(homes.length)
        for (const home of homes) {
          expect(world.kind(home.kind)).not.toBeNull()
          expect(home.wear).toBeLessThan(1)
          expect(home.stage).toBeLessThanOrEqual(2)
        }
      }
      left += world.state.ruins.reduce((sum, ruin) => sum + ruin.homes.length, 0)
    }
    expect(left).toBeGreaterThan(0)
  })

  it('do not let builders crowd everyone else out over a very long time', () => {
    let builders = 0
    let all = 0
    for (const seed of [11, 12]) {
      const world = grow(seed, 900)
      for (const { kind: id, members } of world.state.camps) {
        const kind = world.kind(id)
        all += members.length
        if (kind && craftOfKind(kind)) builders += members.length
      }
      expect(world.livingKinds().length).toBeGreaterThan(3)
    }
    expect(builders / all).toBeGreaterThan(0.2)
    expect(builders / all).toBeLessThan(0.9)
  }, 20_000)

  it('are saved and go on exactly as they were', () => {
    const world = worlds[1]
    const back = loadWorld(JSON.parse(JSON.stringify(saveWorld(world)))) as Evolution
    expect(homes(back)).toEqual(homes(world))
    const again = loadWorld(JSON.parse(JSON.stringify(saveWorld(world)))) as Evolution
    for (let i = 0; i < 60; i++) {
      back.step()
      again.step()
    }
    expect(saveWorld(back)).toEqual(saveWorld(again))
    expect(homes(back)).not.toEqual(homes(world))
  })

  it('are already there in a world saved before anyone could build', () => {
    const saved = JSON.parse(JSON.stringify(saveWorld(worlds[2])))
    for (const place of [...saved.camps, ...saved.ruins]) delete place.homes
    const world = loadWorld(saved) as Evolution
    expect(world.season).toBe(worlds[2].season)
    expect(world.population()).toBe(worlds[2].population())
    for (const camp of world.state.camps) {
      const kind = world.kind(camp.kind) as Kind
      expect(camp.homes.length).toBe(craftOfKind(kind) ? homesFor(kind, camp.level) : 0)
    }
    for (let i = 0; i < 40; i++) world.step()
    expect(homes(world).length).toBeGreaterThan(0)
  })

  it('that make no sense are left out on loading, and the rest kept', () => {
    const { camp } = buildersIn(worlds[3])
    const [good] = camp.homes
    const at = worlds[3].state.camps.indexOf(camp)
    const load = (homes: unknown) => {
      const saved = JSON.parse(JSON.stringify(saveWorld(worlds[3])))
      saved.camps[at].homes = homes
      const world = loadWorld(saved) as Evolution
      world.step()
      return world.state.camps
        .find((c) => c.id === camp.id)
        ?.homes.filter((h) => h.begun < world.season)
    }
    for (const bad of [
      'many',
      [{ ...good, wear: 2 }],
      [{ ...good, stage: null }],
      [{ ...good, kind: 987654 }],
      [null],
    ]) {
      expect(load(bad)?.some((home) => home.seed === good.seed)).toBe(false)
    }
    expect(load([null, good, good, { ...good, slot: 'x' }])?.map((home) => home.seed)).toContain(
      good.seed
    )
  })
})
