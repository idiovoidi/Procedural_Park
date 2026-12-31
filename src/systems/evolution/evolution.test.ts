import { EVOLUTION } from '@core/constants/evolution-config'
import { GAME_CONFIG } from '@core/constants/game-config'
import { generateGenome } from '@systems/creatures/genome/genome'
import { createSeededRandom } from '@systems/creatures/genome/random'
import type { Genome } from '@systems/creatures/genome/types'
import { validateGenome } from '@systems/creatures/genome/validate'
import { describe, expect, it } from 'vitest'
import {
  averageTraits,
  changesBetween,
  Evolution,
  formOf,
  inherit,
  isHunter,
  loadWorld,
  NEIGHBOURS,
  nextForm,
  REGION_IDS,
  type RegionId,
  regionAt,
  regionShares,
  SITES,
  saveWorld,
  T,
  TRAITS,
} from './index'

const grow = (seed: number, seasons: number) => {
  const world = Evolution.begin(seed)
  for (let i = 0; i < seasons; i++) world.step()
  return world
}
const campsIn = (world: Evolution, region: RegionId) =>
  world.state.camps.filter((c) => SITES[c.site].region === region)

describe('the land', () => {
  it('has camps in every region, each reachable from the middle', () => {
    for (const region of REGION_IDS) {
      expect(SITES.filter((s) => s.region === region).length).toBeGreaterThanOrEqual(5)
    }
    const reached = new Set([0])
    const queue = [0]
    for (let at = queue.pop(); at !== undefined; at = queue.pop()) {
      for (const next of NEIGHBOURS[at]) {
        if (!reached.has(next)) queue.push(next)
        reached.add(next)
      }
    }
    expect(reached.size).toBe(SITES.length)
  })

  it('puts every camp in its own region, and shares add up', () => {
    for (const site of SITES) {
      const shares = regionShares(site.x, site.z)
      expect(Object.values(shares).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 4)
      expect(shares[site.region], site.name).toBeGreaterThan(0.4)
      expect(regionAt(site.x, site.z), site.name).toBe(site.region)
    }
  })
})

describe('inheriting', () => {
  it('keeps a child near its parents and gives the same child for the same rolls', () => {
    const { traits } = grow(1, 5).state.camps[0].members[0]
    const rolls = () => {
      let n = 0
      return () => (((n++ * 0.377) % 1) + 1) % 1
    }
    const child = inherit(traits, traits, rolls())
    expect(child).toEqual(inherit(traits, traits, rolls()))
    const moved = child.filter((v, i) => i !== T.hue && Math.abs(v - traits[i]) > 60)
    expect(moved.length).toBeLessThanOrEqual(1)
  })

  it('averages colours round the wheel, not through it', () => {
    const near0 = new Uint8Array(TRAITS.length).fill(128)
    const near1 = near0.slice()
    near0[T.hue] = 6
    near1[T.hue] = 250
    const hue = averageTraits([near0, near1])[T.hue]
    expect(Math.min(hue, 1 - hue)).toBeLessThan(0.02)
  })

  it('changes a body only once the average is clearly past the line', () => {
    const { form, first } = Evolution.begin(1).state.kinds[0]
    const mean = Array.from(first, (b) => b / 255)
    mean[T.size] = 0.65
    expect(nextForm(form, mean, 1)).toBe(form)
    mean[T.size] = 0.72
    const bigger = nextForm(form, mean, 1)
    expect(bigger.size).toBe('large')
    // Going back a little doesn't undo it
    mean[T.size] = 0.62
    expect(nextForm(bigger, mean, 1)).toBe(bigger)
  })
})

