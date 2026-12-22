/**
 * What grows out of a finished skin: ears, horns, antlers, feelers, a ridge of spines, tufts and
 * manes, and armour plates. Each is placed by casting out of the body until the skin is reached,
 * so it is rooted exactly there and moves with whatever is under it.
 */

import type { Blueprint, HeadFrame, Skin, Spot } from './blueprint'
import { headDirection, inHead } from './blueprint'
import { hsl, skinPaint } from './coat'
import { mixColour } from './head'
import { ball, crystal, type Surface, tube } from './surface'
import { add, addScaled, cross, mix, normalize, rotate, scale, sub, type V3 } from './vec'

export function growOrnaments(print: Blueprint): void {
  const { head, anatomy } = print
  if (head) {
    growEars(print, head)
    growHorns(print, head)
    growFeelers(print, head)
  }
  if (anatomy.spineCount > 0 && anatomy.spineType !== 'none') growSpines(print)
  if (anatomy.furTufts) growMane(print)
  if (anatomy.hasScales) growPlates(print)
  if (anatomy.archetype === 'crystalline') growCrystals(print)
}

/** Skin out from the middle of the head in a head direction. */
function onHead(skin: Skin, head: HeadFrame, x: number, y: number, z: number): Spot | null {
  return skin.cast(inHead(head, 0, 0, -0.05), headDirection(head, x, y, z))
}

function growEars(print: Blueprint, head: HeadFrame): void {
  const { earCount, earType } = print.anatomy
  if (earCount === 0 || earType === 'none') return
  const R = head.radius
  const rand = print.roll('decor')
  const long = mix(0.85, 1.25, rand())
  print.finish((out, skin) => {
    for (const side of [1, -1]) {
      const spot = onHead(skin, head, side * 0.78, earType === 'floppy' ? 0.62 : 0.8, -0.28)
      if (!spot) continue
      const bone = print.bone(head.bone, spot.p)
      print.rig.ears.push({ bone, side })
      const dir = (x: number, y: number, z: number) => headDirection(head, side * x, y, z)
      if (earType === 'fin') {
        frill(print, out, spot, dir, R * long, bone)
        continue
      }
      const root = addScaled(spot.p, spot.n, -0.08 * R)
      const shape = {
        pointed: {
          points: [dir(0.35, 1, -0.15), dir(0.2, 1, -0.05)],
          size: 1.05,
          wide: 0.3,
          blunt: 0.75,
        },
        round: {
          points: [dir(0.6, 0.9, -0.1), dir(0.3, 1, 0)],
          size: 0.62,
          wide: 0.36,
          blunt: 0.36,
        },
        floppy: {
          points: [dir(1, 0.35, -0.1), dir(0.35, -1, 0.1)],
          size: 1.15,
          wide: 0.3,
          blunt: 0.42,
        },
      }[earType]
      const size = shape.size * long * R
      const mid = addScaled(root, shape.points[0], size * 0.45)
      const tip = addScaled(mid, shape.points[1], size * 0.6)
      cup(print, out, [root, mid, tip], dir(0.45, 0.1, 1), shape.wide * R, shape.blunt, bone)
    }
  })
}

