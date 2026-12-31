import { GAME_CONFIG } from '@core/constants'
import { log } from '@core/utils'
import { type Footprint, type Point2, shapesOverlap } from '@systems/layout/footprint'
import { PARK_RADIUS } from '@systems/layout/park-sites'
import {
  drawTrackLine,
  layTrack,
  MAX_TRACK_RADIUS,
  resolveStations,
  STATIONS,
  sharpestBend,
  type TrackPath,
  trackFootprints,
} from './track-path'

/**
 * A park's railway as saved: where the rails run, seen from above, and where the tram stops. The
 * line itself is kept rather than the numbers it was drawn from, so a later change to how tracks
 * are drawn (or a browser that rounds differently) can't move the rails of a park that has them.
 */
export interface RailwaySnapshot {
  version: 1
  /** Corners of the loop, [x, z] in metres. */
  line: Array<[number, number]>
  /** Position of each stop along the loop (0..1), in the order of STATIONS. */
  stations: number[]
}

const { LINES_TO_TRY, GENTLE_BEND_DEG, BEND_METRES } = GAME_CONFIG.RAILWAY
/** Seeds of those lines are spread out, so each is a different shape. */
const SEED_STEP = 7.31
/**
 * What a saved or received line must look like to be laid: corners inside the park fence, and a
 * loop of a sensible length (real ones are about 300 m).
 */
const LINE_CORNERS = { min: 12, max: 400 }
const LINE_METRES = { min: 60, max: 1000 }
const FURTHEST_CORNER = PARK_RADIUS

const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

function parse(data: unknown): RailwaySnapshot | null {
  const s = data as Partial<RailwaySnapshot> | null | undefined
  if (s?.version !== 1 || !Array.isArray(s.line) || !Array.isArray(s.stations)) return null
  if (s.line.length < LINE_CORNERS.min || s.line.length > LINE_CORNERS.max) return null
  const line: Array<[number, number]> = []
  for (const p of s.line) {
    if (!Array.isArray(p) || !isNumber(p[0]) || !isNumber(p[1])) return null
    if (Math.hypot(p[0], p[1]) > FURTHEST_CORNER) return null
    line.push([p[0], p[1]])
  }
  const length = line.reduce((sum, [x, z], i) => {
    const [nx, nz] = line[(i + 1) % line.length]
    return sum + Math.hypot(nx - x, nz - z)
  }, 0)
  if (length < LINE_METRES.min || length > LINE_METRES.max) return null
  if (s.stations.length !== STATIONS.length) return null
  if (!s.stations.every((t) => isNumber(t) && t >= 0 && t < 1)) return null
  return { version: 1, line, stations: [...s.stations] }
}

/**
 * Railway
 * The one track a park keeps for good. A new park draws a random one; it is saved with the park,
 * and land can't be bought under it. A park from before tracks were saved is given one that goes
 * round the land it owns, always the same one for the same land.
 */
export class Railway {
  private readonly heightAt: (x: number, z: number) => number
  /** The buildings and plaza every track goes round. */
  private readonly sites: readonly Footprint[]
  /** The land a new park starts with. */
  private readonly firstLand: Footprint
  private snapshot: RailwaySnapshot
  private path: TrackPath
  private listeners = new Set<(path: TrackPath) => void>()

  constructor(
    heightAt: (x: number, z: number) => number,
    sites: readonly Footprint[],
    firstLand: Footprint,
    seed: number = Math.random() * 1000
  ) {
    this.heightAt = heightAt
    this.sites = sites
    this.firstLand = firstLand
    this.snapshot = this.findRound(firstLand, seed)
    this.path = this.build(this.snapshot)
  }

  public getPath(): TrackPath {
    return this.path
  }

  /** Fires when the park on show turns out to have another track than the one laid so far. */
  public onChange(listener: (path: TrackPath) => void): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  public serialize(): RailwaySnapshot {
    const { line, stations } = this.snapshot
    return { version: 1, line: line.map(([x, z]) => [x, z]), stations: [...stations] }
  }

