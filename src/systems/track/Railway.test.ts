import { GAME_CONFIG } from '@core/constants'
import { type LandSide, landOffer, stripShape, stripsBought } from '@systems/build/land'
import { type Footprint, shapesOverlap } from '@systems/layout/footprint'
import { buildZoneFootprint, PARK_RADIUS, parkFootprints } from '@systems/layout/park-sites'
import { WorldLayout } from '@systems/layout/WorldLayout'
import type { GridBounds } from '@systems/park'
import { createRng } from '@systems/terrain/noise-utils'
import { describe, expect, it, vi } from 'vitest'
import { Railway, type RailwaySnapshot } from './Railway'
import { buildTrackPath, sharpestBend, type TrackPath, trackFootprints } from './track-path'

const flat = () => -0.1
const FIRST = GAME_CONFIG.PARK.INITIAL_BOUNDS
const sites = parkFootprints().filter((f) => f.kind !== 'boundary' && f.kind !== 'build-zone')
const newPark = (seed?: number) => new Railway(flat, sites, buildZoneFootprint(), seed)

const R = GAME_CONFIG.RAILWAY
const bendOf = (railway: Railway) => sharpestBend(railway.getPath().trackCurve, R.BEND_METRES)

const laid = (path: TrackPath): Footprint[] => trackFootprints(path.trackCurve, path.stations)

/** What the rails and platforms run into: buildings, or the given land. */
function hits(path: TrackPath, bounds: GridBounds): string[] {
  const solid = [...sites, buildZoneFootprint(bounds)]
  return laid(path).flatMap((piece) =>
    solid.filter((s) => shapesOverlap(piece.shape, s.shape)).map((s) => `${piece.id}/${s.id}`)
  )
}

/** Buy up to `most` strips of land at random, as the game allows it with this track laid. */
function buyLand(path: TrackPath, from: GridBounds, most: number, rand: () => number): GridBounds {
  const layout = new WorldLayout()
  layout.add(...parkFootprints(), ...laid(path))
  let bounds = from
  for (let n = 0; n < most; n++) {
    const offers = (['minX', 'maxX', 'minZ', 'maxZ'] as LandSide[])
      .map((side) => landOffer(bounds, side))
      .filter((o) => o && !layout.blockReason(stripShape(o.strip), 0, ['build-zone']))
    const offer = offers[Math.floor(rand() * offers.length)]
    if (!offer) break
    bounds = offer.bounds
  }
  return bounds
}

const throughJson = (railway: Railway): RailwaySnapshot =>
  JSON.parse(JSON.stringify(railway.serialize()))

/** Exact positions all the way round, rails and ride. */
const shapeOf = (path: TrackPath) => ({
  rails: path.trackCurve.getSpacedPoints(60).map((p) => p.toArray()),
  ride: path.rideCurve.getSpacedPoints(60).map((p) => p.toArray()),
  stations: path.stations,
})

describe('a park keeps one railway', () => {
  it('has exactly the same track, ride and stations however often it is loaded', () => {
    const first = newPark(123.4)
    let save = throughJson(first)
    for (let load = 0; load < 5; load++) {
      const again = newPark() // a fresh page draws a random one before the save is read
      expect(again.restore(save)).toBe(true)
      expect(shapeOf(again.getPath())).toEqual(shapeOf(first.getPath()))
      save = throughJson(again)
    }
    expect(save).toEqual(throughJson(first))
  })

  it('gives new parks different tracks, each clear of the buildings and the first land, with no kinks', () => {
    const shapes = new Set<string>()
    for (let seed = 0; seed < 60; seed++) {
      const railway = newPark(seed * 17.3)
      expect(hits(railway.getPath(), FIRST), `seed ${seed}`).toEqual([])
      expect(bendOf(railway), `seed ${seed}`).toBeLessThanOrEqual(R.GENTLE_BEND_DEG)
      shapes.add(JSON.stringify(railway.serialize()))
    }
    expect(shapes.size).toBe(60)
  })

  it('stays clear of land bought beside it, after a reload too', () => {
    const rand = createRng(5)
    for (let seed = 0; seed < 20; seed++) {
      const railway = newPark(seed * 31.7)
      const bounds = buyLand(railway.getPath(), FIRST, 99, rand)
      expect(stripsBought(bounds)).toBeGreaterThanOrEqual(5) // still room to grow
      const again = newPark()
      again.restore(throughJson(railway))
      expect(hits(again.getPath(), bounds), `seed ${seed}`).toEqual([])
    }
  })

  it('tells listeners only when the track really changes', () => {
    const railway = newPark(1)
    const other = newPark(2)
    const told = vi.fn()
    railway.onChange(told)
    railway.restore(throughJson(railway))
    expect(told).not.toHaveBeenCalled()
    railway.restore(throughJson(other))
    expect(told).toHaveBeenCalledOnce()
    expect(shapeOf(told.mock.calls[0][0])).toEqual(shapeOf(other.getPath()))
  })
})