/** An ear: a leaf-shaped cup with a furred back and a bare, darker inside. */
function cup(
  print: Blueprint,
  out: Surface,
  line: [V3, V3, V3],
  open: V3,
  wide: number,
  blunt: number,
  bone: number
): void {
  const { coat } = print
  const rows = 9
  const columns = 6
  const at = (u: number): V3 => {
    const a = mixPoint(line[0], line[1], u)
    const b = mixPoint(line[1], line[2], u)
    return mixPoint(a, b, u)
  }
  // Back (0) and inside (1) are separate skins, joined at the rim
  for (const layer of [0, 1]) {
    const first = out.count
    for (let r = 0; r <= rows; r++) {
      const u = r / rows
      const axis = normalize(sub(at(Math.min(1, u + 0.05)), at(Math.max(0, u - 0.05))))
      const front = normalize(
        addScaled(open, axis, -(open[0] * axis[0] + open[1] * axis[1] + open[2] * axis[2]))
      )
      const across = cross(front, axis)
      const breadth =
        wide *
        (0.55 + 0.45 * Math.sin(Math.min(1, u * 2.2) * 1.57)) *
        Math.max(0.02, 1 - u ** (1 / Math.max(0.05, 1 - blunt * 0.6))) ** blunt
      const c = at(u)
      for (let k = 0; k <= columns; k++) {
        const v = (k / columns) * 2 - 1
        // Curled forward at the edges
        const curl = v * 1.15
        let p = addScaled(c, across, Math.sin(curl) * breadth)
        p = addScaled(
          p,
          front,
          (1 - Math.cos(curl)) * breadth * 0.9 + (layer === 1 ? wide * 0.09 * (1 - v * v) : 0)
        )
        const face = normalize(addScaled(scale(front, Math.cos(curl)), across, -Math.sin(curl)))
        const n = layer === 1 ? face : scale(face, -1)
        const rim = Math.max(Math.abs(v), u) ** 4
        const paint =
          layer === 1
            ? {
                color: scale(mixColour(coat.bare, coat.belly, rim), 0.42 + 0.5 * rim),
                gloss: 0,
                grain: 0.2,
              }
            : skinPaint(
                coat,
                {
                  up: 0.3,
                  far: u ** 2 * 0.95,
                  fold: 0.3 * Math.max(0, 1 - u * 4),
                  face: 0.8,
                  grain: print.grain,
                  flow: 1.4,
                },
                print.gloss
              )
        out.vertex(p, n, paint, [[bone, 1]])
      }
    }
    const row = columns + 1
    for (let r = 0; r < rows; r++) {
      for (let k = 0; k < columns; k++) {
        const a = first + r * row + k
        out.solid.push(a, a + row, a + 1, a + 1, a + row, a + row + 1)
      }
    }
  }
}

const mixPoint = (a: V3, b: V3, t: number): V3 => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
]

/** A gill-like frill: rays with skin between them, fanned back from the cheek. */
function frill(
  print: Blueprint,
  out: Surface,
  spot: Spot,
  dir: (x: number, y: number, z: number) => V3,
  size: number,
  bone: number
): void {
  fin(print, out, {
    root: (v) => addScaled(spot.p, dir(0, 1, 0), mix(0.28, -0.5, v) * size),
    tip: (v) =>
      addScaled(
        spot.p,
        normalize(add(dir(0.5, 0, -1), scale(dir(0, 1, 0), mix(1.1, -0.8, v)))),
        size * mix(0.95, 0.6, v)
      ),
    rays: 5,
    pull: [[bone, 1]],
    sag: 0.05 * size,
  })
}

export type FinPlan = {
  /** The line it grows from and the line its rays reach, `v` running front to back. */
  root: (v: number) => V3
  tip: (v: number) => V3
  rays: number
  pull:
    | ReadonlyArray<readonly [number, number]>
    | ((u: number, v: number) => Array<readonly [number, number]>)
  sag?: number
  solid?: boolean
}

