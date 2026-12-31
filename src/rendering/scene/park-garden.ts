import { TAU } from '@core/constants'
import type { GroundMap } from '@rendering/world/ground-map'
import type { LampSpot } from '@rendering/world/lamps'
import type { PropKind } from '@rendering/world/plant-library'
import { Scatter } from '@rendering/world/scatter'
import { Spacing, vary, WILD_RADIUS } from '@rendering/world/wilds'
import { type Footprint, type Point2, signedDistance } from '@systems/layout/footprint'
import {
  GATE_SITE,
  LAB_SITE,
  PLAZA_SITE,
  RANGER_SITE,
  STORE_SITE,
} from '@systems/layout/park-sites'
import type { WorldLayout } from '@systems/layout/WorldLayout'
import { createRng, noise2D } from '@systems/terrain/noise-utils'
import * as THREE from 'three'
import { PLANTERS } from './structures/entrance-plaza'

const PATH_HALF = 1.15
/** Trees keep this far from the rails, so riders see out and creatures have room to roam. */
const TREE_TO_TRACK = 8.5
const ZONE_ID = 'build-zone'

type Site = { x: number; z: number; rot: number }

/** A point in front of a building, `out` metres from its middle toward its door. */
const before = (site: Site, out: number, side = 0): Point2 => ({
  x: site.x + Math.sin(site.rot) * out + Math.cos(site.rot) * side,
  z: site.z + Math.cos(site.rot) * out - Math.sin(site.rot) * side,
})

/** A footpath that wanders a little between two points. */
function wander(from: Point2, to: Point2, sway: number): Point2[] {
  const dx = to.x - from.x
  const dz = to.z - from.z
  const length = Math.hypot(dx, dz)
  const steps = Math.max(2, Math.round(length / 3))
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps
    const bend = Math.sin(t * Math.PI) * sway + Math.sin(t * Math.PI * 2) * sway * 0.35
    return { x: from.x + dx * t - (dz / length) * bend, z: from.z + dz * t + (dx / length) * bend }
  })
}

/** Footpaths through the park: where people walk between the gate, buildings, halts and paddock. */
export function parkPaths(layout: WorldLayout): Point2[][] {
  const rim = (toward: Point2, reach = PLAZA_SITE.r - 1): Point2 => {
    const angle = Math.atan2(toward.x - PLAZA_SITE.x, toward.z - PLAZA_SITE.z)
    return { x: PLAZA_SITE.x + Math.sin(angle) * reach, z: PLAZA_SITE.z + Math.cos(angle) * reach }
  }
  const ranger = before(RANGER_SITE, 7.2)
  const store = before(STORE_SITE, 8.2)
  const lab = { x: LAB_SITE.x, z: LAB_SITE.z + 9 }
  const paddock = { x: 0, z: 13 }
  const paths = [
    wander({ x: GATE_SITE.x, z: 104 }, { x: GATE_SITE.x, z: 58 }, 0.6),
    wander(rim(ranger), ranger, 0.4),
    wander(rim(store), store, 0.4),
    wander({ x: 0, z: PLAZA_SITE.z - PLAZA_SITE.r + 1 }, paddock, 1.2),
    wander(before(STORE_SITE, -5.5, -7), { x: -43, z: 12 }, -2.5),
    wander({ x: -43, z: 12 }, lab, 2.5),
    wander({ x: -13, z: 2 }, { x: lab.x + 2, z: lab.z + 1 }, -3),
  ]
  // Each halt is joined to whichever place is nearest
  const places = [
    rim({ x: 30, z: 30 }),
    rim({ x: -30, z: 30 }),
    lab,
    { x: 13, z: 0 },
    { x: 0, z: -13 },
  ]
  for (const halt of layout.listByKind('station')) {
    if (halt.shape.type !== 'rect') continue
    const at = { x: halt.shape.x, z: halt.shape.z }
    const nearest = places.reduce((a, b) =>
      Math.hypot(a.x - at.x, a.z - at.z) < Math.hypot(b.x - at.x, b.z - at.z) ? a : b
    )
    paths.push(wander(at, nearest, 1.5))
  }
  return paths
}

