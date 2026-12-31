/**
 * A creature while it is being designed: its bones, the flesh on them, and the finishing parts
 * (eyes, horns, claws, wings) to add once the skin exists, so they sit exactly on it.
 *
 * Creatures are designed at medium size, facing +z with +y up, and scaled at the end. Bones all
 * rest unrotated, so turning a leg bone around x always swings it forward and back.
 */

import type { Random } from '@core/types'
import type { PartFamily } from '@systems/creatures/genome/types'
import type { Anatomy } from '@systems/creatures/types'
import type { Coat } from './coat'
import { type FieldGrid, Flesh, type FleshShape, type Focus, readField } from './field'
import type { Relief, ShellPatch } from './relief'
import type { Paint, Pull, Surface } from './surface'
import { addScaled, clamp, normalize, smoothstep, type V3 } from './vec'

export type Bone = { parent: number; at: V3 }

/** A leg that bends in the fore-and-aft plane, from the hip or shoulder to the ball of the foot. */
export type LegRig = {
  bones: readonly [upper: number, lower: number, foot: number, toes: number]
  joints: readonly [root: V3, knee: V3, ankle: V3, ball: V3]
  /** Share of a stride this leg is ahead by, 0..1. */
  phase: number
  /** Tucked up (fliers) instead of walking. */
  tucked: boolean
}

/** A jointed leg that arches out to the side, as insects' do. */
export type ArchRig = { bones: readonly number[]; side: number; phase: number }

export type EyeRig = {
  ball: number
  upper: number
  lower: number
  /** The hinge the lids turn around, corner to corner. */
  hinge: V3
  forward: V3
  /** How far each lid turns to close. */
  close: readonly [upper: number, lower: number]
}

export type WingRig = {
  bones: readonly number[]
  side: number
  row: number
  /** How far a beat swings, in radians. */
  beat: number
}

/**
 * A line of bones that swings to and fro by itself: a ray's wing, a flipper, a tentacle. Each
 * bone runs `lag` behind the one before, so the swing travels down the line.
 */
export type OarRig = {
  bones: readonly number[]
  /** Radians around x, y and z at the height of the swing, and a quarter beat later. */
  swing: V3
  turn: V3
  /** Always there, as a curl or a droop. */
  hold: V3
  /** Beats against the others: 1 is a slow, steady stroke. */
  rate: number
  phase: number
  lag: number
  /** How much further the last bone swings than the first. */
  grow: number
  /** Share of the swing left when it hangs still in the water. */
  idle: number
}

export type Rig = {
  root: number
  chest: number
  neck: number[]
  head: number
  jaw: number
  /** Which way the jaw opens: radians around x at wide open. */
  gape: number
  eyes: EyeRig[]
  legs: LegRig[]
  arches: ArchRig[]
  arms: Array<{ bones: readonly number[]; side: number }>
  tails: number[][]
  wings: WingRig[]
  ears: Array<{ bone: number; side: number }>
  feelers: number[][]
  fins: Array<{ bone: number; side: number; row: number }>
  tendrils: Array<{ bones: number[]; angle: number }>
  /** A body that ripples: serpents front to back, fish from the middle back. */
  wave: { bones: number[]; amount: number; lengths: number; upright: boolean } | null
  /** Crystals that drift around the body. */
  orbit: Array<{ bone: number; phase: number }>
  /** A bell that pulses, and how hard. */
  bell: number
  pulse: number
  oars: OarRig[]
}

/** The head's own frame: x sideways, y up, z forward, in units of the head's radius. */
export type HeadFrame = {
  centre: V3
  forward: V3
  up: V3
  radius: number
  bone: number
  /** Where the muzzle ends, in head units. */
  reach: number
}

export type Spot = { p: V3; n: V3 }

export type Finish = (surface: Surface, skin: Skin) => void

