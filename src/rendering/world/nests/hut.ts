import { TAU } from '@core/constants'
import { noise2D } from '@systems/terrain/noise-utils'
import * as THREE from 'three'
import type { Kit } from '../kit'
import type { V3 } from '../mesh-builder'
import {
  clanRand,
  type Design,
  type NestLook,
  type Piece,
  type Rand,
  roomFor,
  STUFF,
  shade,
  skin,
  stick,
  strand,
  tone,
} from './pieces'

/** Posts, then rods woven between them, then rafters, then the roof from the eaves up. */
export function hut(look: NestLook, rand: Rand): Design {
  const { style, color } = look
  const { wood, cut, earth, thatch, gem, twig } = STUFF[look.region]
  const clan = clanRand(look)
  const roof = (['cone', 'dome', 'swoop'] as const)[Math.floor(clan() * 3)]
  const r = 0.72 + roomFor(style) * 0.98
  const floor = style.perch > 0.42 ? 0.35 + style.perch * 0.6 : 0
  const wall = 0.62 + roomFor(style) * 0.95 + style.tall * 0.25
  const sides = 5 + Math.floor(clan() * 4)
  const rise = (roof === 'swoop' ? 1.15 : 0.75) + style.tall * 1.05
  const home: Piece[] = []
  // The door is the gap between the two front posts
  const corner = (i: number): number => ((i + 0.5) / sides) * TAU
  const spot = (i: number, y: number, out = 1): V3 => [
    Math.sin(corner(i)) * r * out,
    y,
    Math.cos(corner(i)) * r * out,
  ]
  const lean = (style.twist - 0.4) * 0.22
  const top = (i: number, y: number, out = 1): V3 => [
    Math.sin(corner(i) + lean) * r * out,
    y,
    Math.cos(corner(i) + lean) * r * out,
  ]
  const front = r * Math.cos(Math.PI / sides)
  const post = 0.055 + style.scale * 0.03
  for (let i = 0; i < sides; i++) {
    const hex = tone(wood, rand)
    home.push({
      at: spot(i, 0),
      loose: 0.05,
      draw: (kit) =>
        stick(kit, spot(i, -0.25), top(i, floor + wall), post, hex, { cut, sides: 7, thin: 0.85 }),
    })
  }
  if (floor > 0) {
    home.push({
      at: [0, floor, 0],
      loose: 0.15,
      draw: (kit) => {
        kit.post(r * 1.2, 0.09, [0, floor - 0.09, 0], wood, 'planks', sides * 2)
        kit.box(
          [doorWidth(r, sides) * 0.9, 0.06, floor * 2.3],
          {
            at: [0, floor / 2 - 0.05, r * 1.15 + floor * 0.95],
            turn: [Math.atan2(floor, floor * 2.1), 0, 0],
          },
          wood,
          'planks'
        )
      },
    })
  }
  const base = floor
  // Woven walls: rods in and out of two stakes a bay, then a coat of mud on tidy ones
  const rods = 7
  for (let bay = 0; bay < sides - 1; bay++) {
    const [a, b] = [bay, bay + 1]
    const daubed = rand() < style.neat * 0.85
    const stakes = [0.28, 0.72]
    home.push({
      at: spot(a, base),
      loose: 0.2,
      draw: (kit) => {
        for (const t of stakes) {
          const at = (y: number, spin: number): V3 => {
            const [p, q] = [spot(a, y), spot(b, y)]
            const [x, z] = [p[0] + (q[0] - p[0]) * t, p[2] + (q[2] - p[2]) * t]
            return [
              x * Math.cos(spin) + z * Math.sin(spin),
              y,
              z * Math.cos(spin) - x * Math.sin(spin),
            ]
          }
          stick(kit, at(base - 0.1, 0), at(base + wall, lean), post * 0.55, wood, { cut })
        }
      },
    })
    for (let k = 0; k < rods; k++) {
      const y = base + 0.06 + ((k + 0.5) / rods) * (wall - 0.1)
      const t = (y - base) / wall
      const p = spot(a, y)
      const q = spot(b, y)
      const slip = (t * lean * r) as number
      const hex = tone(twig[k % twig.length], rand, 0.24)
      const middle: V3 = [(p[0] + q[0]) / 2, y + (rand() - 0.5) * 0.05, (p[2] + q[2]) / 2]
      const push = (k % 2 ? 1.05 : 0.98) as number
      home.push({
        at: middle,
        loose: 0.3 + t * 0.4,
        fine: k % 2 === 1,
        draw: (kit) =>
          kit.group({ at: [0, 0, 0], turn: [0, slip / r, 0] }, () => {
            stick(
              kit,
              [p[0] * 1.02, y, p[2] * 1.02],
              [middle[0] * push, middle[1], middle[2] * push],
              0.042,
              hex,
              { sides: 4, thin: 1 }
            )
            stick(
              kit,
              [middle[0] * push, middle[1], middle[2] * push],
              [q[0] * 1.02, y, q[2] * 1.02],
              0.042,
              hex,
              { sides: 4, thin: 1 }
            )
          }),
      })
    }
    home.push({
      at: spot(a, base),
      loose: 0.35,
      draw: (kit) => {
        // Mud pressed in from behind, right to the top where the maker is a tidy one
        const p = spot(a, 0, 0.985)
        const q = spot(b, 0, 0.985)
        const long = Math.hypot(p[0] - q[0], p[2] - q[2])
        const turn = Math.atan2((p[0] + q[0]) / 2, (p[2] + q[2]) / 2) + lean * 0.5
        const mid = Math.hypot((p[0] + q[0]) / 2, (p[2] + q[2]) / 2)
        kit.group({ at: [0, base, 0], turn: [0, turn, 0] }, () => {
          kit.box(
            [long, wall, 0.05],
            { at: [0, wall / 2, mid - 0.045] },
            shade(earth, daubed ? 1.25 : 0.6),
            'plaster'
          )
          if (daubed)
            kit.box(
              [long * 0.94, wall * 0.62, 0.07],
              { at: [0, wall * 0.33, mid + 0.015] },
              shade(earth, 1.45),
              'plaster'
            )
        })
      },
    })
  }
  // The front: two short walls that leave a way in
  home.push({
    at: [0, base, 0],
    loose: 0,
    draw: (kit) => {
      const bay = doorWidth(r, sides)
      const gap = Math.min(bay, 0.34 + roomFor(style) * 0.95)
      for (const side of [-1, 1]) {
        const slab = (bay - gap) / 2
        if (slab < 0.06) continue
        const at: V3 = [side * (gap + slab) * 0.5, base + wall / 2, front - 0.02]
        kit.box([slab, wall, 0.09], { at }, shade(earth, 1.35), 'plaster')
        kit.box(
          [0.07, wall, 0.13],
          { at: [side * gap * 0.5, base + wall / 2, front] },
          wood,
          'bark'
        )
      }
      // Swept earth inside, and a bed against the far wall
      kit.post(r * 0.93, 0.05, [0, base, 0], shade(earth, 0.8), 'gravel', sides * 2)
      const bed = new THREE.SphereGeometry(r * 0.42, 12, 5, 0, TAU, 0, Math.PI / 2)
      bed.scale(1.25, 0.4, 0.8)
      kit.shape(bed, { at: [0, base + 0.04, -r * 0.42] }, thatch, 'shingles', [3, 1])
      kit.box(
        [bay * 1.12, 0.08, 0.1],
        { at: [0, base + wall * 0.95, r * Math.cos(Math.PI / sides) + 0.04] },
        wood,
        'bark'
      )
    },
  })
  const peak: V3 = [0, base + wall + rise, 0]
  for (let i = 0; i < sides; i++) {
    const hex = tone(wood, rand)
    // Rafters take the shape of the roof they will carry
    const rafter = [0, 0.3, 0.65, 1].map((t): V3 => {
      const [x, , z] = top(i, 0, 1.3 * (1 - t) ** BOW[roof])
      return [x, base + wall - 0.2 + (rise + 0.28) * t, z]
    })
    home.push({
      at: top(i, base + wall),
      loose: 0.35,
      draw: (kit) => {
        stick(kit, top(i, base + wall), top((i + 1) % sides, base + wall), post * 0.9, hex, { cut })
        strand(kit, rafter, post * 0.75, hex)
      },
    })
  }
  // Four rounds of thatch, each hanging over the one below
  const rows = 4
  const seed = rand() * 60
  for (let row = 0; row < rows; row++) {
    const [u0, u1] = [row / rows, (row + 1) / rows + 0.05]
    home.push({
      at: [0, base + wall + rise * u0, r],
      loose: 0.55 + u0 * 0.4,
      draw: (kit) =>
        roofRow(kit, look, {
          r,
          base: base + wall,
          rise,
          u0,
          u1,
          seed,
          row,
          shape: roof,
        }),
    })
  }
  home.push({
    at: peak,
    loose: 0.9,
    draw: (kit) => {
      kit.post([0.16, 0.05], 0.3, [0, peak[1] - 0.02, 0], shade(thatch, 0.75), 'shingles', 8)
      kit.shape(new THREE.OctahedronGeometry(0.1, 0), { at: [0, peak[1] + 0.36, 0] }, color)
    },
  })

  // Doing well: a porch with a lamp, bunting, and a lookout on a tall pole
  const more: Piece[] = []
  const wide = doorWidth(r, sides)
  for (const side of [-1, 1]) {
    const foot: V3 = [side * wide * 0.72, -0.2, front + 0.95]
    const hex = tone(wood, rand)
    more.push({
      at: foot,
      loose: 0.2,
      draw: (kit) =>
        stick(kit, foot, [foot[0], base + wall * 0.98, foot[2]], post * 0.9, hex, {
          cut,
          sides: 6,
        }),
    })
  }
  more.push({
    at: [0, base + wall, front + 0.6],
    loose: 0.6,
    draw: (kit) => {
      kit.box(
        [wide * 1.8, 0.07, 1.25],
        { at: [0, base + wall * 1.05, front + 0.55], turn: [0.16, 0, 0] },
        shade(thatch, 0.9),
        'shingles',
        { grain: 'x' }
      )
      kit.shape(
        new THREE.IcosahedronGeometry(0.11, 1),
        { at: [wide * 0.5, base + wall * 0.8, front + 1] },
        0xffcf8a,
        'lamp'
      )
    },
  })
  const side = rand() < 0.5 ? 1 : -1
  const pole: V3 = [side * (r + 0.28), -0.2, -r * 0.45]
  const deck = base + wall + rise + 0.35
  const mast = tone(wood, rand)
  more.push({
    at: pole,
    loose: 0.1,
    draw: (kit) => {
      stick(kit, pole, [pole[0], deck + 0.95, pole[2]], post * 1.25, mast, {
        cut,
        sides: 7,
        thin: 0.8,
      })
      for (let i = 0; i < 7; i++) {
        const y = 0.3 + (i / 7) * (deck - 0.4)
        stick(
          kit,
          [pole[0] - 0.2, y, pole[2] + 0.03],
          [pole[0] + 0.2, y + 0.02, pole[2] + 0.03],
          0.024,
          cut,
          { sides: 4 }
        )
      }
    },
  })
  more.push({
    at: [pole[0], deck, pole[2]],
    loose: 0.5,
    draw: (kit, roll) => {
      kit.post([0.3, 0.52], 0.12, [pole[0], deck - 0.12, pole[2]], wood, 'planks', 9)
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU
        const at: V3 = [pole[0] + Math.sin(a) * 0.48, deck, pole[2] + Math.cos(a) * 0.48]
        stick(
          kit,
          at,
          [at[0] + Math.sin(a) * 0.05, deck + 0.34 + roll() * 0.07, at[2] + Math.cos(a) * 0.05],
          0.03,
          tone(twig[0], roll),
          { sides: 4, cut }
        )
      }
      kit.shape(
        new THREE.ConeGeometry(0.62, 0.42, 9, 1),
        { at: [pole[0], deck + 1.02, pole[2]] },
        thatch,
        'shingles',
        [3.8, 0.7]
      )
    },
  })
  const flags = 3 + Math.round(style.trim * 4)
  more.push({
    at: [pole[0], deck, pole[2]],
    loose: 0.95,
    draw: (kit) => {
      const from: V3 = [pole[0], deck + 0.1, pole[2] + 0.4]
      const to: V3 = [-side * wide * 0.72, base + wall, front + 0.95]
      const at = (t: number): V3 => [
        from[0] + (to[0] - from[0]) * t,
        from[1] + (to[1] - from[1]) * t - Math.sin(t * Math.PI) * 0.22 + (1 - t) * t * rise * 1.4,
        from[2] + (to[2] - from[2]) * t,
      ]
      strand(kit, [0, 0.25, 0.5, 0.75, 1].map(at), 0.012, cut)
      for (let i = 0; i < flags; i++) {
        const [x, y, z] = at((i + 0.7) / (flags + 0.4))
        const flag = new THREE.ConeGeometry(0.1, 0.24, 4)
        flag.scale(1, 1, 0.18)
        kit.shape(flag, { at: [x, y - 0.13, z], turn: [Math.PI, 0.5, 0] }, i % 2 ? gem : color)
      }
    },
  })
  return { home, more, radius: r * 1.12, height: base + wall + rise + 0.4 }
}

