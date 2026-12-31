import { disposeThreeObject } from '@core/utils'
import type { Structure } from '@rendering/scene/structures/structure'
import type { GroundMap } from '@rendering/world/ground-map'
import { buildKinCamp } from '@rendering/world/kin-camp'
import { type Camp, type Evolution, isHunter, SITES } from '@systems/evolution'
import * as THREE from 'three'
import { HomeField, type HomeView, kindColor, mouthOf, Plots } from './homes'
import { type Spot, Ways } from './ways'

export { kindColor, mouthOf } from './homes'

/** Seconds a new camp takes to rise. */
const RISE_S = 1.6
/** Seasons a way stays trodden after the last group went along it. */
const TRODDEN_FOR = 90

type Shown = { key: string; structure: Structure; age: number }

/**
 * The camps standing in the Kinlands. Each is one mesh, rebuilt only when the camp grows, shrinks
 * or changes hands, and the ground is worn bare round it and along the ways between kin.
 */
export class CampField {
  public readonly group = new THREE.Group()
  private readonly shown = new Map<number, Shown>()
  private readonly world: Evolution
  private readonly heightAt: (x: number, z: number) => number
  private readonly ground: GroundMap | null
  private readonly bare: Uint8Array | null
  private readonly ways: Ways
  private readonly homes: HomeField
  private readonly plots: Plots
  private worn = ''
  /** The simulation has moved on since what stands was last checked. */
  private stale = false
  private wearing: Generator<void> | null = null

  constructor(
    world: Evolution,
    heightAt: (x: number, z: number) => number,
    ground: GroundMap | null,
    ways = new Ways(heightAt),
    plots = new Plots(world, heightAt)
  ) {
    this.ways = ways
    this.plots = plots
    this.homes = new HomeField(world, plots)
    this.group.add(this.homes.group)
    this.group.name = 'KinCamps'
    this.world = world
    this.heightAt = heightAt
    this.ground = ground
    this.bare = ground?.keep() ?? null
  }

  public getLamps() {
    return [...this.shown.values()].flatMap((s) => s.structure.lamps)
  }

  /**
   * Match what stands to the simulation. All at once for a player who is just arriving, and
   * otherwise a piece a frame in `update`, so a busy season never makes the game stutter.
   */
  public sync(instant = false): void {
    this.stale = true
    this.homes.settle()
    // Half-worn ground is for camps as they were: begin again
    if (this.wearing) this.worn = ''
    this.wearing = null
    if (!instant) return
    while (this.raiseNext(true)) {}
    for (const _ of this.wearGround()) {
    }
    this.stale = false
  }

  /** Take down or put up one camp that no longer matches. Returns whether there was one. */
  private raiseNext(instant: boolean): boolean {
    const { camps } = this.world.state
    for (const [id, { structure }] of this.shown) {
      if (camps.some((c) => c.id === id)) continue
      this.remove(structure)
      this.shown.delete(id)
      return true
    }
    for (const camp of camps) {
      const key = `${camp.level}:${camp.kind}:${this.plots.densOf(camp)?.length ?? 'own'}:${camp.homes.length > 0}`
      const old = this.shown.get(camp.id)
      if (old?.key === key) continue
      if (old) this.remove(old.structure)
      const structure = this.build(camp)
      this.group.add(structure.group)
      this.shown.set(camp.id, { key, structure, age: instant || old ? RISE_S : 0 })
      return true
    }
    return false
  }

  private build(camp: Camp): Structure {
    const site = SITES[camp.site]
    const kind = this.world.kind(camp.kind)
    return buildKinCamp(
      {
        region: site.region,
        level: camp.level,
        open: mouthOf(site),
        color: kind ? kindColor(kind) : 0x9a958c,
        hunters: camp.members.filter(isHunter).length * 2 > camp.members.length,
        seed: camp.id,
        traits: kind?.look ?? camp.members[0].traits,
        dens: this.plots.densOf(camp) ?? [],
      },
      { x: site.x, y: this.heightAt(site.x, site.z), z: site.z }
    )
  }