/** Wear the park into the ground: paving, footpaths, the railway's bed, floors and lamplight. */
export function layGround(
  ground: GroundMap,
  layout: WorldLayout,
  lamps: readonly LampSpot[]
): void {
  for (const path of parkPaths(layout)) {
    ground.stampPath(path, PATH_HALF + 0.3, 'grass', 0.16, 1.2)
    ground.stampPath(path, PATH_HALF * 0.55, 'earth', 0.92, 1)
  }
  // The gate road is paved as far as the plaza
  ground.stampPath(
    [
      { x: 0, z: 74 },
      { x: 0, z: 56 },
    ],
    3,
    'paving',
    1,
    1.6
  )
  ground.stampPath(
    [
      { x: 0, z: 76 },
      { x: 0, z: 56 },
    ],
    3,
    'grass',
    0,
    1.2
  )

  for (const fp of layout.list()) {
    switch (fp.kind) {
      case 'plaza':
        if (fp.shape.type !== 'circle') break
        ground.stamp({ ...fp.shape, r: fp.shape.r - 1.4 }, 'paving', 1, 2.4)
        ground.stamp({ ...fp.shape, r: fp.shape.r - 0.8 }, 'grass', 0, 1.6)
        break
      case 'building': {
        // Trodden earth round the walls, wider at the door
        if (fp.shape.type !== 'rect') break
        const shape = { ...fp.shape, w: fp.shape.w - 1.6, d: fp.shape.d - 1.6 }
        ground.stamp(shape, 'earth', 0.62, 1.8)
        ground.stamp(shape, 'grass', 0.05, 1.6)
        break
      }
      case 'landmark':
        ground.stamp(fp.shape, 'earth', 0.7, 1.6)
        ground.stamp(fp.shape, 'grass', 0, 1)
        break
      case 'station':
        ground.stamp(fp.shape, 'earth', 0.85, 1.6)
        ground.stamp(fp.shape, 'grass', 0, 0.8)
        break
      case 'track':
        ground.stamp(fp.shape, 'grass', 0, 1.3)
        ground.stamp(fp.shape, 'earth', 1, 1.1)
        break
    }
  }
  for (const lamp of lamps) {
    if (!lamp.always) ground.light(lamp.x, lamp.z, Math.min(9.5, lamp.reach * 0.72), 0.7)
  }
}

/**
 * The planting inside the fence: beds by the buildings, groves and drifts of flowers in the open
 * ground. It is only there to look at, so it gives way to whatever the player builds: anything on
 * land they own is left out, and so is anything on the railway.
 */
export class ParkGarden {
  private readonly layout: WorldLayout
  private readonly heightAt: (x: number, z: number) => number
  private readonly parent: THREE.Object3D
  private solid: Footprint[] = []
  private paths: Point2[][] = []
  private planting: Scatter | null = null
  /** The land and railway it was last planted round. */
  private around = ''

  constructor(
    parent: THREE.Object3D,
    layout: WorldLayout,
    heightAt: (x: number, z: number) => number
  ) {
    this.parent = parent
    this.layout = layout
    this.heightAt = heightAt
    this.replant()
    layout.onChange(() => this.replant())
  }

  /** Plant again when the player's land has grown, or another park's land and track are shown. */
  private replant(): void {
    const { layout } = this
    const railway = layout.listByKind('station', 'track')
    const around = JSON.stringify([layout.get(ZONE_ID), ...railway].map((f) => f?.shape))
    if (around === this.around) return
    this.around = around
    this.solid = layout.listByKind('gate', 'plaza', 'building', 'landmark', 'station')
    this.paths = parkPaths(layout)
    this.planting?.dispose()
    this.planting = this.plant()
    this.parent.add(this.planting.build())
  }

  private distances(x: number, z: number) {
    const owned = this.layout.get(ZONE_ID)
    const track = this.layout.get('train-track')
    let path = Number.POSITIVE_INFINITY
    for (const line of this.paths) {
      for (const p of line) path = Math.min(path, Math.hypot(p.x - x, p.z - z))
    }
    return {
      owned: owned ? signedDistance(owned.shape, x, z) : Number.POSITIVE_INFINITY,
      track: track ? signedDistance(track.shape, x, z) : Number.POSITIVE_INFINITY,
      solid: Math.min(...this.solid.map((f) => signedDistance(f.shape, x, z))),
      path: path - PATH_HALF - 0.6,
    }
  }

