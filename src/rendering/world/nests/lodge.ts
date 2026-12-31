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
  STUFF,
  shade,
  skin,
  stick,
  tone,
  wayIn,
} from './pieces'

type Pile = { at: V3; r: number; h: number; sticks: number; seed: number; thick: number }

const pileShape =
  ({ r, h, seed }: Pile) =>
  (u: number, a: number): V3 => {
    const lift = (u * Math.PI) / 2
    const bump = noise2D(Math.sin(a) * 1.5 + seed, Math.cos(a) * 1.5 + u) * 0.16
    const out = r * Math.max(0, Math.cos(lift)) ** 0.9 * (1 + bump)
    return [Math.sin(a) * out, h * Math.sin(lift) ** 1.15 - 0.2 * (1 - u), Math.cos(a) * out]
  }

/** Logs round the foot first, then lighter branches higher and higher, mud pressed in between. */
function pilePieces(look: NestLook, pile: Pile, doorR: number, rand: Rand): Piece[] {
  const { style } = look
  const { wood, cut, earth } = STUFF[look.region]
  const shape = pileShape(pile)
  const pieces: Piece[] = []
  const rounds = 5
  const door = (doorR * 1.25) / pile.r
  for (let round = 0; round < rounds; round++) {
    const to = (round + 1) / rounds
    pieces.push({
      at: pile.at,
      loose: 0,
      draw: (kit) =>
        kit.group({ at: pile.at }, () =>
          skin(
            kit,
            (u, a) => {
              // Filled only so high until the next round of branches is on
              const [x, y, z] = shape(Math.min(u, to) * 0.98, a)
              const s = u > to ? 1 - (u - to) / (1.001 - to) : 1
              return [x * s * 0.95, y, z * s * 0.95]
            },
            { rows: 8, sides: 20, hex: shade(earth, 0.85), surface: 'gravel', cut: wayIn(doorR) }
          )
        ),
    })
    const count = Math.round((pile.sticks / rounds) * (1.25 - round * 0.12))
    for (let i = 0; i < count; i++) {
      const a = ((i + rand() * 0.8) / count) * TAU + round * 0.4
      const gap = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)))
      if (round < 3 && gap < door) continue
      const u0 = (round / rounds) * 0.86 + rand() * 0.08
      const u1 = Math.min(0.99, u0 + 0.28 + rand() * 0.24)
      const swing = (rand() - 0.5) * (0.5 + (1 - style.neat) * 1.2) + (style.twist - 0.3) * 0.7
      const [x, y, z] = shape(u0, a)
      const [p, q, s] = shape(u1, a + swing)
      const over = 1.03 + rand() * 0.05
      const past = 1.04 + rand() * 0.16
      const radius = pile.thick * (1.25 - (round / rounds) * 0.6) * (0.75 + rand() * 0.5)
      const from: V3 = [x * past, y + (round ? 0.02 : -0.02) + (past - 1) * 0.3, z * past]
      const end: V3 = [p * over, q * 1.03 + 0.03, s * over]
      const hex = tone(wood, rand, 0.26)
      pieces.push({
        at: [pile.at[0] + from[0], from[1], pile.at[2] + from[2]],
        loose: 0.2 + (round / rounds) * 0.7,
        fine: i % 3 > 0,
        draw: (kit) =>
          kit.group({ at: pile.at }, () => stick(kit, from, end, radius, hex, { cut, thin: 0.75 })),
        rubble: (kit, roll) => {
          const b = roll() * TAU
          const d = pile.r * (1 + roll() * 0.5)
          const way = roll() * TAU
          const long = 0.35 + roll() * 0.7
          const at: V3 = [pile.at[0] + Math.sin(b) * d, radius, pile.at[2] + Math.cos(b) * d]
          stick(
            kit,
            at,
            [at[0] + Math.sin(way) * long, radius * 1.6, at[2] + Math.cos(way) * long],
            radius,
            shade(hex, 0.8),
            { cut: shade(cut, 0.7) }
          )
        },
      })
    }
  }
  // Whatever was left over, thrown on across the rest
  for (let i = 0; i < pile.sticks * (0.14 + (1 - style.neat) * 0.2); i++) {
    const a = door + 0.3 + rand() * (TAU - door * 2 - 0.6)
    const u = 0.35 + rand() * 0.55
    const [x, y, z] = shape(u, a)
    const [p, q, s] = shape(Math.min(0.98, u + (rand() - 0.3) * 0.3), a + 0.5 + rand() * 0.8)
    const hex = tone(wood, rand, 0.3)
    pieces.push({
      at: [pile.at[0] + x, y, pile.at[2] + z],
      loose: 0.9,
      fine: true,
      draw: (kit) =>
        kit.group({ at: pile.at }, () =>
          stick(
            kit,
            [x * 1.09, y * 1.07 + 0.05, z * 1.09],
            [p * 1.09, q * 1.07 + 0.08, s * 1.09],
            pile.thick * 0.7,
            hex,
            { cut }
          )
        ),
    })
  }
  return pieces
}