  /** Lay a saved track. Returns false (and changes nothing) if the data is unusable. */
  public restore(data: unknown): boolean {
    const saved = parse(data)
    if (!saved) return false
    this.set(saved)
    return true
  }

  /** Give a park that has no saved track one that goes round the land it owns. */
  public layRound(land: Footprint): void {
    this.set(this.findRound(land))
  }

  /** The track of someone else's park, from what they sent, without changing this park's own. */
  public pathFor(data: unknown, land: Footprint): TrackPath {
    return this.build(parse(data) ?? this.findRound(land))
  }

  private set(next: RailwaySnapshot): void {
    if (JSON.stringify(next) === JSON.stringify(this.snapshot)) return
    this.snapshot = next
    this.path = this.build(next)
    for (const listener of this.listeners) listener(this.path)
  }

  private draw(seed: number, land: Footprint): RailwaySnapshot {
    const avoid = [...this.sites, land]
    const line = drawTrackLine(seed, avoid)
    const { trackCurve } = layTrack(line, this.heightAt)
    return {
      version: 1,
      line: line.map((p): [number, number] => [p.x, p.z]),
      stations: resolveStations(trackCurve, avoid).map((s) => s.t),
    }
  }

  private build({ line, stations }: RailwaySnapshot): TrackPath {
    const corners = line.map(([x, z]): Point2 => ({ x, z }))
    return {
      ...layTrack(corners, this.heightAt),
      stations: STATIONS.map((stop, i) => ({ ...stop, t: stations[i] as number })),
    }
  }

  /**
   * The first of a list of lines (the same list for the same `seed`) that is clear of the land and
   * every building and has no sharp bends, or else the gentlest clear one. Land bought in play
   * always leaves room for one. If the land reaches so far that nothing fits (an edited save), the
   * line that crosses the least of it is used, and the land stays the player's.
   */
  private findRound(land: Footprint, seed = 0): RailwaySnapshot {
    let best = null as { line: RailwaySnapshot; clashes: number; bend: number } | null
    for (const goRound of [land, this.firstLand]) {
      for (let i = 0; i < LINES_TO_TRY; i++) {
        const line = this.draw(seed + i * SEED_STEP, goRound)
        // Pushed by land on all sides, a line can bulge out through the park fence
        if (line.line.some(([x, z]) => Math.hypot(x, z) > MAX_TRACK_RADIUS + 1)) continue
        const clashes = this.countClashes(line, land)
        if (best && clashes > best.clashes) continue
        const bend = sharpestBend(this.build(line).trackCurve, BEND_METRES)
        if (clashes === 0 && bend <= GENTLE_BEND_DEG) return line
        if (!best || clashes < best.clashes || bend < best.bend) best = { line, clashes, bend }
      }
      if (best?.clashes === 0) return best.line
    }
    log.warn('No railway line is clear of this park’s land; using the one that crosses least')
    // Can't happen: lines round the first land stay well inside the fence
    if (!best) throw new Error('No railway line fits inside the park fence')
    return best.line
  }

  /** How many short lengths of rail, and platforms, touch the land or a building. */
  private countClashes(snapshot: RailwaySnapshot, land: Footprint): number {
    const { trackCurve, stations } = this.build(snapshot)
    const solid = [...this.sites, land].map((f) => f.shape)
    let clashes = 0
    for (const { shape } of trackFootprints(trackCurve, stations)) {
      if (!solid.some((s) => shapesOverlap(shape, s))) continue
      clashes++
      if (shape.type !== 'path') continue
      for (const p of shape.points) {
        const rail = { type: 'circle' as const, ...p, r: shape.halfWidth }
        if (solid.some((s) => shapesOverlap(rail, s))) clashes++
      }
    }
    return clashes
  }
}