describe('a park saved before tracks were kept', () => {
  it('gets a track round the land it owns, whatever it bought over many sessions', () => {
    const rand = createRng(77)
    for (let park = 0; park < 24; park++) {
      // Each old session had its own random track, and land was bought beside every one of them
      let bounds: GridBounds = FIRST
      const sessions = 1 + (park % 12)
      for (let s = 0; s < sessions; s++) {
        const track = buildTrackPath(flat, rand() * 1000, [...sites, buildZoneFootprint()])
        bounds = buyLand(track, bounds, 1 + (park % 4), rand)
      }
      const railway = newPark()
      railway.layRound(buildZoneFootprint(bounds))
      expect(hits(railway.getPath(), bounds), JSON.stringify(bounds)).toEqual([])
      expect(bendOf(railway), JSON.stringify(bounds)).toBeLessThan(100) // never a hairpin
    }
  })

  it('gets the same one every time, even if it is never saved again', () => {
    const land = buildZoneFootprint({ ...FIRST, maxX: FIRST.maxX + 4, minZ: FIRST.minZ - 2 })
    const a = newPark()
    const b = newPark()
    a.layRound(land)
    b.layRound(land)
    expect(shapeOf(b.getPath())).toEqual(shapeOf(a.getPath()))
  })

  it('still gets a complete railway when its land leaves no room for one', () => {
    const everything = buildZoneFootprint({ minX: -24, minZ: -24, maxX: 23, maxZ: 23 })
    const railway = newPark()
    railway.layRound(everything)
    const { trackCurve, stations } = railway.getPath()
    expect(stations).toHaveLength(3)
    for (const p of trackCurve.getSpacedPoints(100)) {
      expect(Number.isFinite(p.x + p.y + p.z)).toBe(true)
      expect(Math.hypot(p.x, p.z)).toBeLessThan(PARK_RADIUS)
    }
    // And it can be saved and read back like any other
    expect(newPark().restore(throughJson(railway))).toBe(true)
  })
})

describe("a friend's park", () => {
  it('shows the host’s track to the guest and leaves the guest’s own alone', () => {
    const host = newPark(11)
    const guest = newPark(12)
    const own = throughJson(guest)
    const seen = guest.pathFor(throughJson(host), buildZoneFootprint())
    expect(shapeOf(seen)).toEqual(shapeOf(host.getPath()))
    expect(throughJson(guest)).toEqual(own)
  })

  it('goes round the friend’s land when an older game sends no track, or a bad one', () => {
    const bounds = { ...FIRST, maxX: FIRST.maxX + 4 }
    const guest = newPark(12)
    for (const sent of [undefined, null, 'rails', { version: 1, line: [], stations: [] }]) {
      expect(hits(guest.pathFor(sent, buildZoneFootprint(bounds)), bounds)).toEqual([])
    }
  })
})

describe('bad track data', () => {
  it('is refused and changes nothing', () => {
    const railway = newPark(3)
    const good = throughJson(railway)
    const line = good.line
    const bad: unknown[] = [
      null,
      5,
      {},
      { ...good, version: 2 },
      { ...good, line: 'loop' },
      { ...good, line: line.slice(0, 3) },
      { ...good, line: [[Number.NaN, 0], ...line.slice(1)] },
      { ...good, line: [[900, 0], ...line.slice(1)] },
      { ...good, line: [null, ...line.slice(1)] },
      { ...good, line: line.map(() => [0, 0]) }, // no length at all
      // Back and forth across the park hundreds of times: far too long to build
      { ...good, line: Array.from({ length: 400 }, (_, i) => [i % 2 ? 60 : -60, 0]) },
      { ...good, stations: [0.1] },
      { ...good, stations: [0.1, 2, 0.3] },
    ]
    const told = vi.fn()
    railway.onChange(told)
    for (const data of bad) expect(railway.restore(data), JSON.stringify(data)).toBe(false)
    expect(told).not.toHaveBeenCalled()
    expect(throughJson(railway)).toEqual(good)
  })
})
