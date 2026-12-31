import { MarketSystem } from '@systems/market'
import { ResourceInventory } from '@systems/production'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { GAME_CONFIG } from '../../core/constants'
import { BreedingSystem } from '../../systems/breeding'
import { CaptureSystem } from '../../systems/capture'
import { Codex } from '../../systems/codex'
import type { CreatureInstance, Genome } from '../../systems/creatures'
import { generateGenome, generateSpeciesName } from '../../systems/creatures/genome'
import { CurrencyManager } from '../../systems/currency'
import { FOOD_ITEMS } from '../../systems/food'
import { PenGrid } from '../../systems/park'
import { RESOURCE_TYPES } from '../../systems/production'
import { Roster } from '../../systems/roster'
import type { CreatureStatsView, StatRow } from '../../ui/components/creature-stats'
import { hasGoodsIcon } from '../../ui/components/goods-icons'
import { type CreatureSubject, creatureInView, pickAimed } from './creature-in-view'
import { creatureStatsView } from './creature-stats-view'

const { STUDY_PHOTOS_REQUIRED } = GAME_CONFIG.ECONOMY.CODEX

const at = (x: number, y: number, z: number, radius = 0.8) => ({
  position: new THREE.Vector3(x, y, z),
  radius,
})
const EYE = new THREE.Vector3(0, 1.6, 0)
const AHEAD = new THREE.Vector3(0, 0, -1)

describe('pickAimed', () => {
  it('takes the one in the middle of the view, not the one that is closest', () => {
    const beside = at(3, 1.6, -3)
    const ahead = at(0.2, 1.6, -12)
    expect(pickAimed([beside, ahead], EYE, AHEAD, 25)).toBe(ahead)
  })

  it('takes the front one when two are in line', () => {
    const back = at(0, 1.6, -14)
    const front = at(0, 1.6, -5)
    expect(pickAimed([back, front], EYE, AHEAD, 25)).toBe(front)
  })

  it('prefers a small one close by to one on the horizon behind it', () => {
    const small = at(0, 0.7, -5, 0.4)
    const far = at(0, 1.6, -18)
    expect(pickAimed([far, small], EYE, AHEAD, 25)).toBe(small)
  })

  it('counts the whole body: a big one close by is aimed at by its side', () => {
    expect(pickAimed([at(1.2, 1.6, -2.5, 1.6)], EYE, AHEAD, 25)).not.toBeNull()
    expect(pickAimed([at(1.2, 1.6, -2.5, 0.3)], EYE, AHEAD, 25)).toBeNull()
  })

  it('leaves out what is behind the player or too far off', () => {
    expect(pickAimed([at(0, 1.6, 6), at(0, 1.6, -40)], EYE, AHEAD, 25)).toBeNull()
  })
})

/** A drawn creature, as far as these functions look at one. */
function drawn(genome: Genome, x: number, z: number, visible = true): CreatureInstance {
  const group = new THREE.Group()
  group.position.set(x, 1.6, z)
  group.visible = visible
  return { group, genome } as unknown as CreatureInstance
}

function park() {
  const roster = new Roster()
  const grid = new PenGrid()
  const wild: CreatureInstance[] = []
  const penned: Array<{ creatureId: string; instance: CreatureInstance }> = []
  let lab: CreatureInstance | null = null
  let atHub = true
  const camera = new THREE.PerspectiveCamera()
  camera.position.copy(EYE)
  const capture = new CaptureSystem<CreatureInstance>((c) => c.group.position)
  const systems = {
    roster,
    park: grid,
    breeding: new BreedingSystem(roster, grid, new CurrencyManager(0), 1),
    codex: new Codex(),
    market: new MarketSystem(roster, new ResourceInventory(), new CurrencyManager(0)),
    capture: { getSystem: () => capture },
    creatures: { getCreatures: () => wild, getExperimentCreature: () => lab },
    residents: { getDrawn: () => penned },
    maps: { isAtHub: () => atHub },
    camera: { camera },
  } as unknown as Parameters<typeof creatureInView>[0]
  return {
    systems,
    roster,
    grid,
    wild,
    penned,
    capture,
    setLab: (c: CreatureInstance) => {
      lab = c
    },
    leave: () => {
      atHub = false
    },
    view: (subject: CreatureSubject) => creatureStatsView(systems, subject, false),
  }
}

/** A 4 by 4 fenced pen, with whatever stands in it. */
function fence(grid: PenGrid): string {
  for (let i = 0; i < 4; i++) {
    grid.addFence({ axis: 'h', x: i, z: 0 })
    grid.addFence({ axis: 'h', x: i, z: 4 })
    grid.addFence({ axis: 'v', x: 0, z: i })
    grid.addFence({ axis: 'v', x: 4, z: i })
  }
  return grid.getPens()[0].id
}

