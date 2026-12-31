import { TAU } from '@core/constants'
import { disposeThreeObject } from '@core/utils'
import { type DenSpot, denSpots } from '@rendering/world/kin-camp'
import { Kit } from '@rendering/world/kit'
import {
  type Design,
  designNest,
  type NestLook,
  piecesAt,
  raiseNest,
  raising,
} from '@rendering/world/nests'
import { roomFor } from '@rendering/world/nests/pieces'
import {
  type Camp,
  EVOLVED_LIGHTNESS,
  type Evolution,
  type Kind,
  type Ruin,
  SITES,
  T,
} from '@systems/evolution'
import { asBuilder, craftOfKind, type Home, homesFor, type Style, styleOf } from '@systems/nests'
import * as THREE from 'three'
import type { Spot } from './ways'

export const HOMES = {
  /** Homes are drawn piece by piece from this near, until they are this far. */
  NEAR_M: 34,
  FAR_M: 42,
  /** The most time spent on building one's shape in a frame, in milliseconds. */
  BUDGET_MS: 4,
  /** Seconds after which work nobody was seen doing shows up by itself, and how fast. */
  LATE_S: 18,
  LATE_EVERY_S: 0.25,
  /** How far builders in view may get ahead of the season's sum, in pieces. */
  AHEAD: 3,
  /** How much further from the middle big homes stand, for each metre they are over size. */
  SPREAD: 0.35,
  /** How far from a camp a tree may stand to have nests hung in it, and how many it holds. */
  TREES_M: [9.5, 23],
  PER_TREE: 3,
  /**
   * Kept clear for what a whole camp puts up together, by its way in: how far
   * round from the way in (radians), how far out, and how far off a tree with nests has to be.
   */
  KEEP_CLEAR: [
    { round: -0.62, out: 11 },
    { round: 0.62, out: 11.5 },
    { round: 1.02, out: 12.5 },
  ],
  CLEAR_M: 4.5,
  /** Weavers who like to be up off the ground at least this much make for the trees. */
  CLIMBS: 0.3,
  /** How high a bough they like best, from and to. */
  HANG_M: [3.2, 4.8],
  /** Where in a crown to look for boughs: directions tried, how far out, how high, how deep in. */
  BOUGHS: { DIRECTIONS: 10, OUT_M: [0.9, 2.3], HIGH_M: [2.3, 6.4], TUCK_M: 0.22 },
  /** How far from the middle of a den a creature keeps its feet. */
  DEN_M: 1.75,
} as const

/** Trees with a crown that a nest can hang from. */
const LEAFY = new Set(['oak', 'birch', 'blossom', 'willow', 'acacia'])

/** A tree, and spots in the underside of its crown to tie a cord to. */
export type Tree = Spot & { boughs: ReadonlyArray<Spot & { y: number }> }

/** Where one home stands. */
export type Plot = Spot & { y: number; turn: number; branch?: number }

/** The order the places round a camp are taken in: the back first, beside the way in last. */
const ORDER = [2, 5, 3, 6, 1, 4, 0, 7]

/** The colour a kind paints things in: its own coat, bright enough to see from afar. */
export function kindColor(kind: Kind): number {
  const [low, high] = EVOLVED_LIGHTNESS
  const light = low + (high - low) * (kind.look[T.lightness] / 255)
  const color = new THREE.Color().setHSL(
    kind.look[T.hue] / 256,
    0.35 + 0.4 * (kind.look[T.saturation] / 255),
    0.38 + light * 0.28
  )
  return color.getHex()
}

/** Camps open toward the middle of the land, where the paths and the visitors come from. */
export const mouthOf = (site: Spot) => Math.atan2(-site.x, -site.z)

/** The lowest part of a crown in each direction from its trunk, a little way out. */
function undersideOf(geometry: THREE.BufferGeometry): THREE.Vector3[] {
  const { DIRECTIONS, OUT_M, HIGH_M, TUCK_M } = HOMES.BOUGHS
  const lowest: THREE.Vector3[] = []
  const spots = geometry.getAttribute('position')
  for (let i = 0; i < spots.count; i++) {
    const [x, y, z] = [spots.getX(i), spots.getY(i), spots.getZ(i)]
    const out = Math.hypot(x, z)
    if (y < HIGH_M[0] || y > HIGH_M[1] || out < OUT_M[0] || out > OUT_M[1]) continue
    const toward = Math.floor((Math.atan2(x, z) / TAU + 0.5) * DIRECTIONS) % DIRECTIONS
    const low = lowest[toward]
    if (!low) lowest[toward] = new THREE.Vector3(x, y, z)
    else if (y < low.y) low.set(x, y, z)
  }
  // In among the leaves, so the end of the cord doesn't show
  return lowest.filter(Boolean).map((low) => low.setY(low.y + TUCK_M))
}