describe('natural selection', () => {
  it('starts small and plain in the middle', () => {
    const world = Evolution.begin()
    expect(world.state.camps).toHaveLength(3)
    expect(world.state.camps.every((c) => SITES[c.site].region === 'crossing')).toBe(true)
  })

  it('lives the same history from the same seed', () => {
    expect(saveWorld(grow(5, 120))).toEqual(saveWorld(grow(5, 120)))
    expect(saveWorld(grow(5, 60))).not.toEqual(saveWorld(grow(6, 60)))
  })

  it('fits creatures to their region better and better, whatever the seed', () => {
    const score = { early: 0, late: 0 }
    const looks: Record<string, number[]> = { frost: [], plain: [], fen: [], wood: [] }
    for (let seed = 1; seed <= 5; seed++) {
      const world = Evolution.begin(seed)
      const suited = () => {
        const all = world.state.camps.flatMap((c) =>
          c.members.map((m) => world.comfort(m.traits, c.site))
        )
        return all.reduce((a, b) => a + b, 0) / all.length
      }
      for (let i = 0; i < 60; i++) world.step()
      score.early += suited()
      for (let i = 0; i < 640; i++) world.step()
      score.late += suited()
      for (const region of Object.keys(looks) as RegionId[]) {
        for (const camp of campsIn(world, region)) {
          for (const m of camp.members) looks[region].push(m.traits[T.fur] / 255)
        }
      }
    }
    expect(score.late / 5).toBeGreaterThan(score.early / 5 + 0.1)
    const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length
    // Thick coats in the cold, bare skin in the heat and the wet
    expect(mean(looks.frost)).toBeGreaterThan(mean(looks.plain) + 0.25)
    expect(mean(looks.frost)).toBeGreaterThan(mean(looks.fen) + 0.2)
  })

  it('never dies out, explodes or settles on one kind over a very long time', () => {
    for (let seed = 20; seed < 24; seed++) {
      const world = Evolution.begin(seed)
      const lived = new Set<RegionId>()
      let hunters = 0
      let looks = 0
      for (let i = 1; i <= 1200; i++) {
        world.step()
        if (i < 100 || i % 25 !== 0) continue
        looks++
        const people = world.population()
        expect(people, `seed ${seed} season ${i}`).toBeGreaterThan(25)
        expect(people).toBeLessThanOrEqual(SITES.length * 12)
        expect(world.livingKinds().length, `seed ${seed} season ${i}`).toBeGreaterThanOrEqual(2)
        expect(world.livingKinds().length).toBeLessThan(35)
        hunters += world.state.camps.flatMap((c) => c.members).filter(isHunter).length / people
        for (const region of REGION_IDS) if (campsIn(world, region).length) lived.add(region)
      }
      expect(hunters / looks).toBeLessThan(0.4)
      expect(lived.size).toBe(REGION_IDS.length)
      expect(world.state.kinds.length).toBeLessThanOrEqual(EVOLUTION.KIND.REMEMBER + 1)
      expect(world.state.story.length).toBeLessThanOrEqual(EVOLUTION.STORY_LENGTH)
      expect(world.state.history.length).toBeLessThanOrEqual(EVOLUTION.HISTORY.PICTURES + 1)
    }
  }, 20_000)

  it('never makes a kind that breaks the rules for bodies, whatever its beginnings', () => {
    const problems = new Set<string>()
    for (let seed = 0; seed < 400; seed++) {
      let form = formOf(generateGenome(seed * 97 + 5))
      const rand = createSeededRandom(seed)
      // Swings from one extreme to the other: every part comes and goes, legs too
      for (let i = 0; i < 12; i++) {
        const mean = Float64Array.from({ length: TRAITS.length }, () =>
          rand() < 0.5 ? 0.02 : 0.98
        )
        if (i % 4 === 0) {
          mean[T.limb] = 0.02
          mean[T.length] = 0.98
        }
        form = nextForm(form, mean, seed + i)
        const genome = { ...form, rarity: 0 } as unknown as Genome
        for (const p of validateGenome(genome)) if (i > 0) problems.add(p)
      }
    }
    expect([...problems]).toEqual([])
  })

  it('has only sound kinds in every world, and each world opens again', () => {
    // 187, 714 and 1055 used to grow a kind that couldn't be
    for (const seed of [187, 714, 1055, 21, 22, 23, 24, 25]) {
      const world = Evolution.begin(seed)
      const seen = new Set<number>()
      for (let i = 0; i < 500; i++) {
        world.step()
        for (const kind of world.state.kinds) {
          if (seen.has(kind.id)) continue
          seen.add(kind.id)
          expect(validateGenome(world.portrait(kind))).toEqual([])
        }
      }
      const save = saveWorld(world)
      const back = loadWorld(JSON.parse(JSON.stringify(save))) as Evolution
      expect(saveWorld(back)).toEqual(save)
    }
  }, 30_000)

  it('only makes bodies the game can grow, none too rare to be out by day', () => {
    const world = Evolution.begin(3)
    const species = new Set<number>()
    for (let i = 0; i < 600; i++) {
      world.step()
      if (i % 30) continue
      for (const camp of world.state.camps) {
        const genome = world.genomeOf(camp.members[0])
        expect(validateGenome(genome)).toEqual([])
        expect(genome.rarity).toBeLessThan(0.8)
        species.add(genome.speciesId)
      }
    }
    expect(species.size).toBeGreaterThan(10)
  })

  it('works a season out fast enough to catch up on a night in under two seconds', () => {
    const world = grow(EVOLUTION.SEED, 200)
    const start = performance.now()
    for (let i = 0; i < 200; i++) world.step()
    expect((performance.now() - start) / 200).toBeLessThan(2)
    expect(EVOLUTION.MAX_CATCH_UP * EVOLUTION.SEASON_TICKS).toBe(
      GAME_CONFIG.ECONOMY.OFFLINE_CAP_SECONDS
    )
  })

  it('explains the changes a place asked for', () => {
    const world = grow(EVOLUTION.SEED, 500)
    const reasons = world.livingKinds().flatMap((kind) => {
      const root = world.kind(kind.root)
      if (!root || kind === root) return []
      return changesBetween({ form: root.form, look: root.first }, kind, kind.region)
    })
    expect(reasons.length).toBeGreaterThan(5)
    expect(reasons.filter((r) => r.why).length).toBeGreaterThan(reasons.length / 3)
  })
})