  /** Trodden earth in each camp, and paths between neighbours of one line, a camp at a time. */
  private *wearGround(): Generator<void> {
    const { ground, bare } = this
    if (!ground) return
    const { camps, journeys, season } = this.world.state
    const trodden = new Set<number>()
    for (const { route, set, ended } of journeys) {
      if (season - Math.max(set, ended) > TRODDEN_FOR) continue
      for (let i = 1; i < route.length; i++) {
        const [a, b] = [Math.min(route[i - 1], route[i]), Math.max(route[i - 1], route[i])]
        trodden.add(a * SITES.length + b)
      }
    }
    const state = `${camps.map((c) => `${c.site}.${c.level}`)}/${[...trodden]}`
    if (state === this.worn) return
    this.worn = state
    ground.restore(bare)
    const root = (camp: Camp) => this.world.kind(camp.kind)?.root
    yield
    for (const [i, a] of [...camps].entries()) {
      const from = SITES[a.site]
      for (const b of camps.slice(i + 1)) {
        const to = SITES[b.site]
        const apart = Math.hypot(from.x - to.x, from.z - to.z)
        if (apart > 46 || root(a) !== root(b)) continue
        trodden.delete(Math.min(a.site, b.site) * SITES.length + Math.max(a.site, b.site))
        const way = this.ways.trace(a.site, b.site, 6)
        ground.stampPath(way, 0.7, 'grass', 0.18, 1.3)
        ground.stampPath(way, 0.3, 'earth', 0.7, 0.9)
      }
      const r = 3.4 + a.level * 0.9
      ground.stamp({ type: 'circle', x: from.x, z: from.z, r: r + 1.6 }, 'grass', 0.04, 4)
      ground.stamp({ type: 'circle', x: from.x, z: from.z, r }, 'earth', 0.86, 3.6)
      yield
    }
    // The ways the travellers went: fainter, and gone again if nobody follows
    for (const key of trodden) {
      const way = this.ways.trace(Math.floor(key / SITES.length), key % SITES.length, 6)
      ground.stampPath(way, 0.45, 'grass', 0.3, 1.1)
      ground.stampPath(way, 0.12, 'earth', 0.5, 0.7)
      yield
    }
    ground.commit()
  }

  /** Where a builder in a camp could lend a hand, if there is work in sight of the player. */
  public openHome(site: number): HomeView | null {
    return this.homes.openHome(site)
  }

  /** Returns whether a camp was put up or taken down. */
  public update(dt: number, player: Spot, arriving = false): boolean {
    this.homes.update(dt, player, arriving)
    let raised = false
    if (this.stale) {
      raised = this.raiseNext(false)
      if (!raised) {
        this.wearing ??= this.wearGround()
        if (this.wearing.next().done) {
          this.wearing = null
          this.stale = false
        }
      }
    }
    for (const shown of this.shown.values()) {
      if (shown.age >= RISE_S) continue
      shown.age = Math.min(RISE_S, shown.age + dt)
      const t = 1 - (1 - shown.age / RISE_S) ** 3
      shown.structure.group.scale.set(0.8 + 0.2 * t, Math.max(0.02, t), 0.8 + 0.2 * t)
    }
    return raised
  }

  /** The camp whose story stone is within reach of a point, if any. */
  public campAt(x: number, z: number, reach: number): Camp | null {
    let best: Camp | null = null
    let near = reach
    for (const camp of this.world.state.camps) {
      const d = Math.hypot(SITES[camp.site].x - x, SITES[camp.site].z - z)
      if (d < near) {
        near = d
        best = camp
      }
    }
    return best
  }

  private remove(structure: Structure): void {
    structure.group.removeFromParent()
    disposeThreeObject(structure.group)
  }

  public dispose(): void {
    for (const { structure } of this.shown.values()) this.remove(structure)
    this.shown.clear()
    this.homes.dispose()
    this.group.removeFromParent()
  }
}