/** A fin: rays with thinner skin between them and a scalloped edge, translucent-looking tips. */
export function fin(print: Blueprint, out: Surface, plan: FinPlan): void {
  const { coat } = print
  const columns = plan.rays * 4
  const rows = 6
  const first = out.count
  const ray = (v: number) => 0.5 + 0.5 * Math.cos(v * plan.rays * Math.PI * 2)
  const at = (u: number, v: number): V3 => {
    const scoop = 1 - 0.16 * (1 - ray(v)) * u
    const p = mixPoint(plan.root(v), plan.tip(v), u * scoop)
    return p
  }
  for (let r = 0; r <= rows; r++) {
    const u = r / rows
    for (let c = 0; c <= columns; c++) {
      const v = c / columns
      const p = at(u, v)
      const du = sub(at(Math.min(1, u + 0.05), v), at(Math.max(0, u - 0.05), v))
      const dv = sub(at(u, Math.min(1, v + 0.05)), at(u, Math.max(0, v - 0.05)))
      const flat = normalize(cross(du, dv))
      // Rays stand proud of the skin between them
      const slope = Math.sin(v * plan.rays * Math.PI * 2) * 0.5 * (1 - u * 0.5)
      const n = normalize(addScaled(flat, normalize(dv), slope))
      const q = plan.sag
        ? addScaled(p, flat, plan.sag * Math.sin(u * 2.2) * Math.sin(v * Math.PI))
        : p
      // Starts as the skin it grows from
      const base = mixColour(coat.body, coat.accent, Math.min(1, 0.05 + 1.5 * u))
      const color = mixColour(
        mixColour(base, coat.points, 0.55 * u ** 3),
        scale(base, 0.6),
        0.5 * ray(v) * Math.min(1, u * 4) * (1 - u * 0.4)
      )
      const pull = typeof plan.pull === 'function' ? plan.pull(u, v) : [...plan.pull]
      out.vertex(q, n, { color, gloss: 0.35, pattern: 0.35 * (1 - u), flow: v, grain: 0.2 }, pull)
    }
  }
  const wide = columns + 1
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const a = first + r * wide + c
      out.thin.push(a, a + wide, a + 1, a + 1, a + wide, a + wide + 1)
    }
  }
}

function growHorns(print: Blueprint, head: HeadFrame): void {
  const { hornCount, hornType, archetype } = print.anatomy
  if (hornCount === 0 || hornType === 'none') return
  const R = head.radius
  const rand = print.roll('limbs')
  rand()
  const long = mix(0.8, 1.5, rand())
  const sweep = mix(-0.2, 0.6, rand())
  // One on the brow, or pairs behind the eyes, the second pair smaller and further back
  const roots: Array<{ x: number; y: number; z: number; size: number }> =
    hornCount === 1
      ? [{ x: 0, y: 0.75, z: 0.62, size: 1.15 }]
      : Array.from({ length: Math.ceil(hornCount / 2) }, (_, i) => ({
          x: 0.42 + 0.22 * i,
          y: 0.95 - 0.12 * i,
          z: 0.12 - 0.5 * i,
          size: 1 - 0.32 * i,
        }))
  print.finish((out, skin) => {
    const { horn, hornTip } = print.coat
    for (const root of roots) {
      for (const side of root.x === 0 ? [0] : [1, -1]) {
        const spot = onHead(skin, head, (side || 1) * root.x, root.y, root.z)
        if (!spot) continue
        const s = side || 0
        const size = R * long * root.size
        const d = (x: number, y: number, z: number) => headDirection(head, s * x, y, z)
        const from = addScaled(spot.p, spot.n, -0.1 * R)
        const pull = skin.pullAt(spot.p)
        const chain = [{ bone: pull[0]?.[0] ?? head.bone, from: 0 }]
        if (archetype === 'crystalline') {
          crystal(
            out,
            from,
            d(0.4, 1, -0.35),
            { length: size * 1.35, radius: 0.13 * R },
            [[chain[0].bone, 1]],
            print.coat.crystal,
            root.x * 4 + s
          )
          continue
        }
        if (hornType === 'antler') {
          antler(print, out, from, d, size * 1.25, chain)
          continue
        }
        const along = (steps: Array<[V3, number]>): V3[] => {
          const points = [from]
          for (const [direction, distance] of steps) {
            points.push(addScaled(points[points.length - 1], direction, distance * size))
          }
          return points
        }
        const points =
          hornType === 'curved'
            ? // Back and around, like a ram or an ibex
              along([
                [d(0.45, 1, -0.3), 0.42],
                [d(0.6, 0.5, -1), 0.42],
                [d(0.6, -0.6, -0.8), 0.42],
                [d(0.5, -0.9, 0.35), 0.34],
                [d(0.7, -0.1, 0.9), 0.26],
              ])
            : hornType === 'spiral'
              ? along([
                  [d(0.35, 1, -0.2 - sweep), 0.4],
                  [d(0.62, 1, -0.1 - sweep), 0.4],
                  [d(0.25, 1, -0.4 - sweep), 0.4],
                  [d(0.5, 1, -0.2 - sweep), 0.4],
                ])
              : along([
                  [d(0.32, 1, 0.12 - sweep), 0.4],
                  [d(0.24, 1, -0.05 - sweep), 0.4],
                  [d(0.1, 1, 0.12 - sweep), 0.42],
                ])
        const thick = (hornType === 'curved' ? 0.2 : 0.145) * R * root.size ** 0.5
        tube(out, {
          points,
          radius: (t) => {
            // Growth rings
            const ring = 1 + 0.07 * Math.sin(t * (hornType === 'curved' ? 60 : 42)) * (1 - t)
            const r = thick * (1 - t) ** 0.72 * ring + 0.0006
            return hornType === 'spiral' ? [r * 1.18, r * 0.72] : [r, r * 0.9]
          },
          rings: hornType === 'straight' ? 18 : 30,
          sides: 8,
          up: head.forward,
          chain,
          twist: hornType === 'spiral' ? s * 13 || 13 : 0,
          paint: (t) => ({
            color: scale(mixColour(horn, hornTip, t), 0.92 + 0.12 * Math.sin(t * 50) * (1 - t)),
            gloss: 0.35,
          }),
        })
      }
    }
  })
}

