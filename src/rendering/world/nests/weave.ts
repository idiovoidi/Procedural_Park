import { TAU } from '@core/constants'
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
  wayIn,
} from './pieces'

type Pod = {
  at: V3
  /** Half its width. */
  r: number
  /** Half its height. */
  h: number
  /** Open on top like a bowl, closed like a ball, or drawn up into a neck. */
  form: 'bowl' | 'ball' | 'flask'
  /** Which way its door looks. */
  turn: number
  strands: number
}

/** The skin of a pod: how far round and up. */
function podShape({ r, h, form }: Pod): (u: number, a: number) => V3 {
  const cover = form === 'bowl' ? 0.56 : 1
  return (u, a) => {
    const lat = -Math.PI / 2 + u * Math.PI * cover
    let out = r * Math.cos(lat)
    let y = h * Math.sin(lat)
    if (form === 'flask') {
      const neck = Math.max(0, (u - 0.62) / 0.38)
      out = out * (1 - neck) + r * (0.34 - 0.28 * neck ** 3) * neck
      y += h * 0.85 * neck * neck
    }
    return [Math.sin(a) * out, h + y, Math.cos(a) * out]
  }
}

/** Twigs wound round and round, a way in, and something bright round it. */
function podPieces(look: NestLook, pod: Pod, rand: Rand): Piece[] {
  const { style, color } = look
  const { twig, gem } = STUFF[look.region]
  const { r, h, form, turn, at } = pod
  const shape = podShape(pod)
  const pieces: Piece[] = []
  const add = (
    y: number,
    loose: number,
    draw: Piece['draw'],
    rubble?: Piece['rubble'],
    stacked = false
  ) =>
    pieces.push({
      stacked,
      // From far off, the packed inside is enough
      fine: !stacked,
      at: [at[0], at[1] + y, at[2]],
      loose,
      draw: (kit, roll) => kit.group({ at, turn: [0, turn, 0] }, () => draw(kit, roll)),
      rubble,
    })
  const layers = 4
  const door = form !== 'bowl'
  const doorR = r * 0.5
  const doorY = h * 0.72
  const thick = 0.016 + r * 0.018
  const opening = door ? wayIn(doorR * 0.94, doorY + doorR * 0.05, true) : null
  const lean = (style.twist - 0.3) * 0.26
  for (let i = 0; i < pod.strands; i++) {
    const layer = Math.floor((i / pod.strands) * layers)
    if (i === Math.ceil((layer * pod.strands) / layers)) {
      // The packed inside, a little behind the strands
      const rot = 0.12 + layer * 0.17
      add(
        (h * layer) / 2,
        rot,
        (kit) => {
          const inner = (u: number, a: number): V3 => {
            const [x, y, z] = shape(u, a)
            return [x * 0.95, h + (y - h) * 0.95, z * 0.95]
          }
          const part = { from: layer / layers, to: (layer + 1) / layers, rows: 3, sides: 16 }
          const metres: [number, number] = [r * 6.28, (h * 9) / layers]
          skin(kit, inner, {
            ...part,
            hex: shade(twig[0], 0.72),
            surface: 'bark',
            metres,
            wound: true,
            cut: opening,
          })
        },
        undefined,
        true
      )
    }
    const u0 = 0.05 + (i / pod.strands) * 0.93
    const wild = 1 - style.neat
    const a0 = rand() * TAU
    const span = (1.3 + rand() * 1.3) * (rand() < 0.5 ? 1 : -1)
    const slope = lean + (rand() - 0.5) * (0.05 + wild * 0.22)
    const out = 0.985 + rand() * 0.06
    const wave = rand() * 6
    const points: V3[] = []
    for (let k = 0; k <= 5; k++) {
      const a = a0 + (span * k) / 5
      const u = Math.min(
        0.99,
        Math.max(0.03, u0 + slope * (k / 5 - 0.5) + Math.sin(k * 1.9 + wave) * 0.012)
      )
      const [x, y, z] = shape(u, a)
      const inDoor =
        door && z > 0 && Math.hypot(x, (y - doorY - doorR * 0.75) / 1.12) < doorR * 1.05
      if (inDoor) break
      points.push([x * out, h + (y - h) * out, z * out])
    }
    if (points.length < 3) continue
    const hex = tone(twig[Math.floor(rand() * twig.length)], rand, 0.24)
    const width = thick * (0.7 + rand() * 0.7)
    add(
      points[0][1],
      0.25 + u0 * 0.6,
      (kit) => strand(kit, points, width, hex, 'bark', points.length + 1),
      fallenTwig(r, hex)
    )
  }
  // Ends that wouldn't be tucked in
  for (let i = 0; i < 5 + (1 - style.neat) * 12; i++) {
    const a = 0.7 + rand() * (TAU - 1.4)
    const u = 0.15 + rand() * (form === 'flask' ? 0.5 : 0.75)
    const [x, y, z] = shape(u, a)
    const reach = 1.12 + rand() * 0.22
    const hex = tone(twig[0], rand, 0.24)
    const tip: V3 = [x * reach, y + (rand() - 0.3) * 0.25 * r, z * reach]
    add(y, 0.85, (kit) => stick(kit, [x * 0.95, y, z * 0.95], tip, thick * 0.7, hex, { sides: 3 }))
  }
  if (door) {
    add(h * 0.3, 0.1, (kit) => {
      // The far wall seen through the door, and a soft floor
      const wall = (u: number, a: number): V3 => {
        const [x, y, z] = shape(u, a)
        return [x * 0.92, h + (y - h) * 0.92, z * 0.92]
      }
      const part = { rows: 6, sides: 16, surface: 'bark' as const, wound: true }
      const metres: [number, number] = [r * 6.28, h * 14]
      skin(kit, wall, { ...part, hex: shade(twig[1], 0.42), inside: true, metres, cut: opening })
      const bed = new THREE.SphereGeometry(r * 0.72, 12, 4, 0, TAU, 0, Math.PI / 2)
      bed.scale(1, 0.4, 1)
      kit.shape(bed, { at: [0, h * 0.38, 0] }, shade(twig[2], 0.8), 'shingles', [3, 1])
    })
    add(doorY, 0.3, (kit, roll) => {
      for (let i = 0; i < 4; i++) {
        const hoop: V3[] = []
        const wide = doorR * (1 + i * 0.05)
        for (let k = 0; k <= 8; k++) {
          const a = (k / 8) * TAU + i * 1.7
          hoop.push([
            Math.cos(a) * wide,
            doorY + doorR * 0.75 + Math.sin(a) * wide * 1.12,
            r * (0.98 + (i % 2) * 0.05) - Math.abs(Math.cos(a)) * r * 0.05,
          ])
        }
        strand(kit, hoop, thick * 1.25, tone(twig[i % twig.length], roll), 'bark', 18)
      }
    })
  }
  // Petals and pebbles in its own colour round the door, or along the rim of a bowl
  const bright = Math.round(2 + style.trim * 9)
  for (let i = 0; i < bright; i++) {
    const a = door ? ((i + 0.5) / bright - 0.5) * 4.4 : (i / bright) * TAU
    const spot: V3 = door
      ? [
          Math.sin(a) * doorR * 1.28,
          doorY + doorR * 0.75 + Math.cos(a) * doorR * 1.42,
          r * (1.05 - Math.abs(Math.sin(a)) * 0.1),
        ]
      : shape(0.97, a)
    const hex = i % 3 === 2 ? gem : tone(color, rand, 0.3)
    add(spot[1], 0.7, (kit) =>
      kit.group({ at: spot, turn: door ? [0, 0, -a] : [0, a, 0] }, () => {
        stick(kit, [0, 0, 0], [0, r * 0.3, door ? r * 0.1 : r * 0.14], r * 0.06, hex, {
          surface: 'paint',
          sides: 4,
          thin: 0.12,
        })
      })
    )
  }
  if (form === 'bowl') {
    // Down and moss to lie on
    add(h * 0.4, 0.65, (kit) =>
      skin(
        kit,
        (u, a) => {
          const [x, y, z] = shape(u, a)
          return [x * 0.86, h * 0.2 + y * 0.8, z * 0.86]
        },
        { rows: 6, sides: 16, hex: 0xcfc0a0, surface: 'gravel', inside: true }
      )
    )
  }
  if (form !== 'ball') return pieces
  // A tuft on top keeps the rain off
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU
    const hex = tone(twig[0], rand)
    add(h * 2, 0.8, (kit) =>
      strand(
        kit,
        [
          [0, h * 2 - 0.02, 0],
          [Math.sin(a) * r * 0.16, h * 2.2, Math.cos(a) * r * 0.16],
          [Math.sin(a) * r * 0.5, h * 2.05, Math.cos(a) * r * 0.5],
        ],
        thick,
        hex
      )
    )
  }
  return pieces
}