const seeds = (test: (g: Genome) => boolean): Genome => {
  for (let seed = 1; seed < 5000; seed++) {
    const g = generateGenome(seed)
    if (test(g)) return g
  }
  throw new Error('no such creature')
}
const section = (v: CreatureStatsView | null, title: string) =>
  v?.sections.find((s) => s.title === title)
const row = (v: CreatureStatsView | null, title: string, label: string): StatRow | undefined =>
  section(v, title)?.rows.find((r) => r.label === label)

describe('creatureInView', () => {
  const genome = generateGenome(3)

  it('names the one looked at, whoever it belongs to', () => {
    const p = park()
    p.wild.push(drawn(genome, 2, -2))
    p.penned.push({ creatureId: 'c7', instance: drawn(genome, 0, -9) })
    expect(creatureInView(p.systems, () => [])?.subject).toEqual({ kind: 'owned', id: 'c7' })
    const instance = drawn(genome, 0, -4)
    const creature = p.roster.add(genome)
    const seen = creatureInView(p.systems, () => [{ creature, instance }])
    expect(seen?.subject.kind).toBe('friend')
    expect(seen?.distance).toBeCloseTo(4)
  })

  it('falls back to the nearest wild one about, but not to one of your own', () => {
    const p = park()
    p.penned.push({ creatureId: 'c7', instance: drawn(genome, 5, 2) })
    expect(creatureInView(p.systems, () => [])).toBeNull()
    p.wild.push(drawn(genome, 0, 20), drawn(genome, 0, 8))
    expect(creatureInView(p.systems, () => [])?.instance).toBe(p.wild[1])
  })

  it('skips what cannot be seen: hidden founders, and the lab from far away', () => {
    const p = park()
    p.wild.push(drawn(genome, 0, -5, false))
    p.setLab(drawn(genome, 0, -6))
    expect(creatureInView(p.systems, () => [])?.subject.kind).toBe('lab')
    p.leave()
    expect(creatureInView(p.systems, () => [])).toBeNull()
  })
})

describe('the stats of your own creature', () => {
  it('shows how it is doing, what it is worth and where it lives', () => {
    const p = park()
    const pen = fence(p.grid)
    const genome = seeds((g) => g.bodyPlan === 'quadruped' && g.size === 'medium')
    const c = p.roster.add(genome, {
      name: 'Alder',
      penId: pen,
      stats: { fullness: 80, happiness: 75, trust: 41 },
    })
    const v = p.view({ kind: 'owned', id: c.id })
    expect(v?.name).toBe('Alder')
    expect(v?.about[0]).toBe(generateSpeciesName(genome))
    expect(v?.bars.map((b) => `${b.label} ${b.text}`)).toEqual(['Fed 80', 'Mood 75', 'Trust 41'])
    expect(v?.tiles.map((t) => t.label)).toEqual(['Worth', 'Makes', 'Lives in'])
    expect(v?.tiles[1].value).toMatch(/^[\d.]+ fibre$/)
    expect(row(v, 'Food and home', 'Pen suits it')?.kind).toBe('bar')
    expect(section(v, 'Genes')).toBeDefined()
  })

  it('says why one makes nothing', () => {
    const p = park()
    const c = p.roster.add(generateGenome(5))
    expect(p.view({ kind: 'owned', id: c.id })?.tiles[1]).toMatchObject({
      value: 'Nothing',
      detail: 'needs a closed pen',
    })
    p.roster.assignToPen(c.id, fence(p.grid))
    p.roster.adjustStats(c.id, { fullness: -100 })
    expect(p.view({ kind: 'owned', id: c.id })?.tiles[1].detail).toBe('too hungry')
  })

  it('links its parents and young, and says when a parent has gone', () => {
    const p = park()
    const [a, b] = [p.roster.add(generateGenome(1)), p.roster.add(generateGenome(2))]
    const kid = p.roster.add(generateGenome(1), {
      name: 'Clover',
      parentIds: [a.id, b.id],
      ageStage: 'hatchling',
    })
    expect(row(p.view({ kind: 'owned', id: a.id }), 'Family', 'Young')).toMatchObject({
      links: [{ id: kid.id, name: 'Clover' }],
    })
    const v = p.view({ kind: 'owned', id: kid.id })
    expect(row(v, 'Family', 'Parents')).toMatchObject({ links: [{ id: a.id }, { id: b.id }] })
    expect(v?.about.at(-1)).toMatch(/hatchling, adult in 40 min$/)
    expect(row(v, 'Family', 'Breeding')).toMatchObject({ value: 'Clover is still growing up' })

    p.roster.remove(b.id)
    expect(row(p.view({ kind: 'owned', id: kid.id }), 'Family', 'Parents')).toMatchObject({
      links: [{ id: a.id }],
      rest: 'one has left the park',
    })
  })

  it('has no page once it is sold', () => {
    const p = park()
    const c = p.roster.add(generateGenome(5))
    p.roster.remove(c.id)
    expect(p.view({ kind: 'owned', id: c.id })).toBeNull()
  })
})