/** How the roof runs from the eaves to the peak: straight, bulging or swept up. */
const BOW = { cone: 0.94, dome: 0.5, swoop: 1.75 }

const doorWidth = (r: number, sides: number) => 2 * r * Math.sin(Math.PI / sides) - 0.12

function roofRow(
  kit: Kit,
  look: NestLook,
  roof: {
    r: number
    base: number
    rise: number
    u0: number
    u1: number
    seed: number
    row: number
    shape: 'cone' | 'dome' | 'swoop'
  }
): void {
  const { thatch } = STUFF[look.region]
  const { r, base, rise, u0, u1, seed, row } = roof
  const bow = BOW[roof.shape]
  const snow = look.region === 'frost'
  const shape = (u: number, a: number): V3 => {
    const t = u0 + (u1 - u0) * u
    const ragged = u < 0.01 ? noise2D(Math.sin(a) * 7 + seed, Math.cos(a) * 7 + row) * 0.09 : 0
    const out = r * 1.36 * Math.max(0, 1 - Math.min(1, t)) ** bow * (1 + (1 - u) * 0.035) + 0.015
    return [
      Math.sin(a) * out,
      base - 0.2 + (rise + 0.32) * t + ragged + (1 - u) * 0.03,
      Math.cos(a) * out,
    ]
  }
  const hex = shade(thatch, 0.92 + (row % 2) * 0.12)
  const part = {
    rows: 3,
    sides: 26,
    surface: 'shingles' as const,
    metres: [r * 7, 0.55] as [number, number],
  }
  skin(kit, shape, { ...part, hex })
  if (row === 0) {
    const under = (u: number, a: number): V3 => {
      const [x, y, z] = shape(u, a)
      return [x * 0.99, y - 0.03, z * 0.99]
    }
    skin(kit, under, { ...part, hex: shade(thatch, 0.45), inside: true })
  }
  if (!snow || row === 0) return
  skin(
    kit,
    (u, a) => {
      const from = 0.35 + noise2D(Math.sin(a) * 2 + seed, Math.cos(a) * 2 + row * 3) * 0.4
      const [x, y, z] = shape(from + (1 - from) * u, a)
      return [x * 1.01, y + 0.035, z * 1.01]
    },
    { rows: 2, sides: 26, hex: 0xeaf1f7, surface: 'plaster' }
  )
}