/** The spots round a camp where no home may stand. */
export const clearOf = (site: Spot): Spot[] =>
  HOMES.KEEP_CLEAR.map(({ round, out }) => {
    const a = mouthOf(site) + round
    return { x: site.x + Math.sin(a) * out, z: site.z + Math.cos(a) * out }
  })

/** Every tree in the scenery on show that a nest could hang in. */
export function treesIn(scene: THREE.Object3D): Tree[] {
  const trees: Tree[] = []
  const matrix = new THREE.Matrix4()
  // The park's own scenery is kept as well, out of sight
  let wilds: THREE.Object3D | null = null
  scene.traverseVisible((part) => {
    if (part.name === 'Wilds') wilds = part
  })
  ;(wilds as THREE.Object3D | null)?.traverse((mesh) => {
    if (!(mesh instanceof THREE.InstancedMesh) || !LEAFY.has(mesh.name)) return
    const underside = undersideOf(mesh.geometry)
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix)
      const boughs = underside.map((spot) => spot.clone().applyMatrix4(matrix))
      if (boughs.length < HOMES.PER_TREE * 2) continue
      trees.push({ x: matrix.elements[12], z: matrix.elements[14], boughs })
    }
  })
  return trees
}

/** Who lives in a place, or lived there. */
type Place = Pick<Camp | Ruin, 'site' | 'kind' | 'level' | 'homes'>

/** How far from the middle of a home a creature keeps its feet, by who built it. */
const wideOf = (style: Style) => 0.85 + 0.92 * roomFor(style)

/** What a creature walks round, and in and out of by the side it `turn`s to. */
export type Door = Spot & { r: number; solid: boolean; turn: number }

/** Where every home and den stands. Drawing and walking both go by it. */
export class Plots {
  private readonly world: Evolution
  private readonly heightAt: (x: number, z: number) => number
  private readonly trees: readonly Tree[]
  private readonly near = new Map<number, Tree[]>()
  private readonly rings = new Map<number, DenSpot[]>()

  constructor(
    world: Evolution,
    heightAt: (x: number, z: number) => number,
    trees: readonly Tree[] = []
  ) {
    this.world = world
    this.heightAt = heightAt
    this.trees = trees
  }

  private ring(site: number): DenSpot[] {
    let ring = this.rings.get(site)
    if (!ring) {
      const all = denSpots(2, site, mouthOf(SITES[site]))
      ring = ORDER.map((i) => all[i])
      this.rings.set(site, ring)
    }
    return ring
  }

  private treesBy(site: number): Tree[] {
    let near = this.near.get(site)
    if (!near) {
      const { x, z } = SITES[site]
      const [from, to] = HOMES.TREES_M
      const away = (tree: Tree) => Math.hypot(tree.x - x, tree.z - z)
      near = this.trees
        .filter((tree) => away(tree) > from && away(tree) < to)
        .filter((tree) =>
          clearOf(SITES[site]).every((c) => Math.hypot(tree.x - c.x, tree.z - c.z) > HOMES.CLEAR_M)
        )
        .sort((a, b) => away(a) - away(b))
        .slice(0, 3)
      this.near.set(site, near)
    }
    return near
  }

  public of(site: number, home: Home): Plot {
    const kind = this.world.kind(home.kind)
    const { x, z } = SITES[site]
    const style = kind && styleOf(asBuilder(kind))
    const trees =
      kind &&
      craftOfKind(kind) === 'weave' &&
      style &&
      style.perch > HOMES.CLIMBS &&
      style.scale < 0.75
        ? this.treesBy(site)
        : []
    if (trees.length > 0 && home.slot < trees.length * HOMES.PER_TREE) {
      const tree = trees[home.slot % trees.length]
      const turn = Math.floor(home.slot / trees.length)
      // The side toward the camp first, then either side of that
      const toward = Math.atan2(x - tree.x, z - tree.z) + [0, 2, -2][turn]
      const best = (bough: Spot & { y: number }) => {
        const high = bough.y - this.heightAt(bough.x, bough.z)
        const [low, top] = HOMES.HANG_M
        const reach = Math.max(0, low - high, high - top)
        return Math.cos(Math.atan2(bough.x - tree.x, bough.z - tree.z) - toward) - reach
      }
      const bough = tree.boughs.reduce((a, b) => (best(b) > best(a) ? b : a))
      const y = this.heightAt(bough.x, bough.z)
      return { x: bough.x, z: bough.z, y, turn: toward + 0.5 * turn, branch: bough.y - y }
    }
    const ring = this.ring(site)
    const spot = ring[home.slot % ring.length]
    // Big ones stand further out, or they would lean on each other
    const out = style ? 1 + Math.max(0, wideOf(style) - 1.5) * HOMES.SPREAD : 1
    const at = { x: x + spot.x * out, z: z + spot.z * out }
    return { ...at, y: this.heightAt(at.x, at.z), turn: spot.turn }
  }

