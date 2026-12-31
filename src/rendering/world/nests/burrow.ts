import { TAU } from '@core/constants'
import { noise2D } from '@systems/terrain/noise-utils'
import * as THREE from 'three'
import type { V3 } from '../mesh-builder'
import {
  type Design,
  mouth,
  type NestLook,
  type Piece,
  type Rand,
  roomFor,
  type Shape,
  STUFF,
  shade,
  skin,
  stick,
  stone,
  tone,
  wayIn,
} from './pieces'

type Heap = { at: V3; r: number; h: number; steps: number; seed: number; flat: number }

/** The outline of a heap of earth: steep at the foot, round on top, never quite even. */
const heapShape =
  ({ r, h, seed, flat }: Heap, part = 1) =>
  (u: number, a: number): V3 => {
    const lift = (u * Math.PI) / 2
    const bump =
      noise2D(Math.sin(a) * 1.3 + seed, Math.cos(a) * 1.3 + u * 1.1) * 0.24 +
      noise2D(Math.sin(a) * 3.4 + seed, Math.cos(a) * 3.4 + u * 3) * 0.09
    const out =
      r * Math.max(0, Math.cos(lift)) ** 0.75 * (0.82 + 0.18 * part) * (1 + bump * (1 - u * 0.6))
    const y = h * part * Math.sin(lift) ** flat * (1 + bump * 0.5 * (1 - u))
    return [Math.sin(a) * out, y - 0.22 * (1 - u), Math.cos(a) * out]
  }

/** The same body, seen from another side. */
const turned =
  (shape: Shape, by: number): Shape =>
  (u, a) => {
    const [x, y, z] = shape(u, a + by)
    const out = Math.hypot(x, z)
    return [Math.sin(a) * out, y, Math.cos(a) * out]
  }

/** Earth thrown up load after load, each one covering the last, with turf over it in the end. */
function heapPieces(look: NestLook, heap: Heap, door: { turn: number; r: number }): Piece[] {
  const { earth, turf, turfSurface } = STUFF[look.region]
  const pieces: Piece[] = []
  for (let i = 1; i <= heap.steps; i++) {
    const last = i === heap.steps
    const part = 0.25 + 0.75 * (i / heap.steps)
    pieces.push({
      at: heap.at,
      loose: 0.62 * part,
      stacked: true,
      under: !last,
      draw: (kit, _, far) =>
        // Turned so that the way in is in front
        kit.group({ at: heap.at, turn: [0, door.turn, 0] }, () =>
          skin(kit, turned(heapShape(heap, part), door.turn), {
            cut: wayIn(door.r),
            rows: far ? 5 : last ? 9 : 6,
            sides: far ? 16 : 26,
            hex: shade(earth, 0.9 + (i % 3) * 0.08),
            surface: 'gravel',
          })
        ),
    })
  }
  // Turf takes from the top down, leaving bare earth round the foot and the doors
  const green = turned(heapShape({ ...heap, r: heap.r * 1.012, h: heap.h * 1.025 }), door.turn)
  pieces.push({
    at: heap.at,
    loose: 0.6,
    draw: (kit, _, far) =>
      kit.group({ at: heap.at, turn: [0, door.turn, 0] }, () =>
        skin(
          kit,
          (u, a) => {
            const edge = noise2D(Math.sin(a) * 2.2 + heap.seed, Math.cos(a) * 2.2)
            const ragged = 0.34 + Math.max(0, Math.cos(a)) ** 6 * 0.12 + edge * 0.2
            return green(ragged + (1 - ragged) * u, a)
          },
          {
            rows: far ? 5 : 7,
            sides: far ? 20 : 36,
            hex: turf,
            surface: turfSurface,
            cut: wayIn(door.r),
          }
        )
      ),
  })
  return pieces
}