export function lodge(look: NestLook, rand: Rand): Design {
  const { style, color } = look
  const { wood, cut, earth, turf, gem, thatch } = STUFF[look.region]
  const r = 0.9 + roomFor(style) * 0.92
  const main: Pile = {
    at: [0, 0, -0.1],
    r,
    h: 0.62 + style.tall * 0.7 + roomFor(style) * 0.95,
    sticks: 74,
    seed: rand() * 80,
    thick: 0.05 + style.scale * 0.035,
  }
  const doorR = 0.2 + roomFor(style) * 0.44
  const home = pilePieces(look, main, doorR, rand)
  const front = pileShape(main)(0.1, 0)[2]
  const post = tone(wood, rand)
  const lintel = tone(wood, rand)
  // Two posts and a log across them hold the way in open
  home.splice(12, 0, {
    at: [0, 0, r],
    loose: 0.12,
    draw: (kit) => {
      const z = front + 0.1
      mouth(kit, [0, 0, z], 0, doorR, { wall: earth, bed: thatch, deep: r })
      for (const side of [-1, 1]) {
        stick(
          kit,
          [side * doorR * 1.15, -0.2, z + 0.1],
          [side * doorR * 1.02, doorR * 1.95, z - 0.02],
          main.thick * 1.7,
          post,
          { cut, sides: 7 }
        )
      }
      for (const i of [0, 1]) {
        stick(
          kit,
          [-doorR * 1.75, doorR * 1.95 + i * 0.13, z + 0.03 - i * 0.12],
          [doorR * 1.75, doorR * 2.05 + i * 0.13, z + 0.03 - i * 0.12],
          main.thick * 1.6,
          lintel,
          { cut, sides: 7, thin: 0.85 }
        )
      }
      kit.box(
        [doorR * 2.1, 0.08, 0.8],
        { at: [0, 0, z + 0.4], turn: [0.06, 0, 0] },
        earth,
        'gravel'
      )
    },
  })
  for (let i = 0; i < Math.round(style.trim * 5); i++) {
    const x = (i - (Math.round(style.trim * 5) - 1) / 2) * doorR * 0.62
    home.push({
      at: [x, doorR * 2, front],
      loose: 0.8,
      fine: true,
      draw: (kit) => {
        const z = front + 0.2
        stick(kit, [x, doorR * 2, z], [x, doorR * 1.62, z + 0.02], 0.012, wood, { sides: 3 })
        kit.shape(
          new THREE.OctahedronGeometry(0.075, 0),
          { at: [x, doorR * 1.55, z + 0.02] },
          i % 2 ? gem : color
        )
      },
    })
  }

  // Winter food: a stack of leafy branches. And a low dam to keep the weather, or the water, off
  const more: Piece[] = []
  const side = rand() < 0.5 ? 1 : -1
  for (let i = 0; i < 9; i++) {
    const y = 0.08 + Math.floor(i / 3) * 0.16
    const x = side * (r * 0.95 + 0.32 + (i % 3) * 0.17 - Math.floor(i / 3) * 0.04)
    const from: V3 = [x, y, 0.15 + rand() * 0.2]
    const to: V3 = [x + (rand() - 0.5) * 0.2, y + 0.05, 1.35 + rand() * 0.25]
    const hex = tone(wood, rand)
    more.push({
      at: from,
      loose: 0.4,
      fine: true,
      draw: (kit, roll) => {
        stick(kit, from, to, 0.055, hex, { cut })
        for (let leaf = 0; leaf < 5; leaf++) {
          const t = 0.55 + leaf * 0.11
          const p = new THREE.ConeGeometry(0.085, 0.24, 3)
          kit.shape(
            p,
            {
              at: [
                to[0] + (roll() - 0.5) * 0.24,
                from[1] + 0.08 + roll() * 0.1,
                from[2] + (to[2] - from[2]) * t,
              ],
              turn: [roll() * 3, roll() * 6, roll() * 3],
            },
            tone(
              look.region === 'plain' ? 0x9b9440 : turf === 0xeaf1f7 ? 0x54705a : 0x5c8038,
              roll,
              0.3
            )
          )
        }
      },
    })
  }
  const logs = 15
  for (let i = 0; i < logs; i++) {
    const t = (i % 5) / 4
    const row = Math.floor(i / 5)
    const a = -side * (0.95 + t * 1.75)
    const d = r + 0.3 - row * 0.05
    const at = (turn: number): V3 => [Math.sin(turn) * d, 0.06 + row * 0.17, Math.cos(turn) * d]
    const from = at(a - 0.27)
    const to = at(a + 0.27 + rand() * 0.06)
    const hex = tone(wood, rand)
    more.push({
      at: from,
      loose: 0.25 + row * 0.2,
      draw: (kit) => stick(kit, from, to, 0.085, hex, { cut, sides: 6, thin: 0.85 }),
    })
  }
  return { home, more, radius: r * 1.12, height: main.h + 0.4 }
}