const fallenTwig =
  (r: number, hex: number): Piece['rubble'] =>
  (kit, rand) => {
    const a = rand() * TAU
    const d = r * (0.4 + rand() * 1.1)
    const turn = rand() * TAU
    const long = r * (0.3 + rand() * 0.5)
    const [x, z] = [Math.sin(a) * d, Math.cos(a) * d]
    stick(
      kit,
      [x, 0.03, z],
      [x + Math.sin(turn) * long, 0.05 + rand() * 0.06, z + Math.cos(turn) * long],
      0.024,
      shade(hex, 0.75),
      { sides: 3 }
    )
  }

/** Leaning poles, tied where they cross, with a floor of sticks. */
function standPieces(look: NestLook, high: number, wide: number, rand: Rand): Piece[] {
  const { wood, cut, twig } = STUFF[look.region]
  const pieces: Piece[] = []
  const poles = 3 + Math.floor(rand() * 3)
  const first = rand() * TAU
  const feet: V3[] = []
  const tops: V3[] = []
  for (let i = 0; i < poles; i++) {
    const a = first + (i / poles) * TAU + (rand() - 0.5) * 0.3
    const foot: V3 = [Math.sin(a) * wide * 1.15, -0.2, Math.cos(a) * wide * 1.15]
    const top: V3 = [Math.sin(a) * wide * 0.62, high + 0.18, Math.cos(a) * wide * 0.62]
    feet.push(foot)
    tops.push(top)
    const hex = tone(wood, rand)
    pieces.push({
      at: foot,
      loose: 0.05,
      draw: (kit) => stick(kit, foot, top, 0.075, hex, { sides: 6, cut }),
    })
  }
  for (let i = 0; i < poles; i++) {
    const [p, q] = [feet[i], tops[(i + 1) % poles]]
    const between = (a: V3, b: V3, t: number): V3 => [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t,
    ]
    const hex = tone(wood, rand)
    pieces.push({
      at: p,
      loose: 0.4,
      draw: (kit) =>
        stick(kit, between(p, tops[i], 0.35), between(feet[(i + 1) % poles], q, 0.75), 0.04, hex),
    })
  }
  for (let layer = 0; layer < 2; layer++) {
    for (let i = 0; i < 7; i++) {
      const off = ((i - 3) / 3) * wide * 0.72
      const half = Math.sqrt(Math.max(0.05, wide * wide * 0.8 - off * off)) * (0.9 + rand() * 0.25)
      const turn = first + layer * 1.45
      const hex = tone(twig[layer], rand)
      const y = high + layer * 0.07
      pieces.push({
        at: [0, high, 0],
        loose: 0.3,
        draw: (kit) =>
          kit.group({ at: [0, y, 0], turn: [0, turn, 0] }, () =>
            stick(kit, [-half, 0, off], [half, 0, off + 0.03], 0.045, hex, { cut })
          ),
      })
    }
  }
  return pieces
}

