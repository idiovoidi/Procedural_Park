import { Evolution } from '@systems/evolution'
import { describe, expect, it } from 'vitest'
import { buildsOf, countOf, homesOf, lineOf, nameOf, newsSince, tellJourney } from './story'

function worldAfter(seasons: number, seed = 7707): Evolution {
  const world = Evolution.begin(seed)
  for (let i = 0; i < seasons; i++) world.step()
  return world
}

describe('the news from the Kinlands', () => {
  it('has nothing to tell of the season you left in', () => {
    const world = worldAfter(100)
    expect(newsSince(world, world.season)).toEqual({ seasons: 0, lines: [], newKinds: [] })
  })

  it('leads with the new kinds after a long absence, in a few plain lines', () => {
    const world = worldAfter(700)
    const news = newsSince(world, 40)
    expect(news.seasons).toBe(660)
    expect(news.newKinds.length).toBeGreaterThan(0)
    expect(news.lines[0]).toMatch(/new kinds? ha(s|ve) evolved/)
    expect(news.lines[0]).toContain(nameOf(world, news.newKinds[0]))
    expect(news.lines.length).toBeLessThanOrEqual(5)
    for (const line of news.lines) expect(line).not.toMatch(/undefined|NaN|null/)
  })

  it('only counts kinds that are still alive as new', () => {
    const world = worldAfter(700)
    for (const kind of newsSince(world, 40).newKinds) {
      expect(countOf(world, kind.id)).toBeGreaterThan(0)
      expect(kind.born).toBeGreaterThan(40)
    }
  })
})

describe('what a kind builds', () => {
  it('is told in a few words with how it is going, and only of builders', () => {
    const world = worldAfter(400)
    const told = world.livingKinds().map((kind) => buildsOf(world, kind))
    expect(told).toContain(null)
    expect(told.some((line) => /^Builds [a-z ]+s: \d+ standing/.test(line ?? ''))).toBe(true)
    for (const line of told) expect(line ?? '').not.toMatch(/undefined|NaN|false/)
  })
})

describe('a line of descent', () => {
  it('runs from the first ancestor to the kind itself, in the order they came to be', () => {
    const world = worldAfter(700)
    const changed = world.livingKinds().filter((k) => k.parent >= 0)
    expect(changed.length).toBeGreaterThan(0)
    for (const kind of changed) {
      const line = lineOf(world, kind)
      expect(line.at(-1)).toBe(kind)
      const born = line.map((k) => k.born)
      expect(born).toEqual([...born].sort((a, b) => a - b))
    }
  })

  it('knows where each kind camps', () => {
    const world = worldAfter(300)
    for (const camp of world.state.camps)
      expect(homesOf(world, camp.kind).length).toBeGreaterThan(0)
  })
})

describe('journeys told', () => {
  it('says who went where, when and why, in plain words', () => {
    const world = worldAfter(700)
    expect(world.state.journeys.length).toBeGreaterThan(0)
    for (const journey of world.state.journeys) {
      const { what, how } = tellJourney(world, journey)
      expect(`${what} ${how}`).not.toMatch(/undefined|NaN|null|-1/)
      const [, from, to] = what.match(/: (.+) to (.+)/) ?? []
      expect(from).toBeTruthy()
      expect(to).not.toBe(from)
    }
  })

  it('puts the latest move on the arrival card', () => {
    const world = worldAfter(700)
    const settled = world.state.journeys.filter((j) => j.fate === 'settled')
    const since = settled[0].set - 1
    expect(newsSince(world, since).lines.some((line) => / moved from /.test(line))).toBe(true)
  })
})