  private plant(): Scatter {
    const out = new Scatter('ParkGarden')
    const rand = createRng(9091)
    const tint = new THREE.Color()
    const place = (kind: PropKind, x: number, z: number, scale: number, y?: number) => {
      out.place(kind, rand(), {
        x,
        y: y ?? this.heightAt(x, z) - 0.03,
        z,
        yaw: rand() * TAU,
        scale,
        tint: vary(rand, 0.12, tint),
      })
    }

    // Planters on the plaza, brimming
    for (const p of PLANTERS) {
      const x = PLAZA_SITE.x + p.x
      const z = PLAZA_SITE.z + p.z
      place('bush', x, z, 0.75, 0.42)
      for (let i = 0; i < 9; i++) {
        const angle = (i / 9) * TAU
        const kind = (['poppy', 'daisy', 'lavender'] as const)[i % 3]
        place(kind, x + Math.cos(angle) * 0.62, z + Math.sin(angle) * 0.62, 0.85, 0.46)
      }
    }

    // Flower borders hug the plaza's edge, broken where paths leave it
    for (let i = 0; i < 230; i++) {
      const angle = (i / 230) * TAU
      const reach = PLAZA_SITE.r + 0.5 + rand() * 1.7
      const x = PLAZA_SITE.x + Math.sin(angle) * reach
      const z = PLAZA_SITE.z + Math.cos(angle) * reach
      const near = this.distances(x, z)
      if (near.path < 0.7 || near.track < 3 || near.solid < 0 || Math.abs(x) < 4.6) continue
      const bed = noise2D(angle * 3.4, 2)
      if (bed < -0.25) continue
      const roll = rand()
      if (roll < 0.09) place('bush', x, z, 0.7 + rand() * 0.4)
      else place(bed > 0.25 ? 'lavender' : bed > 0 ? 'poppy' : 'daisy', x, z, 0.9 + rand() * 0.5)
    }

    // Shrubs and ferns along the blind sides of the buildings
    for (const site of [RANGER_SITE, STORE_SITE]) {
      for (let i = 0; i < 46; i++) {
        const back = i % 2 === 0
        const wall = (rand() * 2 - 1) * 5.8
        const p = back
          ? before(site, -5.9 - rand() * 1.5, wall)
          : before(site, wall * 0.75 - 0.8, (i % 4 === 1 ? 1 : -1) * (7.1 + rand() * 1.4))
        const near = this.distances(p.x, p.z)
        if (near.path < 0.4 || near.track < 3.4 || near.owned < 1 || near.solid < -0.4) continue
        const roll = rand()
        place(roll < 0.4 ? 'bush' : roll < 0.75 ? 'fern' : 'lavender', p.x, p.z, 0.8 + rand() * 0.6)
      }
    }

    // Groves in the open ground, each with its own rocks and undergrowth
    const trees = new Spacing(6)
    const spot = (): [number, number] => {
      const angle = rand() * TAU
      const r = Math.sqrt(rand()) * WILD_RADIUS
      return [Math.sin(angle) * r, Math.cos(angle) * r]
    }
    for (let i = 0; i < 700; i++) {
      const [x, z] = spot()
      const near = this.distances(x, z)
      if (near.track < TREE_TO_TRACK || near.solid < 3.5 || near.owned < 5 || near.path < 1.6)
        continue
      const grove = noise2D(x * 0.055 + 12, z * 0.055 + 4)
      if (rand() > 0.12 + grove * 0.75 || trees.near(x, z, 4.2)) continue
      const kind =
        grove > 0.42 ? 'oak' : rand() < 0.45 ? 'birch' : rand() < 0.55 ? 'blossom' : 'oak'
      const scale = 0.72 + rand() * 0.35
      place(kind, x, z, scale, this.heightAt(x, z) - 0.05)
      trees.add(x, z)
      for (let k = 0; k < 5; k++) {
        const angle = rand() * TAU
        const from = 0.8 + rand() * 2.6
        const fx = x + Math.cos(angle) * from
        const fz = z + Math.sin(angle) * from
        const by = this.distances(fx, fz)
        if (by.track < 4 || by.solid < 0.3 || by.owned < 0.5) continue
        place(rand() < 0.65 ? 'fern' : 'bush', fx, fz, 0.7 + rand() * 0.5)
      }
    }
    for (let i = 0; i < 190; i++) {
      const [x, z] = spot()
      const near = this.distances(x, z)
      if (near.track < 5 || near.solid < 2 || near.owned < 3 || near.path < 1.2) continue
      if (trees.near(x, z, 1.6)) continue
      const roll = rand()
      if (roll < 0.2) place('cluster', x, z, 0.45 + rand() * 0.6, this.heightAt(x, z) - 0.16)
      else if (roll < 0.3) place('boulder', x, z, 0.5 + rand() * 0.8, this.heightAt(x, z) - 0.2)
      else if (noise2D(x * 0.1 + 80, z * 0.1 + 20) > 0.1) {
        // Shrubs keep company: a big one with a few round it
        place('bush', x, z, 1 + rand() * 0.4)
        for (let k = 0; k < 3; k++) {
          const angle = rand() * TAU
          const bx = x + Math.cos(angle) * 1.3
          const bz = z + Math.sin(angle) * 1.3
          const by = this.distances(bx, bz)
          if (by.track > 5 && by.solid > 0.5 && by.owned > 0.5)
            place('bush', bx, bz, 0.55 + rand() * 0.35)
        }
      }
    }
    // Drifts of wild flowers right up to the rails, for the ride
    for (let i = 0; i < 5200; i++) {
      const [x, z] = spot()
      const drift = noise2D(x * 0.09 + 70, z * 0.09 + 20)
      if (drift < 0.16 || rand() > 0.55) continue
      const near = this.distances(x, z)
      if (near.track < 1.4 || near.solid < 0.8 || near.owned < 0.6 || near.path < 0.2) continue
      const hue = noise2D(x * 0.05 + 5, z * 0.05 + 90)
      const kind = hue > 0.3 ? 'poppy' : hue > 0 ? 'daisy' : hue > -0.3 ? 'lavender' : 'buttercup'
      place(kind, x, z, 0.8 + rand() * 0.6)
    }
    return out
  }

  public cull(eye: THREE.Vector3, share = 1): void {
    this.planting?.cull(eye, share)
  }

  public dispose(): void {
    this.planting?.dispose()
  }
}