/** A hole with trodden sill and rim, dug into the side of a heap. */
function holePiece(look: NestLook, heap: Heap, turn: number, r: number, loose = 0.1): Piece {
  const { earth, wood, thatch } = STUFF[look.region]
  const [x, , z] = heapShape(heap)(0.14, turn)
  const at: V3 = [heap.at[0] + x, heap.at[1], heap.at[2] + z]
  return {
    at,
    loose,
    draw: (kit, rand, far) => {
      mouth(kit, at, turn, r, { wall: earth, bed: thatch, deep: heap.r * 0.95 })
      if (far) return
      kit.group({ at, turn: [0, turn, 0] }, () => {
        const rim: V3[] = []
        for (let i = 0; i <= 8; i++) {
          const a = -0.35 + (i / 8) * (Math.PI + 0.7)
          rim.push([Math.cos(a) * r * 1.16, r * 0.75 + Math.sin(a) * r * 1.26, 0.04])
        }
        const beam = look.style.neat > 0.5
        kit.bent(rim, r * (beam ? 0.17 : 0.26), beam ? wood : earth, beam ? 'bark' : 'gravel', 6)
        // The sill, worn smooth by going in and out
        kit.shape(
          (() => {
            const fan = [0.001, 0.4, 0.8, 1].map((t) => [t * r * 1.7, 0.1 * (1 - t * t)] as const)
            return new THREE.LatheGeometry(
              [...fan].reverse().map(([a, b]) => new THREE.Vector2(a, b)),
              12
            )
          })(),
          { at: [0, -0.02, r * 0.95] },
          tone(earth, rand),
          'gravel'
        )
      })
    },
  }
}

export function burrow(look: NestLook, rand: Rand): Design {
  const { style, color } = look
  const { stone: rock, gem, wood, cut } = STUFF[look.region]
  const r = 0.85 + roomFor(style) * 0.9
  const doorR = 0.2 + roomFor(style) * 0.46
  const main: Heap = {
    at: [0, 0, -0.15],
    r,
    h: Math.max(doorR * 2.3, 0.5 + style.tall * 0.7 + roomFor(style) * 0.7),
    steps: 8,
    seed: rand() * 90,
    flat: 1.1 + style.tall * 0.5,
  }
  const home: Piece[] = heapPieces(look, main, { turn: 0, r: doorR })
  const turfAt = home.length
  home.splice(4, 0, holePiece(look, main, 0, doorR))
  // Stones turned up by the digging, set round the foot
  const stones = 6 + Math.floor(style.neat * 8)
  for (let i = 0; i < stones; i++) {
    const a = 0.75 + (i / (stones - 1)) * (TAU - 1.5) + (rand() - 0.5) * 0.3 * (1 - style.neat)
    const [x, , z] = heapShape(main)(0.02, a)
    const s = 0.16 + rand() * 0.2
    const painted = rand() < style.trim * 0.45
    const at: V3 = [x * 1.06, s * 0.2, z * 1.06 + main.at[2]]
    const turn: V3 = [rand(), rand() * TAU, rand()]
    home.push({
      at,
      loose: 0,
      fine: true,
      draw: (kit, roll) =>
        stone(kit, [s, s * 0.8, s * 1.2], at, turn, painted ? color : tone(rock, roll), roll, {
          surface: painted ? 'paint' : 'rock',
        }),
    })
  }

  // The turf last of all, over everything
  home.push(...home.splice(turfAt, 1))

  // More rooms: side heaps with doors of their own, and a post to keep watch from
  const more: Piece[] = []
  const side = rand() < 0.5 ? 1 : -1
  for (const [i, a] of [side * (1.45 + rand() * 0.4), -side * (1.9 + rand() * 0.5)].entries()) {
    const small = r * (0.56 - i * 0.1 + rand() * 0.08)
    const heap: Heap = {
      at: [Math.sin(a) * r * 1.02, 0, Math.cos(a) * r * 1.02],
      r: small,
      h: Math.max(doorR * 1.7, main.h * (0.55 + rand() * 0.15)),
      steps: 4,
      seed: rand() * 90,
      flat: main.flat,
    }
    more.push(
      ...heapPieces(look, heap, { turn: a * 0.55, r: doorR * 0.72 }),
      holePiece(look, heap, a * 0.55, doorR * 0.72, 0.5)
    )
  }
  const top = heapShape(main)(1, 0)
  const hex = tone(wood, rand)
  more.push({
    at: [0, main.h, 0],
    loose: 0.7,
    draw: (kit, roll) => {
      const foot: V3 = [top[0], top[1] - 0.2, top[2] + main.at[2]]
      stick(kit, foot, [foot[0] + 0.05, foot[1] + 0.95, foot[2]], 0.05, hex, { cut })
      for (let i = 0; i < 4; i++) {
        const y = foot[1] + 0.45 + i * 0.12
        stone(
          kit,
          [0.2 - i * 0.03, 0.12, 0.2 - i * 0.03],
          [foot[0] + 0.02 + i * 0.008, y, foot[2]],
          [0, i, 0],
          i % 2 ? color : gem,
          roll,
          { surface: 'paint' }
        )
      }
    },
  })
  return { home, more, radius: r * 1.05, height: main.h + 0.8 }
}