/** Long boughs planted in the ground and bent together, for a nest to hang from. */
function boughPieces(look: NestLook, pod: Pod, rand: Rand): Piece[] {
  const { wood, twig } = STUFF[look.region]
  const { at, r, h } = pod
  const hook = at[1] + h * 3.05
  const pieces: Piece[] = []
  const first = rand() * TAU
  for (let i = 0; i < 3; i++) {
    const a = first + (i / 3) * TAU + (rand() - 0.5) * 0.4
    const wide = r * (1.5 + rand() * 0.25)
    const go = (share: number, y: number): V3 => [
      at[0] + Math.sin(a) * wide * share,
      y,
      at[2] + Math.cos(a) * wide * share,
    ]
    const path = [
      go(1, -0.25),
      go(1.08, hook * 0.42),
      go(0.72, hook * 0.86),
      go(-0.05, hook + 0.05),
      go(-0.42, hook + 0.02 + rand() * 0.2),
    ]
    const hex = tone(wood, rand)
    pieces.push({
      at: path[0],
      loose: 0.08,
      draw: (kit) => {
        kit.bent(path, 0.05, hex, 'bark', 5)
        // Leaves still on its tip
        const tip = path[4]
        for (let leaf = 0; leaf < 3; leaf++) {
          stick(
            kit,
            tip,
            [
              tip[0] + Math.sin(a + leaf * 1.6 + 2) * 0.2,
              tip[1] - 0.02 + leaf * 0.07,
              tip[2] + Math.cos(a + leaf * 1.6 + 2) * 0.2,
            ],
            0.035,
            look.region === 'plain' ? 0xa8a04a : 0x5c8038,
            { surface: 'paint', sides: 4, thin: 0.1 }
          )
        }
      },
    })
  }
  pieces.push({
    at: [at[0], hook, at[2]],
    loose: 0.1,
    draw: (kit) => {
      for (const side of [-1, 1]) {
        strand(
          kit,
          [
            [at[0] + side * r * 0.1, at[1] + h * 2.6, at[2]],
            [at[0] - side * 0.03, hook - h * 0.15, at[2] + 0.03],
            [at[0], hook + 0.08, at[2]],
          ],
          0.028,
          twig[1]
        )
      }
      cradle(kit, pod, twig)
    },
  })
  return pieces
}

