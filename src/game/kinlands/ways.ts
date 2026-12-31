import { SITES, type Trek } from '@systems/evolution'
import { WATER_LEVEL } from '@systems/terrain/terrain-height'

export type Spot = { x: number; z: number }

/** How far aside a way may swing to keep its feet dry, the straightest first. */
const BENDS = [0.09, -0.09, 0.2, -0.2, 0.34, -0.34, 0.5, -0.5]
const SAMPLES = 12

/**
 * The ways between camps as they run over the real land: gentle curves that go round water. The
 * paths worn into the ground follow them, and so does everyone walking from one camp to another.
 */
export class Ways {
  private readonly bends = new Map<number, number>()
  private readonly heightAt: (x: number, z: number) => number

  constructor(heightAt: (x: number, z: number) => number) {
    this.heightAt = heightAt
  }

  /** The spot a share of the way (0 to 1) from one site to another. */
  public at(from: number, to: number, t: number): Spot {
    if (from > to) return this.at(to, from, 1 - t)
    const key = from * SITES.length + to
    let bend = this.bends.get(key)
    if (bend === undefined) {
      bend = this.driest(from, to)
      this.bends.set(key, bend)
    }
    return along(from, to, t, bend)
  }

  /** A few spots of it, for drawing. */
  public trace(from: number, to: number, pieces: number): Spot[] {
    return Array.from({ length: pieces + 1 }, (_, i) => this.at(from, to, i / pieces))
  }

  private driest(from: number, to: number): number {
    let best: number = BENDS[0]
    let least = Number.POSITIVE_INFINITY
    // Two ways between neighbours don't all lean to the same side
    const side = (from * 7 + to * 3) % 2 === 0 ? 1 : -1
    for (const bend of BENDS) {
      let wet = 0
      for (let i = 1; i < SAMPLES; i++) {
        const { x, z } = along(from, to, i / SAMPLES, bend * side)
        if (this.heightAt(x, z) < WATER_LEVEL + 0.1) wet++
      }
      if (wet >= least) continue
      least = wet
      best = bend * side
    }
    return best
  }

  /** Where a group on the move is: `progress` is how much of this season has passed. */
  public of(trek: Trek, progress: number): Spot {
    const from = trek.route[trek.leg]
    return this.at(from, trek.route[trek.leg + 1] ?? from, progress)
  }
}

/** A curve through a point set aside from the middle by a share of the distance. */
function along(from: number, to: number, t: number, bend: number): Spot {
  const a = SITES[from]
  const b = SITES[to]
  const aside = 4 * t * (1 - t) * bend
  return {
    x: a.x + (b.x - a.x) * t + (b.z - a.z) * aside,
    z: a.z + (b.z - a.z) * t - (b.x - a.x) * aside,
  }
}