/** A branching antler in velvet: a swept main beam with tines rising from it. */
function antler(
  print: Blueprint,
  out: Surface,
  from: V3,
  d: (x: number, y: number, z: number) => V3,
  size: number,
  chain: Array<{ bone: number; from: number }>
): void {
  const { horn, hornTip } = print.coat
  const paint = (t: number) => ({
    color: mixColour(horn, mixColour(horn, hornTip, 0.7), t),
    gloss: 0.12,
  })
  const beam: V3[] = [from]
  for (const [direction, distance] of [
    [d(0.5, 1, -0.5), 0.36],
    [d(0.9, 0.9, -0.5), 0.36],
    [d(0.4, 1, 0.05), 0.36],
    [d(-0.15, 1, 0.45), 0.32],
  ] as Array<[V3, number]>) {
    beam.push(addScaled(beam[beam.length - 1], direction, distance * size))
  }
  const r = size * 0.062
  tube(out, {
    points: beam,
    radius: (t) => [r * (1 - t) ** 0.55 + 0.001, r * (1 - t) ** 0.55 + 0.001],
    rings: 16,
    sides: 7,
    chain,
    paint,
  })
  const tines: Array<[number, V3, V3, number]> = [
    [0.4, d(0.15, 0.55, 1), d(0, 1, 0.6), 0.42],
    [1.7, d(0.2, 0.9, 0.7), d(0, 1, 0.1), 0.4],
    [2.7, d(0.8, 0.8, -0.3), d(0.3, 1, -0.2), 0.32],
  ]
  for (const [at, first, then, long] of tines) {
    const i = Math.min(beam.length - 2, Math.floor(at))
    const root = mixPoint(beam[i], beam[i + 1], at - i)
    const a = addScaled(root, first, long * 0.5 * size)
    const b = addScaled(a, then, long * 0.5 * size)
    tube(out, {
      points: [root, a, b],
      radius: (t) => [r * 0.7 * (1 - t) ** 0.6 + 0.001, r * 0.7 * (1 - t) ** 0.6 + 0.001],
      rings: 8,
      sides: 6,
      chain,
      paint,
    })
  }
}