  /**
   * The dens of a camp that doesn't build: where they have always been, or between what others
   * left standing. Null when the camp has none.
   */
  public densOf(camp: Place & { id: number }): DenSpot[] | null {
    const kind = this.world.kind(camp.kind)
    if (kind && craftOfKind(kind)) return null
    if (camp.homes.length === 0) return denSpots(camp.level, camp.id, mouthOf(SITES[camp.site]))
    const free = this.ring(camp.site).filter((_, slot) => !camp.homes.some((h) => h.slot === slot))
    const wanted = kind ? homesFor(kind, camp.level) : 3
    return free.slice(0, Math.max(0, wanted - camp.homes.length))
  }

  /** What stands in a place for its creatures to walk round, and in and out of. */
  public doorsOf(camp: Place & { id?: number }): Door[] {
    const { x, z } = SITES[camp.site]
    const dens = (camp.id === undefined ? [] : (this.densOf({ ...camp, id: camp.id }) ?? [])).map(
      (den) => ({
        x: x + den.x,
        z: z + den.z,
        r: HOMES.DEN_M,
        solid: true,
        turn: den.turn,
      })
    )
    const homes = camp.homes.map((home) => {
      const plot = this.of(camp.site, home)
      const kind = this.world.kind(home.kind)
      return {
        x: plot.x,
        z: plot.z,
        r: kind ? wideOf(styleOf(asBuilder(kind))) : HOMES.DEN_M,
        // Up in a tree there is room to walk under it
        solid: plot.branch === undefined && home.stage > 0.05,
        turn: plot.turn,
      }
    })
    return [...dens, ...homes]
  }

  public lookOf(site: number, home: Home): NestLook | null {
    const kind = this.world.kind(home.kind)
    const craft = kind && craftOfKind(kind)
    if (!kind || !craft) return null
    return {
      craft,
      style: styleOf(asBuilder(kind)),
      region: SITES[site].region,
      color: kindColor(kind),
      seed: home.seed,
      branch: this.of(site, home).branch,
    }
  }
}

/** Repair shows in steps: nothing until it is plain to see. */
const wearStep = (wear: number) => (wear < 0.3 ? 0 : Math.round(wear * 6) / 6)

const _plot = new THREE.Vector3()

/** One home near the player, drawn in full. */
export class HomeView {
  public readonly group = new THREE.Group()
  public readonly home: Home
  public readonly design: Design
  public readonly look: NestLook
  /** Nobody is to build here any more: it was left behind or is out of sight. */
  public gone = false
  private readonly plot: Plot
  private mesh: THREE.Mesh | null = null
  private ends: number[] = []
  private key = ''
  private making: { key: string; kit: Kit; work: Generator<void, number[]> } | null = null
  /** Pieces to be seen now, and how many the season's work comes to. */
  private shown: number
  private due: number
  private waited = 0

  constructor(home: Home, look: NestLook, plot: Plot) {
    this.home = home
    this.look = look
    this.plot = plot
    this.design = designNest(look)
    this.shown = this.due = piecesAt(this.design, home.stage)
    this.group.position.set(plot.x, plot.y, plot.z)
    this.group.rotation.y = plot.turn
  }

  /** The simulation has moved on. */
  public settle(): void {
    const due = piecesAt(this.design, this.home.stage)
    if (due !== this.due) this.waited = 0
    this.due = due
  }

  public get ready(): boolean {
    return this.mesh !== null
  }

  /** Whether there is something for a builder to do here. */
  public get open(): boolean {
    return this.home.stage < 2 && this.shown < this.due + HOMES.AHEAD && this.shown < this.whole
  }

  private get whole(): number {
    return this.design.home.length + this.design.more.length
  }

  /** Where the next piece goes, in the home's own space. */
  private nextAt(): readonly [number, number, number] {
    const { home, more } = this.design
    return (home[this.shown] ?? more[this.shown - home.length] ?? home[0]).at
  }

