import { TAU } from '@core/constants'
import { noise2D } from '@systems/terrain/noise-utils'
import * as THREE from 'three'
import type { V3 } from '../mesh-builder'
import {
  clanRand,
  type Design,
  mouth,
  type NestLook,
  type Piece,
  type Rand,
  roomFor,
  STUFF,
  shade,
  skin,
  stone,
  tone,
  wayIn,
} from './pieces'

type Tower = {
  at: V3
  r: number
  h: number
  /** Buttresses round it, how deep they are, and how far they wind on the way up. */
  ribs: number
  deep: number
  twist: number
  seed: number
  courses: number
  /** How quickly it narrows. */
  taper: number
  /** Straight-sided, round-topped columns, or stacked under wide eaves. */
  shape: 'cone' | 'pillar' | 'pagoda'
}

const towerShape =
  ({ r, h, ribs, deep, twist, seed, taper, shape }: Tower) =>
  (u: number, a: number): V3 => {
    const foot = 1 + 0.35 * (1 - u) ** 6
    const rib = Math.cos(a * ribs + u * twist * TAU + seed) * deep * (1 - u * 0.7)
    const lump = noise2D(Math.sin(a) * 1.6 + seed, Math.cos(a) * 1.6 + u * h * 1.5) * 0.17
    let wide = 1 - u ** taper * 0.8
    if (shape === 'pillar')
      wide = 0.8 * Math.sqrt(Math.max(0.03, 1 - Math.max(0, u - 0.55) ** 2 * 4.7))
    // Eaves that throw the rain clear, each a little smaller than the one below
    if (shape === 'pagoda')
      wide = (0.95 - u * 0.5) * (0.62 + 0.5 * (1 - ((u * 3 + 0.35) % 1)) ** 1.6)
    const out = r * wide * foot * (1 + rib + lump)
    return [Math.sin(a) * out, u * h - 0.2 * (1 - u), Math.cos(a) * out]
  }

/** A tower going up a course at a time, its top always left open and wet. */
function towerPieces(look: NestLook, tower: Tower, door = 0): Piece[] {
  const { earth } = STUFF[look.region]
  const shape = towerShape(tower)
  const { courses, at } = tower
  // In the woods they chew bark into paper, and every mouthful dries a different shade
  const paper = look.region === 'wood'
  const mud = (i: number) => {
    if (paper) return [0xb3a48a, 0x94856c, 0xc7b99c, 0x857661][i % 4]
    if (look.region === 'frost') return shade(0xc9d3da, 0.94 + (i % 3) * 0.05)
    return shade(earth, 1.06 + (i % 3) * 0.09)
  }
  const pieces: Piece[] = []
  for (let i = 0; i < courses; i++) {
    const [from, to] = [i / courses, (i + 1) / courses]
    const last = i === courses - 1
    pieces.push({
      at: [at[0], to * tower.h, at[2]],
      loose: 0.05 + 0.9 * to,
      stacked: true,
      fine: true,
      draw: (kit) =>
        kit.group({ at }, () => {
          skin(kit, shape, {
            from,
            to,
            cut: door ? wayIn(door) : null,
            rows: 2,
            sides: 24,
            hex: mud(i),
            surface: paper ? 'plaster' : 'gravel',
            metres: [tower.r * 5, tower.h / courses],
          })
          // A lip over the edge and down into the hollow
          skin(
            kit,
            (u, a) => {
              const [x, y, z] = shape(to, a)
              const s = 1 - u * (last ? 0.72 : 0.42)
              return [x * s, y + (u < 0.4 ? 0.035 : -u * (last ? 0.06 : 0.16)), z * s]
            },
            {
              rows: 3,
              sides: 24,
              hex: shade(mud(i), 0.72),
              surface: paper ? 'plaster' : 'gravel',
              cut: door ? wayIn(door) : null,
            }
          )
          if (!last && to * tower.h > door * 2.2) {
            // Dark down inside, a little below the wet edge
            const pit = (u: number, a: number): V3 => {
              const [x, y, z] = shape(to, a)
              return [x * 0.62 * (1 - u), y - 0.17, z * 0.62 * (1 - u)]
            }
            skin(kit, pit, { rows: 1, sides: 12, hex: 0x15100c, surface: 'paint' })
          }
        }),
      rubble: (kit, rand) => {
        const a = rand() * TAU
        const d = tower.r * (1.1 + rand() * 0.7)
        const s = 0.12 + rand() * 0.22
        stone(
          kit,
          [s, s * 0.7, s],
          [at[0] + Math.sin(a) * d, s * 0.2, at[2] + Math.cos(a) * d],
          [rand(), rand() * 6, 0],
          mud(i),
          rand,
          { surface: 'gravel' }
        )
      },
    })
  }
  // Air holes on the shady side of the ribs
  const holes = 3 + Math.floor(tower.r * 5)
  for (let i = 0; i < holes; i++) {
    const u = 0.32 + (i / holes) * 0.5
    const a = 0.9 + i * 2.4 + tower.seed
    const [x, y, z] = shape(u, a)
    const r = 0.055 + tower.r * 0.045
    pieces.splice(Math.min(pieces.length, Math.ceil(u * courses) + i), 0, {
      at: [at[0] + x, y, at[2] + z],
      // Gone with the wall it is in
      loose: 0.05 + 0.9 * (Math.ceil(u * courses) / courses),
      stacked: true,
      fine: true,
      draw: (kit) =>
        kit.group(
          { at: [at[0] + x * 1.02, at[1] + y, at[2] + z * 1.02], turn: [-0.15, a, 0] },
          () => {
            kit.shape(
              new THREE.TorusGeometry(r, r * 0.36, 5, 10),
              { at: [0, 0, 0] },
              shade(mud(i), 0.86),
              'plaster'
            )
            kit.shape(new THREE.CircleGeometry(r, 10), { at: [0, 0, 0.01] }, 0x15100c)
          }
        ),
    })
  }
  return pieces
}

