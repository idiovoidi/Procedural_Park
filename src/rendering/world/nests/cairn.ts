import { TAU } from '@core/constants'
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
  stone,
  tone,
  wayIn,
} from './pieces'

/** A crystal grown out of the ground, or carried here from where it did. */
function shard(at: V3, turn: V3, long: number, hex: number): Piece {
  return {
    at,
    loose: 0.3,
    draw: (kit) => {
      const gem = new THREE.CylinderGeometry(long * 0.11, long * 0.17, long, 6)
      gem.translate(0, long / 2, 0)
      const tip = new THREE.ConeGeometry(long * 0.11, long * 0.26, 6)
      tip.translate(0, long * 1.13, 0)
      for (const part of [gem, tip]) kit.shape(part.toNonIndexed(), { at, turn }, hex, 'crystal')
    },
  }
}

/** Dry stone, course on course: each ring a little further in until the last stone closes it. */
export function cairn(look: NestLook, rand: Rand): Design {
  const { style, color } = look
  const { stone: rock, gem, thatch } = STUFF[look.region]
  const r = 0.82 + roomFor(style) * 0.9
  const closed = style.tall > 0.34
  const height = closed
    ? 0.72 + style.tall * 0.9 + roomFor(style) * 1.05
    : 0.95 + style.scale * 0.45
  const course = 0.2 + (1 - style.neat) * 0.07
  const courses = Math.round(height / course)
  const doorR = 0.22 + roomFor(style) * 0.42
  const doorTop = doorR * 1.95
  const home: Piece[] = []
  const radiusAt = (y: number) => {
    const t = Math.min(1, y / height)
    return closed ? r * Math.sqrt(Math.max(0.02, 1 - t ** 2.3)) : r * (1 - t * 0.12)
  }
  let laid = false
  for (let c = 0; c < courses; c++) {
    const y = c * course
    const ring = radiusAt(y)
    const deep = 0.34 + 0.12 * (1 - c / courses)
    const long = 0.4 + (1 - style.neat) * 0.12 - (c / courses) * 0.08
    const count = Math.max(3, Math.round((TAU * ring) / long))
    if (y >= doorTop && !laid) {
      laid = true
      home.push({
        at: [0, doorTop, r],
        loose: 0.2,
        draw: (kit, roll) =>
          stone(
            kit,
            [doorR * 3, course * 1.35, deep * 1.25],
            [0, y + course * 0.1, radiusAt(y) - deep * 0.25],
            [0, 0, 0.03],
            tone(rock, roll),
            roll
          ),
      })
    }
    for (let i = 0; i < count; i++) {
      const a = ((i + (c % 2) * 0.5) / count) * TAU + (rand() - 0.5) * 0.06
      const wrapped = Math.atan2(Math.sin(a), Math.cos(a))
      const inDoor =
        Math.abs(Math.sin(wrapped) * ring) < doorR + long * 0.36 && Math.cos(wrapped) > 0
      if (inDoor && y < doorTop + course * 0.9) continue
      if (
        !closed &&
        Math.cos(wrapped) > 0.2 &&
        y > height * (0.55 + 0.45 * Math.abs(Math.sin(wrapped)))
      )
        continue
      const at: V3 = [
        Math.sin(a) * (ring - deep * 0.42),
        y + course * 0.42,
        Math.cos(a) * (ring - deep * 0.42),
      ]
      const wild = 1 - style.neat
      const size: V3 = [
        long * (0.98 + (rand() - 0.5) * 0.24),
        course * (1.12 + (rand() - 0.5) * 0.24),
        deep * (1 + rand() * 0.2),
      ]
      const lean = closed ? -(1 - ring / r) * 0.5 : 0
      const turn: V3 = [lean + (rand() - 0.5) * wild * 0.3, a, (rand() - 0.5) * (0.06 + wild * 0.2)]
      const hex = tone(rock, rand, 0.2)
      home.push({
        at,
        loose: 0.05 + (c / courses) * 0.85,
        fine: true,
        draw: (kit, roll) => stone(kit, size, at, turn, hex, roll, { backed: closed }),
        rubble: (kit, roll) => {
          const d = r * (0.95 + roll() * 0.55)
          const b = a + (roll() - 0.5) * 0.8
          stone(
            kit,
            size,
            [Math.sin(b) * d, size[1] * 0.25, Math.cos(b) * d],
            [roll(), roll() * 6, roll()],
            hex,
            roll
          )
        },
      })
    }
    if (c % 3 === 2) {
      // Rubble behind the face keeps the wind out
      const top = y + course * 0.8
      home.push({
        at: [0, y, 0],
        loose: 0.1 + (c / courses) * 0.6,
        draw: (kit) =>
          skin(
            kit,
            (u, a) => {
              const h = Math.max(0, top - course * 3.2) + u * course * 3.2
              const wide = Math.max(0.05, radiusAt(h) - 0.2)
              return [Math.sin(a) * wide, h, Math.cos(a) * wide]
            },
            {
              rows: 2,
              sides: 18,
              hex: shade(rock, 0.4),
              surface: 'gravel',
              inside: !closed,
              cut: wayIn(doorR),
            }
          ),
      })
    }
  }
  if (closed) {
    home.push(
      {
        at: [0, 0, r],
        loose: 0.05,
        draw: (kit) =>
          mouth(kit, [0, 0, radiusAt(0.3) - 0.14], 0, doorR, { wall: rock, bed: thatch, deep: r }),
      },
      {
        at: [0, height, 0],
        loose: 0.9,
        draw: (kit, roll) => {
          stone(
            kit,
            [0.62, 0.24, 0.6],
            [0, height + 0.02, 0],
            [0, roll() * 6, 0.05],
            tone(rock, roll),
            roll
          )
          stone(kit, [0.32, 0.22, 0.3], [0.02, height + 0.22, 0], [0, roll() * 6, 0], color, roll, {
            surface: 'paint',
          })
        },
      }
    )
  }
  const bright = Math.round(style.trim * 6)
  for (let i = 0; i < bright; i++) {
    const side = i % 2 ? 1 : -1
    const a = side * (0.95 + Math.floor(i / 2) * 0.42)
    home.push(
      shard(
        [Math.sin(a) * r * 1.12, -0.1, Math.cos(a) * r * 1.12],
        [(rand() - 0.5) * 0.4, rand() * 6, side * -0.25],
        0.36 + rand() * 0.36,
        i % 3 === 0 ? color : gem
      )
    )
  }

  // Low walls that make a yard out of the wind, each ending in a standing stone
  const more: Piece[] = []
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const a = side * (0.62 - i * 0.02)
      const d = r + 0.12 + i * 0.36
      const spot: V3 = [Math.sin(a) * d + side * 0.12, 0, Math.cos(a) * d]
      for (let row = 0; row < (i < 3 ? 3 : 2); row++) {
        const at: V3 = [spot[0] + (rand() - 0.5) * 0.05, course * (row + 0.4), spot[2]]
        const hex = tone(rock, rand)
        more.push({
          at,
          loose: 0.3 + row * 0.2,
          fine: true,
          draw: (kit, roll) =>
            stone(kit, [0.36, course * 1.15, 0.42], at, [0, a + roll() * 0.3, 0], hex, roll),
        })
      }
    }
    const a = side * 0.52
    const d = r + 2.05
    const at: V3 = [Math.sin(a) * d + side * 0.12, 0.55, Math.cos(a) * d]
    more.push({
      at,
      loose: 0.35,
      draw: (kit, roll) => {
        stone(kit, [0.42, 1.55, 0.34], at, [0.03, a, side * 0.05], tone(rock, roll), roll)
        kit.group({ at, turn: [0.03, a, side * 0.05] }, () =>
          kit.box([0.45, 0.1, 0.37], { at: [0, 0.32, 0] }, color, 'paint')
        )
      },
    })
  }
  const far: Piece = {
    at: [0, 0, 0],
    loose: 0.6,
    draw: (kit) =>
      skin(
        kit,
        (u, a) => {
          const wide = u > 0.98 && closed ? 0.05 : radiusAt(u * height)
          return [Math.sin(a) * wide, u * height - 0.1, Math.cos(a) * wide]
        },
        {
          rows: 7,
          sides: 16,
          hex: rock,
          surface: 'masonry',
          metres: [r * 6.28, height * 1.3],
          cut: wayIn(doorR),
        }
      ),
  }
  return { home, more, far: [far], radius: r * 1.08, height: height + 0.4 }
}