describe('the stats of a wild creature', () => {
  const titles = (v: CreatureStatsView | null) => v?.sections.map((s) => s.title)

  it('shows only what can be seen until its species is studied', () => {
    const p = park()
    const instance = drawn(generateGenome(9), 0, -5)
    p.wild.push(instance)
    const before = p.view({ kind: 'wild', instance })
    expect(titles(before)).toEqual(['Body'])
    expect(before?.tiles.every((t) => t.value === '?')).toBe(true)
    expect(before?.sections[0].hint).toContain(`${STUDY_PHOTOS_REQUIRED} times`)
    // Nothing on the page gives away its nature, its food or its genes.
    const { genome: _, ...words } = before as CreatureStatsView
    expect(JSON.stringify(words).toLowerCase()).not.toContain(instance.genome.temperament)

    for (let i = 0; i < STUDY_PHOTOS_REQUIRED - 1; i++) {
      p.systems.codex.recordPhoto(instance.genome)
    }
    expect(p.view({ kind: 'wild', instance })?.sections[0].hint).toContain('once more')
    p.systems.codex.recordPhoto(instance.genome)
    const after = p.view({ kind: 'wild', instance })
    expect(titles(after)).toEqual(['Food and home', 'In the arena', 'Body', 'Genes'])
    expect(after?.tiles[0].value).toMatch(/^🪙 \d/)
  })

  it('shows its trust against what a crate takes, and goes once it is crated', () => {
    const p = park()
    const instance = drawn(
      seeds((g) => g.archetype === 'terrestrial' && g.rarity < 0.4),
      0,
      -5
    )
    p.wild.push(instance)
    expect(p.view({ kind: 'wild', instance })?.bars[0].text).toBe('0 of 60')
    for (let i = 0; i < 20; i++) p.capture.feed(instance, 'berry')
    expect(p.view({ kind: 'wild', instance })?.bars[0]).toMatchObject({
      text: 'ready to crate',
      tone: 'good',
    })
    p.wild.length = 0
    expect(p.view({ kind: 'wild', instance })).toBeNull()
  })
})

describe('pictures of goods', () => {
  it('has one for every food and everything creatures make, and leaves no emoji but the coin', () => {
    for (const id of [...Object.keys(FOOD_ITEMS), ...RESOURCE_TYPES]) {
      expect(hasGoodsIcon(id), id).toBe(true)
    }
    const p = park()
    for (let seed = 0; seed < 60; seed++) {
      const v = p.view({ kind: 'lab', instance: drawn(generateGenome(seed), 0, -5) })
      // The page draws the coin itself.
      expect(JSON.stringify(v).replaceAll('🪙', '')).not.toMatch(/\p{Extended_Pictographic}/u)
    }
  })
})

describe('the stats of other creatures', () => {
  it("keeps a friend's creature to what you know of its species", () => {
    const p = park()
    const theirs = new Roster().add(generateGenome(12), { name: '<b>Pip</b>' })
    const subject = { kind: 'friend', creature: theirs, instance: drawn(theirs.genome, 0, -4) }
    const v = p.view(subject as CreatureSubject)
    expect(v?.name).toBe('<b>Pip</b>')
    expect(v?.bars).toEqual([])
    expect(v?.sections.map((s) => s.title)).toEqual(['Body'])
    p.roster.add(theirs.genome)
    p.systems.codex.ingestRoster(p.roster)
    expect(p.view(subject as CreatureSubject)?.sections.length).toBeGreaterThan(1)
  })

  it('opens the whole book on the lab creature, and lets it be swapped', () => {
    const p = park()
    const v = p.view({ kind: 'lab', instance: drawn(generateGenome(4), 0, -5) })
    expect(v?.canReroll).toBe(true)
    expect(section(v, 'Genes')).toBeDefined()
  })

  it('has words and bars in range for every kind of creature', () => {
    const p = park()
    for (let seed = 0; seed < 400; seed++) {
      const v = p.view({ kind: 'lab', instance: drawn(generateGenome(seed), 0, -5) })
      const { genome: _, ...words } = v as CreatureStatsView
      expect(JSON.stringify(words)).not.toMatch(/undefined|NaN|null/)
      for (const s of v?.sections ?? []) {
        for (const r of s.rows) {
          if (r.kind !== 'bar') continue
          expect(r.share).toBeGreaterThanOrEqual(0)
          expect(r.share).toBeLessThanOrEqual(100)
        }
      }
    }
  })
})