/** Two loops slung under a nest from where its cord ends, to hold it from the first twig on. */
function cradle(kit: Kit, { at, h, r }: Pod, hexes: readonly number[]): void {
  for (const [i, turn] of [0.35, -0.35].entries()) {
    const across = (out: number, up: number, side: number): V3 => [
      at[0] + Math.cos(turn) * out * side,
      at[1] + h * up,
      at[2] + Math.sin(turn) * out * side,
    ]
    const side = (s: number) => [
      across(r * 0.4, 2.05, s),
      across(r * 0.88, 1.5, s),
      across(r * 1.04, 0.85, s),
      across(r * 0.72, 0.2, s),
    ]
    const top: V3 = [at[0], at[1] + h * 2.55, at[2]]
    const path = [top, ...side(1), [at[0], at[1] - 0.03, at[2]] as V3, ...side(-1).reverse(), top]
    strand(kit, path, 0.02, hexes[i], 'bark', 18)
  }
}

/** Twisted grass from the top of a nest up into the leaves, or to where another is tied. */
function cordPiece(look: NestLook, pod: Pod): Piece {
  const { twig } = STUFF[look.region]
  const { at, h, r } = pod
  const from = at[1] + h * 2.5
  const to = Math.max(from + 0.3, look.branch ?? from) + 0.5
  return {
    at: [at[0], at[1], at[2]],
    loose: 0.1,
    draw: (kit) => {
      for (let i = 0; i < 3; i++) {
        const turn = (i / 3) * TAU
        const path = [0, 0.33, 0.66, 1].map((t): V3 => {
          const wide = r * 0.16 * (1 - t) + 0.02
          const a = turn + t * 5
          // Both nests hang from the one bough
          const x = at[0] * (1 - t)
          const z = at[2] * (1 - t)
          return [x + Math.sin(a) * wide, from + (to - from) * t, z + Math.cos(a) * wide]
        })
        strand(kit, path, 0.026, twig[i % twig.length])
      }
      cradle(kit, pod, twig)
    },
  }
}

export function weave(look: NestLook, rand: Rand): Design {
  const { style } = look
  const clan = clanRand(look)
  const up = style.perch > 0.42 && style.scale < 0.75
  const tree = look.branch !== undefined
  const hung = tree || (up && clan() < 0.5)
  const r = (0.36 + roomFor(style) * 0.92) * (hung ? 0.9 : 1)
  const form = hung ? 'flask' : style.tall < 0.36 ? 'bowl' : style.tall < 0.6 ? 'ball' : 'flask'
  const h = r * (form === 'bowl' ? 0.8 : 0.78 + style.tall * 0.35)
  // In a tree the top of the cord is given; on a stand, how high it is up to the builder
  const high =
    look.branch !== undefined
      ? Math.max(0.5, look.branch - h * 3.6)
      : up
        ? 0.5 + style.perch * (hung ? 0.7 : 1.1) + r * 0.3
        : 0
  const main: Pod = { at: [0, high, 0], r, h, form, turn: 0, strands: 124 }
  const home: Piece[] = []
  if (tree) home.push(cordPiece(look, main))
  else if (hung) home.push(...boughPieces(look, main, rand))
  else if (up) home.push(...standPieces(look, high, r * 0.95, rand))
  home.push(...podPieces(look, main, rand))

  // A second, smaller one leans on the first
  const side = rand() < 0.5 ? 1 : -1
  const small = r * (0.58 + rand() * 0.12)
  const a = side * (1.5 + rand() * 0.5)
  const second: Pod = {
    at: [Math.sin(a) * (r + small * 0.72), high * 0.55, Math.cos(a) * (r + small * 0.72)],
    r: small,
    h: small * 0.95,
    form: form === 'bowl' ? 'ball' : form,
    turn: side * 0.6,
    strands: 44,
  }
  const more: Piece[] = []
  if (tree) more.push(cordPiece(look, second))
  else if (hung) more.push(...boughPieces(look, second, rand))
  else if (up) {
    const { wood, cut } = STUFF[look.region]
    for (const [dx, dz] of [
      [-0.4, 0.3],
      [0.45, 0.2],
      [0, -0.5],
    ]) {
      const foot: V3 = [second.at[0] + dx * small * 1.4, -0.2, second.at[2] + dz * small * 1.4]
      const top: V3 = [
        second.at[0] + dx * small,
        second.at[1] + small * 0.3,
        second.at[2] + dz * small,
      ]
      const hex = tone(wood, rand)
      more.push({ at: foot, loose: 0.1, draw: (kit) => stick(kit, foot, top, 0.055, hex, { cut }) })
    }
  }
  more.push(...podPieces(look, second, rand))
  return { home, more, radius: Math.max(0.9, r * 1.05), height: high + h * 2.4 }
}