function growFeelers(print: Blueprint, head: HeadFrame): void {
  const { antennaCount, antennaType } = print.anatomy
  if (antennaCount === 0) return
  const R = head.radius
  const rand = print.roll('decor')
  rand()
  const long = mix(1.3, 2.3, rand()) * R
  const pairs = Math.floor(antennaCount / 2)
  const roots = Array.from({ length: pairs }, (_, i) => ({
    x: 0.3 + 0.26 * i,
    z: 0.55 - 0.35 * i,
    size: 1 - 0.25 * i,
  }))
  if (antennaCount % 2 === 1) roots.push({ x: 0, z: 0.5, size: 1.1 })
  print.finish((out, skin) => {
    const { coat } = print
    const glow = antennaType === 'energy' || antennaType === 'crystal'
    for (const root of roots) {
      for (const side of root.x === 0 ? [0] : [1, -1]) {
        const spot = onHead(skin, head, (side || 1) * root.x, 0.95, root.z)
        if (!spot) continue
        const d = (x: number, y: number, z: number) => headDirection(head, side * x, y, z)
        const size = long * root.size
        // Up and forward, arching over at the tip
        const points: V3[] = [addScaled(spot.p, spot.n, -0.05 * R)]
        for (const [direction, distance] of [
          [d(0.4, 1, 0.15), 0.3],
          [d(0.55, 1, 0.35), 0.28],
          [d(0.6, 0.45, 0.9), 0.26],
          [d(0.5, -0.25, 1), 0.22],
        ] as Array<[V3, number]>) {
          points.push(addScaled(points[points.length - 1], direction, distance * size))
        }
        const bones: number[] = []
        let parent = head.bone
        for (let i = 0; i < 3; i++) {
          parent = print.bone(parent, points[i])
          bones.push(parent)
        }
        print.rig.feelers.push(bones)
        const chain = bones.map((bone, i) => ({ bone, from: i / 4 }))
        const r = 0.042 * R * (glow ? 1.3 : 1)
        tube(out, {
          points,
          radius: (t) => {
            const bead =
              antennaType === 'simple'
                ? 1 + 0.8 * Math.exp(-(((t - 0.95) / 0.05) ** 2)) + 0.12 * Math.sin(t * 60)
                : 1
            const v = r * mix(1, 0.5, t) * bead * (t > 0.99 ? 0.05 : 1)
            return [v, v]
          },
          rings: 20,
          sides: 6,
          chain,
          paint: (t) => ({
            color: mixColour(coat.points, glow ? scale(coat.crystal.tip, 1.5) : coat.accent, t),
            gloss: 0.3,
          }),
        })
        if (antennaType === 'feathered') comb(print, out, points, d, size, bones[2], bones[1])
      }
    }
  })
}

/** The fine combs of a moth's feelers. */
function comb(
  print: Blueprint,
  out: Surface,
  points: readonly V3[],
  d: (x: number, y: number, z: number) => V3,
  size: number,
  tip: number,
  middle: number
): void {
  const { coat } = print
  for (let i = 2; i <= 11; i++) {
    const t = i / 12
    const at = t * (points.length - 1)
    const k = Math.min(points.length - 2, Math.floor(at))
    const p = mixPoint(points[k], points[k + 1], at - k)
    const reach = size * 0.17 * Math.sin(t * Math.PI)
    for (const s of [1, -1]) {
      const direction = normalize(add(d(s * 0.9, 0.1, 0), scale(d(0, 0.3, 0.6), 0.6)))
      const a = p
      const b = addScaled(p, direction, reach)
      const n = d(0, 0.4, -1)
      const pull = [[t > 0.5 ? tip : middle, 1]] as Array<readonly [number, number]>
      const w = scale(normalize(sub(points[k + 1], points[k])), size * 0.013)
      const ids = [
        out.vertex(sub(a, w), n, { color: coat.points }, pull),
        out.vertex(add(a, w), n, { color: coat.points }, pull),
        out.vertex(b, n, { color: coat.accent }, pull),
      ]
      out.thin.push(ids[0], ids[1], ids[2])
    }
  }
}

