/**
 * Radiodonts, after Anomalocaris: the great hunters of the first seas, half a billion years ago.
 * A flat body lined with overlapping flaps that beat in a wave, a fan of a tail, eyes on stalks
 * and two jointed arms that curl under the mouth.
 */

import type { Blueprint } from '../blueprint'
import { mixColour } from '../head'
import { fin } from '../ornaments'
import { PLAIN_SHELL } from '../shell'
import { ball, sheet, tube } from '../surface'
import { add, mix, normalize, scale, smoothstep, type V3 } from '../vec'
import { readBuild } from '../vertebrate'
import { addOar, stroke } from './parts'

export function growRadiodont(print: Blueprint): void {
  const b = readBuild(print)
  const rand = print.roll('limbs')
  const { coat, anatomy } = print
  const { genes, bodyType } = anatomy
  const half = 0.62 * b.long ** 0.5
  const w = 0.2 * b.wide ** 0.4
  const h = 0.115 * b.tall ** 0.4
  print.step = 0.04
  print.gloss = 0.5
  print.grain = 0.35
  const chest = print.bone(0, [0, 0, 0.45 * half])
  print.rig.chest = chest
  const bones = [chest]
  for (const z of [0.1, -0.25, -0.6, -0.9])
    bones.push(print.bone(bones[bones.length - 1], [0, 0, z * half]))
  print.rig.wave = { bones: bones.slice(1), amount: 0.09, lengths: 0.7, upright: true }
  const stations: Array<[number, number, number]> = [
    [0.78, 0.74, 0.9],
    [0.42, 0.98, 1],
    [0, 1, 1],
    [-0.45, 0.74, 0.8],
    [-0.98, 0.3, 0.4],
  ]
  for (let i = 0; i < 4; i++) {
    const [za, wa, ha] = stations[i]
    const [zb, wb, hb] = stations[i + 1]
    print.add({
      a: [0, 0, za * half],
      b: [0, 0, zb * half],
      ra: [w * wa, h * ha],
      rb: [w * wb, h * hb],
      caps: [i === 0 ? 0.13 : 0.05, 0.05],
      k: 0.03,
      bone: bones[i],
      tag: 'trunk',
      flow: [0.9 - i * 0.3, 0.6 - i * 0.3],
    })
  }
  print.spine = [
    [0, 0, -half * 1.02],
    [0, 0, 0],
    [0, 0, half * 0.98],
  ]
  // A plated back in overlapping segments, and a shield over the head
  print.shells.push(
    {
      ...PLAIN_SHELL,
      from: 0,
      to: half * 1.42,
      cover: () => 1.25,
      thick: 0.012,
      band: (half * 1.42) / 12,
      lap: 0.02,
      fade: 0.5,
    },
    {
      ...PLAIN_SHELL,
      from: half * 1.44,
      to: half * 2.1,
      cover: (t) => 1.5 * Math.sqrt(Math.max(0, 1 - t ** 3)),
      thick: 0.022,
      dome: 0.02,
      rim: 0.012,
      fade: 0.1,
    }
  )
  const pale = mixColour(coat.belly, [0.9, 0.86, 0.8], 0.4)
  print.tint = (_p, n, paint) => ({
    ...paint,
    color: mixColour(paint.color, pale, smoothstep(0, -0.6, n[1])),
  })

  // Flaps down both sides: a wave runs back along them
  const flaps = 11
  const span = 0.32 * mix(0.85, 1.2, genes.limb)
  for (let i = 0; i < flaps; i++) {
    const t = i / (flaps - 1)
    const z = mix(0.5, -0.82, t) * half
    const size = span * (0.62 + 0.55 * Math.sin(Math.PI * mix(0.18, 0.92, t)))
    const chord = (1.32 * half) / flaps
    const at = mix(0.98, 0.42, t ** 1.8) * w
    const parent = bones[Math.min(4, Math.max(0, Math.round(t * 4)))]
    for (const side of [1, -1]) {
      const root: V3 = [side * at * 0.86, -h * 0.12, z]
      const inner = print.bone(parent, root)
      const outer = print.bone(inner, add(root, [side * size * 0.5, 0, -0.03]))
      addOar(
        print,
        [inner, outer],
        side,
        stroke({
          swing: [0, 0, 0.34],
          turn: [0.14, 0, 0],
          rate: 1.7,
          phase: -i * 0.62,
          lag: 0.7,
          grow: 1.1,
          idle: 0.65,
        })
      )
      print.finish((out) => {
        sheet(out, {
          rows: 9,
          columns: 7,
          at: (u, v) => {
            // A rounded blade: narrow where it leaves the body, broad, then blunt
            const wide =
              chord * (0.62 + 1.15 * Math.sin(Math.PI * Math.min(1, u * 0.86 + 0.02)) ** 0.8)
            const k = (v - 0.42) * wide
            return add(root, [
              side * (size * u + 0.02 * Math.sin(v * 3)),
              -0.1 * size * u * u + 0.018 * Math.cos(v * Math.PI) * u,
              k * -1 - 0.4 * size * u * u + (u > 0.85 ? (u - 0.85) * 0.5 * (v - 0.5) : 0),
            ])
          },
          pull: (u) => [
            [inner, 1 - smoothstep(0.3, 0.75, u)],
            [outer, smoothstep(0.3, 0.75, u)],
          ],
          paint: (u, v) => {
            const rib = 0.5 + 0.5 * Math.cos(v * 26)
            const base = mixColour(coat.body, coat.accent, smoothstep(0.25, 0.95, u))
            return {
              color: scale(mixColour(base, coat.points, 0.4 * u ** 4), 0.82 + 0.2 * rib),
              gloss: 0.5 + (genes.glow > 0 ? genes.glow * smoothstep(0.85, 1, u) * 1.4 : 0),
              pattern: 0.4,
              flow: 0.5 - t,
            }
          },
        })
      })
    }
  }

  // Tail fan
  const tailBone = bones[4]
  for (let i = 0; i < 3; i++) {
    for (const side of [1, -1]) {
      const root: V3 = [side * 0.03, 0.02 + i * 0.012, -half * (0.98 - 0.05 * i)]
      const spread = 0.35 + 0.32 * i
      const bone = print.bone(tailBone, root)
      addOar(print, [bone], side, stroke({ swing: [0, 0.05, 0.1], rate: 1, phase: i, idle: 1 }))
      print.finish((out) =>
        fin(print, out, {
          root: (v) => add(root, [side * 0.03 * v, 0, 0.03 * (1 - v)]),
          tip: (v) => {
            const a = spread + (v - 0.5) * 0.5
            const r = 0.36 * mix(0.85, 1.15, genes.tail) * (1 - 0.13 * i)
            return add(root, [side * Math.sin(a) * r, 0.13 + 0.07 * i, -Math.cos(a) * r])
          },
          rays: 3,
          pull: [[bone, 1]],
        })
      )
    }
  }

  // Great arms: chains of rings with spines beneath, curling in under the mouth
  const joints = 9
  const armLong = (bodyType === 'compact' ? 0.5 : 0.62) * mix(0.9, 1.15, genes.head)
  const spines = mix(0.05, 0.1, rand())
  for (const side of [1, -1]) {
    const points: V3[] = [[side * w * 0.34, -h * 0.3, half * 0.82]]
    let heading = 0.1
    for (let i = 0; i < joints; i++) {
      heading -= i < 2 ? 0.02 : 0.1 + 0.045 * i
      const last = points[points.length - 1]
      points.push([
        last[0] + side * (i < 3 ? 0.012 : -0.008),
        last[1] + (Math.sin(heading) * armLong) / joints,
        last[2] + (Math.cos(heading) * armLong) / joints,
      ])
    }
    const line: number[] = []
    let parent = chest
    for (let i = 0; i < joints; i++) {
      parent = print.bone(parent, points[i])
      line.push(parent)
    }
    addOar(
      print,
      line,
      side,
      stroke({
        swing: [0.055, 0, 0],
        hold: [0.02, 0, 0],
        rate: 0.8,
        phase: side * 0.7,
        lag: 0.25,
        idle: 1,
        grow: 1.3,
      })
    )
    print.finish((out) => {
      const chain = line.map((bone, i) => ({ bone, from: i / joints }))
      tube(out, {
        points,
        radius: (t) => {
          const k = t * joints
          const ring = 0.8 + 0.2 * Math.sin(Math.PI * (k % 1)) ** 0.5
          const r = 0.05 * mix(1.1, 0.3, t) * ring * (t > 0.985 ? 0.3 : 1)
          return [r, r * 1.12]
        },
        rings: 54,
        sides: 9,
        chain,
        paint: (t) => ({
          color: scale(
            mixColour(coat.accent, coat.points, 0.3 + 0.4 * t),
            0.62 + 0.4 * Math.sin(Math.PI * ((t * joints) % 1)) ** 0.5
          ),
          gloss: 0.55,
          pattern: 0.3,
        }),
      })
      for (let i = 1; i < joints; i++) {
        // Barbs point down into the curl
        const p = mix3(points[i], points[i + 1], 0.45)
        const d = normalize([0, points[i + 1][1] - points[i][1], points[i + 1][2] - points[i][2]])
        const down: V3 = [0, -d[2], d[1]]
        const long = spines * mix(1.3, 0.6, i / joints)
        for (const lean of [0.35, -0.35]) {
          tube(out, {
            points: [
              p,
              add(p, scale(add(down, [lean, 0, 0]), long * 0.7)),
              add(p, add(scale(add(down, [lean * 0.8, 0, 0]), long * 1.25), scale(d, long * 0.4))),
            ],
            radius: (t) => [0.011 * (1 - t) + 0.0006, 0.011 * (1 - t) + 0.0006],
            rings: 5,
            sides: 5,
            chain: [{ bone: line[i], from: 0 }],
            paint: (t) => ({ color: mixColour(coat.accent, coat.hornTip, t), gloss: 0.6 }),
          })
        }
      }
    })
  }

  // Stalked eyes with a dark honeycomb shine
  const eye = 0.05 * mix(0.85, 1.25, genes.eye)
  for (const side of [1, -1]) {
    const root: V3 = [side * w * 0.55, h * 0.45, half * 0.72]
    const top = add(root, [side * 0.12, 0.075, 0.03])
    const bone = print.bone(chest, root)
    addOar(
      print,
      [bone],
      side,
      stroke({ swing: [0.08, 0.12, 0], rate: 0.7, phase: side * 0.4, idle: 1 })
    )
    print.finish((out) => {
      tube(out, {
        points: [add(root, [-side * 0.03, -0.02, 0]), add(root, [side * 0.05, 0.03, 0.01]), top],
        radius: (t) => [mix(0.036, 0.026, t), mix(0.036, 0.026, t)],
        rings: 8,
        sides: 9,
        chain: [{ bone, from: 0 }],
        paint: () => ({ color: mixColour(coat.body, coat.accent, 0.4), gloss: 0.4, pattern: 0.4 }),
      })
      ball(
        out,
        top,
        [eye * 0.85, eye, eye * 1.1],
        [side * 0.3, 0.1, 1],
        [0, 1, 0],
        [[bone, 1]],
        (p, n) => {
          const cell = 0.5 + 0.5 * Math.sin(p[1] * 260) * Math.sin(p[2] * 260 + p[0] * 160)
          return {
            color: mixColour(
              coat.eye.pupil,
              coat.eye.iris,
              0.1 + 0.25 * cell + 0.3 * Math.max(0, n[1])
            ),
            gloss: 1,
          }
        },
        16
      )
    })
  }
  // The ring of plates that is its mouth
  print.finish((out) => {
    const c: V3 = [0, -h * 0.92, half * 0.66]
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2
      const big = i % 4 === 0
      const r = big ? 0.075 : 0.065
      ball(
        out,
        add(c, [Math.sin(a) * r, 0.006, Math.cos(a) * r]),
        [big ? 0.022 : 0.014, 0.012, 0.034],
        [Math.sin(a), 0, Math.cos(a)],
        [0, 1, 0],
        [[chest, 1]],
        () => ({ color: mixColour(coat.belly, coat.horn, 0.45), gloss: 0.5 }),
        4
      )
    }
    ball(
      out,
      add(c, [0, 0.012, 0]),
      [0.045, 0.01, 0.045],
      [0, 0, 1],
      [0, 1, 0],
      [[chest, 1]],
      () => ({ color: coat.mouth }),
      6
    )
  })
}

const mix3 = (a: V3, c: V3, t: number): V3 => [
  mix(a[0], c[0], t),
  mix(a[1], c[1], t),
  mix(a[2], c[2], t),
]