export function spire(look: NestLook, rand: Rand): Design {
  const { style, color } = look
  const { earth, gem, thatch } = STUFF[look.region]
  const clan = clanRand(look)
  const r = 0.52 + roomFor(style) * 0.68
  const shape = (['cone', 'pillar', 'pagoda'] as const)[Math.floor(clan() * 3)]
  const main: Tower = {
    at: [0, 0, 0],
    r,
    h: 1.15 + style.tall * 1.7 + roomFor(style) * 0.7,
    ribs: 4 + Math.floor(clan() * 5),
    deep: 0.07 + (1 - style.neat) * 0.15,
    twist: (style.twist - 0.25) * 0.9,
    seed: rand() * 40,
    courses: shape === 'pagoda' ? 12 : 9,
    taper: 1.1 + clan() * 1.3,
    shape,
  }
  const around = (a: number, away: number, share: number): Tower => ({
    ...main,
    at: [Math.sin(a) * away, 0, Math.cos(a) * away],
    r: r * (0.42 + share * 0.28),
    h: main.h * (shape === 'pillar' ? 0.5 + share * 0.38 : 0.3 + share * 0.4),
    seed: rand() * 40,
    courses: 5,
  })
  const doorR = 0.19 + roomFor(style) * 0.4
  /** One plain tower, for far off. */
  const plain = (tower: Tower, door = 0): Piece => ({
    at: tower.at,
    loose: 0.6,
    draw: (kit) =>
      kit.group({ at: tower.at }, () =>
        skin(kit, towerShape(tower), {
          rows: shape === 'pagoda' ? 12 : 6,
          sides: 12,
          hex: look.region === 'wood' ? 0xa5967c : look.region === 'frost' ? 0xc9d3da : earth,
          surface: look.region === 'wood' ? 'plaster' : 'gravel',
          cut: door ? wayIn(door) : null,
        })
      ),
  })
  const home = towerPieces(look, main, doorR)
  home.splice(4, 0, {
    at: [0, 0, r],
    loose: 0.1,
    draw: (kit) => {
      // Out past whatever overhangs it
      const z = Math.max(
        ...[0.04, 0.12, 0.2, 0.28].map((u) =>
          u * main.h < doorR * 2.2 ? towerShape(main)(u, 0)[2] : 0
        )
      )
      mouth(kit, [0, 0, z + 0.04], 0, doorR, { wall: earth, bed: thatch, deep: r * 1.1 })
      const arch: V3[] = []
      for (let i = 0; i <= 8; i++) {
        const a = -0.3 + (i / 8) * (Math.PI + 0.6)
        arch.push([Math.cos(a) * doorR * 1.18, doorR * 0.75 + Math.sin(a) * doorR * 1.3, z + 0.06])
      }
      kit.bent(arch, doorR * 0.26, look.region === 'wood' ? 0xb3a48a : earth, 'gravel', 6)
    },
  })
  const first = 1.2 + rand() * 0.8
  const beside = [around(first, r * 1.05, rand())]
  if (shape === 'pillar') beside.push(around(first + 3, r, rand()))
  for (const tower of beside) home.push(...towerPieces(look, tower))
  // A smear of its own colour round each tower it is proud of
  const bands = Math.round(style.trim * 3)
  for (let i = 0; i < bands; i++) {
    const u = 0.42 + i * 0.13
    const shape = towerShape({ ...main, r: r * 1.02 })
    home.push({
      at: [0, u * main.h, r],
      loose: 0.75,
      draw: (kit) =>
        skin(kit, shape, {
          from: u,
          to: u + 0.035,
          rows: 1,
          sides: 24,
          hex: i % 2 ? gem : color,
          surface: 'paint',
        }),
    })
  }

  const more: Piece[] = []
  for (const [i, share] of [0.9, 0.35, 0.6].entries()) {
    more.push(
      ...towerPieces(look, around(first + 1.35 + i * 1.3, r * (0.98 + rand() * 0.2), share))
    )
  }
  // A thin chimney to draw the heat out
  const top = towerShape(main)(1, 0)
  for (let i = 0; i < 3; i++) {
    const y = top[1] - 0.05 + i * 0.22
    more.push({
      at: [0, y, 0],
      loose: 0.95,
      draw: (kit) =>
        kit.post(
          [r * (0.22 - i * 0.04), r * (0.19 - i * 0.04)],
          0.24,
          [0, y, 0],
          tone(look.region === 'wood' ? 0xb3a48a : shade(earth, 1.15), () => i / 3),
          'gravel',
          9
        ),
    })
  }
  const far = [plain(main, doorR), ...beside.map((tower) => plain(tower))]
  return { home, more, far, radius: r * 1.45, height: main.h + 0.7 }
}