/** The line of the back: skin spots from the shoulders to the rump, or up the neck, or on the tail. */
function ridge(print: Blueprint, skin: Skin, count: number): Spot[] {
  const { spineType } = print.anatomy
  const bones = print.bones
  const spots: Spot[] = []
  const path: V3[] = []
  if (spineType === 'neck' && print.head && print.rig.neck.length > 0) {
    path.push(bones[print.rig.chest].at)
    for (const b of print.rig.neck) path.push(bones[b].at)
    path.push(inHead(print.head, 0, 0.1, -0.2), inHead(print.head, 0, 0.1, 0.2))
  } else if (spineType === 'tail' && print.rig.tails.length > 0) {
    return []
  } else if (print.rig.wave && print.rig.wave.bones.length > 2) {
    const line = print.rig.wave.bones
    path.push(...line.slice(1, -1).map((b) => bones[b].at))
  } else {
    path.push(bones[print.rig.chest].at)
    for (let b = bones[print.rig.chest].parent; b > 0; b = bones[b].parent) path.push(bones[b].at)
    if (print.rig.neck[1] !== undefined) path.unshift(bones[print.rig.neck[1]].at)
  }
  if (path.length < 2) return []
  for (let i = 0; i < count; i++) {
    const at = (i / Math.max(1, count - 1)) * (path.length - 1)
    const k = Math.min(path.length - 2, Math.floor(at))
    const from = mixPoint(path[k], path[k + 1], at - k)
    const along = normalize(sub(path[k + 1], path[k]))
    // Straight up from the spine: across the body's line, in the middle plane
    let up: V3 = [0, along[2], -along[1]]
    if (up[1] < 0 || (Math.abs(up[1]) < 0.2 && up[2] > 0)) up = scale(up, -1)
    const spot = skin.cast([0, from[1], from[2]], up)
    if (spot) spots.push(spot)
  }
  return spots
}

function growSpines(print: Blueprint): void {
  const { spineCount, spineType, archetype } = print.anatomy
  if (archetype === 'crystalline') return
  print.finish((out, skin) => {
    const { coat } = print
    const spots = ridge(print, skin, spineCount * 2 + 1)
    for (const [i, spot] of spots.entries()) {
      const t = i / Math.max(1, spots.length - 1)
      // Tallest in the middle of the row, and every other one smaller
      const size = (0.06 + 0.12 * Math.sin(Math.PI * mix(0.12, 0.92, t))) * (i % 2 === 0 ? 1 : 0.62)
      const lean = normalize(addScaled(spot.n, [0, 0, -1], 0.75))
      const from = addScaled(spot.p, spot.n, -0.015)
      tube(out, {
        points: [
          from,
          addScaled(from, spot.n, size * 0.6),
          addScaled(addScaled(from, spot.n, size * 0.6), lean, size * 0.6),
        ],
        // Blades: long along the back, thin across it
        radius: (v) => [
          size * 0.1 * (1 - v) ** 0.7 + 0.0005,
          size * 0.36 * (1 - v) ** 0.8 + 0.0005,
        ],
        rings: 5,
        sides: 6,
        up: [0, 0, 1],
        chain: [{ bone: skin.pullAt(spot.p)[0]?.[0] ?? 0, from: 0 }],
        paint: (v) => ({
          color: mixColour(mixColour(coat.back, coat.accent, 0.5), coat.hornTip, v * 0.8),
          gloss: 0.35,
          grain: 0.3,
        }),
      })
    }
    if (spineType === 'tail') tailSpines(print, out)
  })
}