  /** The same out in the world. */
  public aim(into: THREE.Vector3): THREE.Vector3 {
    const { x, y, z, turn } = this.plot
    return into
      .set(...this.nextAt())
      .applyAxisAngle(THREE.Object3D.DEFAULT_UP, turn)
      .add(_plot.set(x, y, z))
  }

  /** Where to stand to put it there: outside the wall, or right below when it hangs in a tree. */
  public standAt(): Spot {
    const { x, z, turn, branch } = this.plot
    const [ax, , az] = this.nextAt()
    // Pieces in the middle go in by the door
    const a = turn + (Math.hypot(ax, az) > 0.12 ? Math.atan2(ax, az) : 0)
    const r = branch === undefined ? wideOf(this.look.style) + 0.45 : 0.6
    return { x: x + Math.sin(a) * r, z: z + Math.cos(a) * r }
  }

  /** Somebody put something in place. */
  public place(): void {
    const behind = this.due - this.shown
    this.shown = Math.min(this.whole, this.shown + Math.max(1, Math.ceil(behind / 3)))
    this.reveal()
  }

  /** What its shape has to hold: the home while that goes up, everything after that. */
  private wants(): string {
    const goal = this.shown < this.design.home.length ? 1 : 2
    const open = this.shown < this.whole
    return `${goal}:${open ? 1 : 0}:${wearStep(this.home.wear)}`
  }

  /** Work on its shape until `until`. Returns whether anything is left to do. */
  public work(until: number): boolean {
    const key = this.wants()
    if (key === this.key) {
      this.making = null
      return false
    }
    if (this.making?.key !== key) {
      const [stage, open, wear] = key.split(':').map(Number)
      const kit = new Kit()
      const { look, design } = this
      this.making = {
        key,
        kit,
        work: raising(kit, look, { stage, wear, design, open: open === 1 }),
      }
    }
    const { kit, work } = this.making
    while (performance.now() < until) {
      const step = work.next()
      if (!step.done) continue
      this.drop()
      this.mesh = kit.build('Home')
      this.ends = step.value
      this.key = key
      this.making = null
      this.group.add(this.mesh)
      this.reveal()
      return false
    }
    return true
  }

  private reveal(): void {
    if (!this.mesh) return
    const last = Math.min(this.shown, this.ends.length)
    this.mesh.geometry.setDrawRange(0, last > 0 ? this.ends[last - 1] : 0)
  }

  public update(dt: number): void {
    if (this.shown === this.due) return
    this.waited += dt
    if (this.shown > this.due) {
      // Ahead of the sum: fine for a while, the next season catches up
      if (this.home.stage < 2) return
    }
    if (this.waited < HOMES.LATE_S) return
    this.waited -= HOMES.LATE_EVERY_S
    this.shown += Math.sign(this.due - this.shown)
    this.reveal()
  }

  private drop(): void {
    if (this.mesh) disposeThreeObject(this.mesh)
    this.mesh?.removeFromParent()
    this.mesh = null
  }

  public dispose(): void {
    this.gone = true
    this.drop()
    this.group.removeFromParent()
  }
}

type Shown = {
  /** All its homes in one light mesh, for far off. */
  far: THREE.Mesh | null
  key: string
  /** The real ones, once the player is near, and whether all of them are ready to be seen. */
  views: Map<string, HomeView>
  near: boolean
}

/**
 * Every home standing in the Kinlands, lived in or left. Far places are one light mesh each. Near
 * the player each home is its own, in full, and goes up a piece at a time.
 */
export class HomeField {
  public readonly group = new THREE.Group()
  private readonly world: Evolution
  private readonly plots: Plots
  private readonly shown = new Map<number, Shown>()
  /** Far homes being put together, a home at a time. */
  private far: { shown: Shown; work: Generator<void> } | null = null
  /** Far places may have changed since they were last looked over. */
  private stale = true

  constructor(world: Evolution, plots: Plots) {
    this.group.name = 'KinHomes'
    this.world = world
    this.plots = plots
  }

  /** A season has passed: there is new work to show. */
  public settle(): void {
    this.stale = true
    for (const { views } of this.shown.values()) for (const view of views.values()) view.settle()
  }