export class Blueprint {
  readonly bones: Bone[] = []
  readonly flesh: Flesh[] = []
  readonly focus: Focus[] = []
  readonly finishes: Finish[] = []
  /** Parts of the body with no flesh of their own that a ray should still hit. */
  readonly solids: Array<{ bone: number; radius: number }> = []
  head: HeadFrame | null = null
  readonly rig: Rig = {
    root: 0,
    chest: 0,
    neck: [],
    head: -1,
    jaw: -1,
    gape: 0.5,
    eyes: [],
    legs: [],
    arches: [],
    arms: [],
    tails: [],
    wings: [],
    ears: [],
    feelers: [],
    fins: [],
    tendrils: [],
    wave: null,
    orbit: [],
    bell: -1,
    pulse: 1,
    oars: [],
  }
  readonly anatomy: Anatomy
  readonly coat: Coat
  readonly roll: (family: PartFamily) => Random
  /** Grid spacing for the skin, away from the head and feet. */
  step = 0.055
  /** Room to leave round the flesh, if two grid steps aren't enough. */
  pad: number | undefined = undefined
  /** How shiny the bare skin is. */
  gloss = 0
  /** How much fur, scale or feather texture the skin carries. */
  grain = 1
  /** Flat facets instead of smooth skin, for bodies of stone. */
  faceted = false
  /** Shells that grow from the skin, and the line they follow if not the usual one. */
  readonly shells: ShellPatch[] = []
  spine: V3[] | null = null
  /** A last word on the colour of the skin at a spot: bellies, bands, glowing dots. */
  tint: ((p: V3, n: V3, paint: Paint) => Paint) | null = null
  /** Below 1 the creature is see-through. */
  opacity = 1
  /** What is sculpted into the skin, once that is settled. */
  relief: Relief | null = null

  constructor(anatomy: Anatomy, coat: Coat, roll: (family: PartFamily) => Random) {
    this.anatomy = anatomy
    this.coat = coat
    this.roll = roll
  }

  bone(parent: number, at: V3): number {
    this.bones.push({ parent, at: [at[0], at[1], at[2]] })
    return this.bones.length - 1
  }

  /** A bone on the right and its mirror image on the left. */
  pair(parents: number | readonly [number, number], at: V3): [right: number, left: number] {
    const [right, left] = typeof parents === 'number' ? [parents, parents] : parents
    return [this.bone(right, at), this.bone(left, [-at[0], at[1], at[2]])]
  }

  add(shape: FleshShape): void {
    this.flesh.push(new Flesh(shape))
  }

  finish(step: Finish): void {
    this.finishes.push(step)
  }
}

/** A point in the head's frame, in creature space. */
export function inHead(head: HeadFrame, x: number, y: number, z: number): V3 {
  const { centre: c, up: u, forward: f, radius: r } = head
  return [c[0] + x * r, c[1] + (y * u[1] + z * f[1]) * r, c[2] + (y * u[2] + z * f[2]) * r]
}

/** A direction in the head's frame, in creature space. */
export function headDirection(head: HeadFrame, x: number, y: number, z: number): V3 {
  const { up: u, forward: f } = head
  return normalize([x, y * u[1] + z * f[1], y * u[2] + z * f[2]])
}

/** How far each kind of flesh counts as an extremity, at its root and at its end. */
const FAR_ALONG: Record<string, readonly [number, number]> = {
  trunk: [0, 0],
  neck: [0, 0],
  head: [0, 0],
  bell: [0, 0],
  jaw: [0.25, 0.6],
  muzzle: [0.2, 0.92],
  nose: [1, 1],
  limb: [0.05, 0.8],
  foot: [1, 1],
  tail: [0, 0.35],
}

/** The finished skin: asks for the point, direction, bones and colour anywhere on it. */
export class Skin {
  readonly grid: FieldGrid
  private readonly print: Blueprint
  private readonly solid: Flesh[]
  private readonly near: number[] = []
  private readonly picked: number[] = []
  /** The flesh around the last spots read: the next one is nearly always close by. */
  private readonly around: number[] = []
  private aroundZ = Number.NaN

  constructor(print: Blueprint, grid: FieldGrid) {
    this.print = print
    this.grid = grid
    this.solid = print.flesh.filter((f) => !f.carve)
  }

  /** The skin along a ray from inside the body, or null if the ray never leaves flesh. */
  cast(from: V3, direction: V3, reach = 4): Spot | null {
    const d = normalize(direction)
    let t = 0
    let v = readField(this.grid, from[0], from[1], from[2])
    if (v > 0) return null
    const step = this.print.step * 0.4
    while (t < reach) {
      const next = t + step
      const p = addScaled(from, d, next)
      const w = readField(this.grid, p[0], p[1], p[2])
      if (w >= 0) {
        const hit = addScaled(from, d, t + (step * v) / (v - w))
        const n = this.normal(hit)
        // Parts sit on top of whatever is sculpted there, not sunk under it
        const lift = this.print.relief?.heightAt(hit, n, this.read(hit)) ?? 0
        return { p: lift === 0 ? hit : addScaled(hit, n, lift), n }
      }
      v = w
      t = next
    }
    return null
  }