function tailSpines(print: Blueprint, out: Surface): void {
  const { coat, bones, rig } = print
  for (const tail of rig.tails) {
    for (const [i, bone] of tail.entries()) {
      const next = tail[i + 1]
      const p = bones[bone].at
      const q = next !== undefined ? bones[next].at : p
      for (const f of [0.2, 0.7]) {
        const at = next !== undefined ? mixPoint(p, q, f) : p
        const size = 0.1 * (1 - i / (tail.length + 1))
        tube(out, {
          points: [at, addScaled(at, [0, 1, -0.2], size), addScaled(at, [0, 1.3, -0.9], size)],
          radius: (v) => [size * 0.12 * (1 - v) + 0.0005, size * 0.4 * (1 - v) + 0.0005],
          rings: 4,
          sides: 6,
          up: [0, 0, 1],
          chain: [{ bone, from: 0 }],
          paint: (v) => ({ color: mixColour(coat.accent, coat.hornTip, v), gloss: 0.35 }),
        })
      }
    }
  }
}

/** Armour: keeled plates in the accent colour, in staggered rows over the back. */
function growPlates(print: Blueprint): void {
  const swims = print.anatomy.bodyPlan === 'swimmer'
  const rows = 12
  print.finish((out, skin) => {
    const { coat, bones, rig } = print
    const line: V3[] = []
    if (rig.wave) for (const b of rig.wave.bones) line.unshift(bones[b].at)
    else {
      for (let b = rig.chest; b > 0; b = bones[b].parent) line.unshift(bones[b].at)
      if (line.length === 1) line.unshift(add(line[0], [0, 0, -0.3]))
      if (rig.neck.length > 0) line.push(bones[rig.neck[0]].at)
    }
    const first = line[0]
    // Reach past the hips, to the end of the back
    if (!rig.wave) line.unshift(add(first, scale(normalize(sub(first, line[1])), 0.1)))
    for (let r = 0; r < rows; r++) {
      const t = (r + 0.4) / rows
      const at = t * (line.length - 1)
      const k = Math.min(line.length - 2, Math.floor(at))
      const from = mixPoint(line[k], line[k + 1], at - k)
      const along = normalize(sub(line[k + 1], line[k]))
      let up: V3 = normalize([0, along[2], -along[1]])
      if (up[1] < 0) up = scale(up, -1)
      const size = mix(0.55, 1, Math.sin(Math.PI * mix(0.15, 0.95, t))) * (swims ? 0.045 : 0.05)
      const across = r % 2 === 0 ? 5 : 4
      for (let i = 0; i < across; i++) {
        const a = (i - (across - 1) / 2) * 0.4
        const spot = skin.cast([0, from[1], from[2]], rotate(up, along, a))
        if (!spot) continue
        const back = normalize(
          addScaled(
            scale(along, -1),
            spot.n,
            (along[0] * spot.n[0] + along[1] * spot.n[1] + along[2] * spot.n[2]) * 1 + 0.16
          )
        )
        const wide = size * (1 - 0.1 * Math.abs(i - (across - 1) / 2))
        ball(
          out,
          addScaled(spot.p, spot.n, -0.002),
          [wide * 0.72, wide * 0.34, wide * 1.05],
          back,
          spot.n,
          skin.pullAt(spot.p),
          (_p, n) => ({
            color: scale(
              mixColour(coat.accent, coat.back, 0.1),
              0.8 + 0.35 * Math.max(0, n[0] * spot.n[0] + n[1] * spot.n[1] + n[2] * spot.n[2])
            ),
            gloss: 0.3,
            grain: 0.2,
          }),
          4
        )
      }
    }
  })
}