  /**
   * Bring what is drawn in step, within a frame's budget. `arriving` finishes everything near the
   * player at once.
   */
  public update(dt: number, player: Spot, arriving = false): void {
    const until = performance.now() + HOMES.BUDGET_MS
    const { camps, ruins } = this.world.state
    const places = [...camps, ...ruins].filter((place) => place.homes.length > 0)
    const away = ({ site }: Place) => Math.hypot(SITES[site].x - player.x, SITES[site].z - player.z)
    places.sort((a, b) => away(a) - away(b))
    for (const [site, shown] of this.shown) {
      if (!places.some((place) => place.site === site)) this.remove(site, shown)
    }
    for (const place of places) {
      const shown = this.shown.get(place.site) ?? {
        far: null,
        key: '',
        views: new Map(),
        near: false,
      }
      this.shown.set(place.site, shown)
      if (away(place) < (shown.near ? HOMES.FAR_M : HOMES.NEAR_M)) {
        this.drawNear(place, shown, dt, arriving ? Number.POSITIVE_INFINITY : until)
      } else if (shown.views.size > 0) this.leave(shown)
    }
    this.drawFar(places, until)
  }

  private drawFar(places: readonly Place[], until: number): void {
    while (performance.now() < until) {
      if (!this.far) {
        if (!this.stale) return
        const next = places.find((place) => {
          const shown = this.shown.get(place.site)
          return shown && !shown.near && shown.key !== farKey(place)
        })
        const shown = next && this.shown.get(next.site)
        if (!next || !shown) {
          this.stale = false
          return
        }
        this.far = { shown, work: this.raiseFar(next, shown) }
      }
      if (this.far.work.next().done) this.far = null
    }
  }

  private *raiseFar(place: Place, shown: Shown): Generator<void> {
    const key = farKey(place)
    const kit = new Kit()
    const { x, z } = SITES[place.site]
    for (const home of [...place.homes]) {
      const look = this.plots.lookOf(place.site, home)
      if (!look) continue
      const plot = this.plots.of(place.site, home)
      kit.group({ at: [plot.x - x, plot.y, plot.z - z], turn: [0, plot.turn, 0] }, () =>
        raiseNest(kit, look, { stage: farStage(home), wear: wearStep(home.wear), far: true })
      )
      yield
    }
    if (this.shown.get(place.site) !== shown) return
    if (shown.far) discard(shown.far)
    shown.key = key
    shown.far = kit.build('FarHomes')
    shown.far.castShadow = false
    shown.far.position.set(x, 0, z)
    shown.far.visible = !shown.near
    this.group.add(shown.far)
  }

  private drawNear(place: Place, shown: Shown, dt: number, until: number): void {
    const { views } = shown
    const wanted = new Set<string>()
    let ready = true
    for (const home of place.homes) {
      const id = `${home.slot}.${home.seed}`
      wanted.add(id)
      let view = views.get(id)
      if (!view) {
        // Even thinking one up takes a while
        if (performance.now() >= until) {
          ready = false
          continue
        }
        const look = this.plots.lookOf(place.site, home)
        if (!look) continue
        view = new HomeView(home, look, this.plots.of(place.site, home))
        views.set(id, view)
        this.group.add(view.group)
      }
      if (performance.now() < until) view.work(until)
      view.update(dt)
      view.group.visible = shown.near
      ready &&= view.ready
    }
    for (const [id, view] of views) {
      if (wanted.has(id)) continue
      view.dispose()
      views.delete(id)
    }
    // The far ones stand in until every one of the real ones is ready
    if (shown.near || !ready) return
    shown.near = true
    for (const view of views.values()) view.group.visible = true
    if (shown.far) shown.far.visible = false
  }

  private leave(shown: Shown): void {
    for (const view of shown.views.values()) view.dispose()
    shown.views.clear()
    if (!shown.near) return
    shown.near = false
    this.stale = true
    if (shown.far) shown.far.visible = true
  }

  /** A home in a place with work to do, for a builder who is free: roofs before trimmings. */
  public openHome(site: number): HomeView | null {
    const shown = this.shown.get(site)
    if (!shown?.near) return null
    const open = [...shown.views.values()].filter((view) => view.open)
    return open.find((v) => v.home.stage < 1) ?? open.find((v) => v.home.stage > 1) ?? null
  }

  private remove(site: number, shown: Shown): void {
    this.leave(shown)
    if (shown.far) discard(shown.far)
    this.shown.delete(site)
  }

  public dispose(): void {
    for (const [site, shown] of [...this.shown]) this.remove(site, shown)
    this.group.removeFromParent()
  }
}

/** From afar a home goes up in quarters. */
const farStage = (home: Home) => Math.round(home.stage * 4) / 4
const farKey = ({ homes }: Place) =>
  homes.map((h) => `${h.slot}.${h.seed}.${farStage(h)}.${wearStep(h.wear)}`).join()

function discard(mesh: THREE.Mesh): void {
  mesh.removeFromParent()
  disposeThreeObject(mesh)
}