describe('the player', () => {
  it('helps the creatures it feeds have more young', () => {
    let fed = 0
    let left = 0
    for (let seed = 1; seed <= 10; seed++) {
      for (const help of [true, false]) {
        const world = grow(seed, 80)
        const kind = world.state.camps[0].kind
        for (let i = 0; i < 16; i++) {
          if (help && i % 3 === 0) {
            for (const c of world.state.camps) {
              if (c.kind === kind) for (const m of c.members) world.favour(m.seed)
            }
          }
          world.step()
        }
        const count = world.state.camps
          .filter((c) => c.kind === kind)
          .reduce((n, c) => n + c.members.length, 0)
        if (help) fed += count
        else left += count
      }
    }
    expect(fed).toBeGreaterThan(left * 1.1)
  })

  it('takes creatures out for good, but not from a camp that can hardly spare one', () => {
    const world = grow(1, 100)
    const camp = [...world.state.camps].sort((a, b) => b.members.length - a.members.length)[0]
    const { seed } = camp.members[0]
    expect(world.canTake(seed)).toBe(true)
    expect(world.take(seed)).toBe(true)
    expect(world.take(seed)).toBe(false)
    camp.members.length = EVOLUTION.LEAVE_ALONE
    expect(world.canTake(camp.members[0].seed)).toBe(false)
  })
})

describe('saving', () => {
  it('goes on exactly as if it had never been saved, in little space', () => {
    const world = grow(4, 300)
    const text = JSON.stringify(saveWorld(world))
    expect(text.length).toBeLessThan(80_000)
    const back = loadWorld(JSON.parse(text)) as Evolution
    expect(saveWorld(back)).toEqual(saveWorld(world))
    for (let i = 0; i < 50; i++) {
      world.step()
      back.step()
    }
    expect(saveWorld(back)).toEqual(saveWorld(world))
  })

  it('mends a kind that breaks the rules and keeps the whole world', () => {
    const world = grow(4, 300)
    const save = JSON.parse(JSON.stringify(saveWorld(world)))
    const bad = save.kinds.find((k: { id: number }) => k.id === world.state.camps[0].kind)
    Object.assign(bad.form, { bodyPlan: 'serpent', archetype: 'aerial', torsoShape: 'box' })
    const back = loadWorld(save) as Evolution
    expect(back.population()).toBe(world.population())
    expect(back.state.kinds.length).toBe(world.state.kinds.length)
    for (const kind of back.state.kinds) expect(validateGenome(back.portrait(kind))).toEqual([])
    for (let i = 0; i < 50; i++) back.step()
  })

  it('leaves out a kind that is past mending and keeps the rest', () => {
    const world = grow(4, 300)
    const parents = new Set(world.state.kinds.map((k) => k.parent))
    for (const lost of world.state.kinds.filter((k) => k.died < 0 || parents.has(k.id))) {
      const save = JSON.parse(JSON.stringify(saveWorld(world)))
      save.kinds.find((k: { id: number }) => k.id === lost.id).form.bodyPlan = 'table'
      const back = loadWorld(save) as Evolution
      expect(back).not.toBeNull()
      const ids = new Set(back.state.kinds.map((k) => k.id))
      expect(ids.size).toBe(world.state.kinds.length - 1)
      for (const kind of back.state.kinds) {
        expect(ids.has(kind.root)).toBe(true)
        expect(kind.parent === -1 || ids.has(kind.parent)).toBe(true)
      }
      const others = world
        .groups()
        .flatMap((c) => c.members)
        .filter((m) => m.kind !== lost.id)
      expect(back.population()).toBe(others.length)
      for (let i = 0; i < 30; i++) back.step()
    }
  })

  it('refuses what is not a world instead of breaking', () => {
    const good = () => JSON.parse(JSON.stringify(saveWorld(grow(4, 60))))
    expect(loadWorld(good())).not.toBeNull()
    const broken = [
      null,
      'x',
      {},
      { ...good(), version: 9 },
      { ...good(), season: 'soon' },
      { ...good(), age: 'ice cream' },
      { ...good(), kinds: [] },
      { ...good(), camps: [{ ...good().camps[0], members: 'AAAA' }] },
      { ...good(), camps: [{ ...good().camps[0], site: 99 }] },
      { ...good(), story: null },
    ]
    for (const data of broken) expect(loadWorld(data)).toBeNull()
    const legs = good()
    for (const kind of legs.kinds) kind.form.bodyPlan = 'table'
    expect(loadWorld(legs)).toBeNull()
  })
})