/** Long hair: a mane down the neck and shoulders and a ruff on the chest, in overlapping locks. */
function growMane(print: Blueprint): void {
  const { head } = print
  if (!head || print.rig.neck.length === 0) return
  const rand = print.roll('decor')
  for (let i = 0; i < 6; i++) rand()
  const full = mix(0.7, 1.2, rand())
  print.finish((out, skin) => {
    const { coat, bones } = print
    const path: V3[] = [inHead(head, 0, 0.1, 0.05), inHead(head, 0, 0, -0.35)]
    for (const b of [...print.rig.neck].reverse()) path.push(bones[b].at)
    path.push(bones[print.rig.chest].at)
    const rows = 13
    for (let r = 0; r < rows; r++) {
      const t = r / (rows - 1)
      const at = t * (path.length - 1)
      const k = Math.min(path.length - 2, Math.floor(at))
      const c = mixPoint(path[k], path[k + 1], at - k)
      const along = normalize(sub(path[k + 1], path[k]))
      let up: V3 = normalize([0, along[2], -along[1]])
      if (up[1] < 0 || (Math.abs(up[1]) < 0.3 && up[2] > 0)) up = scale(up, -1)
      const locks = 8
      for (let i = 0; i < locks; i++) {
        const a =
          ((i + (r % 2) * 0.5) / (locks - 0.5) - 0.5) * 2 * mix(0.75, 1.5, Math.sin(t * Math.PI))
        const spot = skin.cast([0, c[1], c[2]], rotate(up, along, a))
        if (!spot) continue
        const long = (0.12 + 0.08 * Math.sin(t * Math.PI)) * full * mix(0.8, 1.2, rand())
        // Locks lie back along the neck and hang down at the sides
        const lie = normalize(
          add(add(scale(along, 0.75), scale(spot.n, 0.12)), [0, -0.7 * Math.abs(Math.sin(a)), 0])
        )
        const from = addScaled(spot.p, spot.n, -0.012)
        const p1 = addScaled(addScaled(from, spot.n, long * 0.13), lie, long * 0.4)
        const p2 = addScaled(
          p1,
          normalize(addScaled(addScaled(lie, [0, -1, 0], 0.45), spot.n, -0.25)),
          long * 0.62
        )
        const shade = mix(0.75, 1.1, rand())
        tube(out, {
          points: [from, p1, p2],
          radius: (v) => {
            const w = long * 0.2 * Math.sin(Math.PI * Math.min(1, 0.4 + v * 0.6)) + 0.0005
            return [w, w * 0.34]
          },
          rings: 4,
          sides: 4,
          up: spot.n,
          chain: [{ bone: skin.pullAt(spot.p)[0]?.[0] ?? 0, from: 0 }],
          paint: (v) => ({
            color: scale(mixColour(coat.back, coat.points, 0.35 + 0.5 * v), shade),
            grain: 1,
          }),
        })
      }
    }
  })
}

/** Crystals breaking through the skin along the back and shoulders. */
function growCrystals(print: Blueprint): void {
  if (print.anatomy.bodyPlan === 'cluster' || print.anatomy.bodyPlan === 'floater') return
  const rand = print.roll('decor')
  for (let i = 0; i < 9; i++) rand()
  const spined = print.anatomy.spineCount > 0
  print.finish((out, skin) => {
    const chest = print.bones[print.rig.chest].at
    const hips = print.bones[Math.max(1, print.bones[print.rig.chest].parent)].at
    const count = spined ? 16 : 9
    for (let i = 0; i < count; i++) {
      const t = (i + rand() * 0.7) / count
      const from = mixPoint(chest, hips, t * 1.25 - 0.15)
      const a = (rand() - 0.5) * (spined ? 1.1 : 2)
      const spot = skin.cast(
        [0, from[1], from[2]],
        [Math.sin(a), Math.cos(a), (rand() - 0.5) * 0.4]
      )
      if (!spot) continue
      const size = mix(0.07, 0.2, rand() ** 1.5) * (1 - 0.4 * Math.abs(a)) * (spined ? 1.35 : 1)
      const lean = normalize(
        add(add(spot.n, [0, 0.35, -0.35]), [(rand() - 0.5) * 0.5, 0, (rand() - 0.5) * 0.5])
      )
      const bone = skin.pullAt(spot.p)
      crystal(
        out,
        addScaled(spot.p, spot.n, -0.2 * size),
        lean,
        { length: size, radius: size * mix(0.16, 0.26, rand()) },
        bone,
        print.coat.crystal,
        rand() * 6
      )
    }
  })
}

export const glowTint = hsl