  normal(p: V3): V3 {
    const e = this.print.step * 0.6
    const [x, y, z] = p
    const g = this.grid
    return normalize([
      readField(g, x + e, y, z) - readField(g, x - e, y, z),
      readField(g, x, y + e, z) - readField(g, x, y - e, z),
      readField(g, x, y, z + e) - readField(g, x, y, z - e),
    ])
  }

  /** How folded-in a spot is, from how quickly the field opens up in front of it. */
  fold(p: V3, n: V3): number {
    const e = this.print.step * 1.7
    const open = readField(this.grid, p[0] + n[0] * e, p[1] + n[1] * e, p[2] + n[2] * e) / e
    return clamp(1 - open / 0.85)
  }

  /** The bones that move a spot, and what kind of flesh it covers. */
  read(p: V3): { pull: Pull; far: number; face: number; flow: number; lip: Paint['lip'] } {
    const [x, y, z] = p
    const ax = Math.abs(x)
    const solid = this.solid
    const near = this.near
    const picked = this.picked
    let closest = Infinity
    let upperLip = Infinity
    let lowerLip = Infinity
    let count = 0
    const { around } = this
    if (!(Math.abs(z - this.aroundZ) < 0.03)) {
      this.aroundZ = z
      around.length = 0
      for (let i = 0; i < solid.length; i++) {
        const f = solid[i]
        const room = f.reach + 0.08
        if (z > f.min[2] - room && z < f.max[2] + room) around.push(i)
      }
    }
    // Skin is always close to the flesh under it; look at everything only if nothing was
    for (let pass = 0; pass < 2 && count === 0; pass++) {
      const from = pass === 0 ? around.length : solid.length
      for (let k = 0; k < from; k++) {
        const i = pass === 0 ? around[k] : k
        const f = solid[i]
        if (pass === 0 && !f.near(ax, y, z)) continue
        const d = f.distance(ax, y, z)
        picked[count] = i
        near[count++] = d
        if (d < closest) closest = d
        if (f.tag === 'jaw') lowerLip = Math.min(lowerLip, d)
        else if (f.tag === 'muzzle') upperLip = Math.min(upperLip, d)
      }
    }
    const pull: Array<[number, number]> = []
    let total = 0
    let far = 0
    let face = 0
    let flow = 0
    for (let i = 0; i < count; i++) {
      const f = solid[picked[i]]
      let w = 1 - (near[i] - closest) / f.reach
      if (w <= 0) continue
      w *= w
      // Limbs let go of the middle of the body, so left and right legs never tear it
      if (f.bone !== f.twin) w *= smoothstep(0, 0.05, ax) + 1e-4
      const bone = x >= 0 ? f.bone : f.twin
      let slot = 0
      while (slot < pull.length && pull[slot][0] !== bone) slot++
      if (slot < pull.length) pull[slot][1] += w
      else pull.push([bone, w])
      const t = f.along(ax, y, z)
      const [f0, f1] = FAR_ALONG[f.tag]
      far += w * (f0 + (f1 - f0) * t)
      if (f.tag === 'head' || f.tag === 'muzzle' || f.tag === 'jaw' || f.tag === 'nose') face += w
      flow += w * (f.flow0 + (f.flow1 - f.flow0) * t)
      total += w
    }
    if (pull.length > 1) pull.sort((a, b) => b[1] - a[1])
    let lip: Paint['lip']
    const head = this.print.head
    if (head && lowerLip < Infinity && upperLip < Infinity) {
      const spread = Math.max(upperLip, lowerLip) / head.radius
      if (spread < 0.2)
        lip = [(lowerLip - upperLip) / head.radius, 1 - smoothstep(0.1, 0.2, spread)]
    }
    return { pull, far: far / total, face: face / total, flow: flow / total, lip }
  }

  /** Bones only, for parts rooted at a spot. */
  pullAt(p: V3): Pull {
    return this.read(p).pull
  }
}
