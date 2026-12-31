/** Crabs: a wide shell on eight jointed legs, eyes on stalks and a pair of claws. */

import type { Blueprint } from '../blueprint'
import { mixColour } from '../head'
import { archLeg } from '../insect'
import { oval, PLAIN_SHELL } from '../shell'
import { ball, eyeball, tube } from '../surface'
import { add, mix, normalize, scale, smoothstep, type V3 } from '../vec'
import { readBuild } from '../vertebrate'
import { addOar, mirror, stroke } from './parts'

export function growCrab(print: Blueprint): void {
  const b = readBuild(print)
  const rand = print.roll('limbs')
  const { coat, anatomy } = print
  const { genes, bodyType } = anatomy
  const spider = bodyType === 'lanky'
  const w = (spider ? 0.24 : 0.36) * b.wide ** 0.5
  const h = (spider ? 0.16 : 0.13) * b.tall ** 0.5
  const long = (spider ? 0.27 : 0.25) * b.long ** 0.4
  const y = spider ? 0.46 : 0.26
  print.step = 0.034
  print.gloss = 0.5
  print.grain = 0.5
  const chest = print.bone(0, [0, y, 0])
  print.rig.chest = chest
  // Widest just behind the front edge, narrowing to the back
  print.add({
    a: [0, y, 0.12 * long],
    ra: [w, h * 0.82],
    caps: [long * 0.78, long * 0.78],
    k: 0.04,
    bone: chest,
    tag: 'trunk',
    flow: [0.6, 0.6],
  })
  print.add({
    a: [0, y + h * 0.18, -0.25 * long],
    ra: [w * 0.72, h * 0.8],
    caps: [long * 0.78, long * 0.78],
    k: 0.1,
    bone: chest,
    tag: 'trunk',
    flow: [0.3, 0.3],
  })
  print.add({
    a: [0, y - h * 0.3, 0.55 * long],
    ra: [w * 0.4, h * 0.5],
    caps: [long * 0.4, long * 0.4],
    k: 0.08,
    bone: chest,
    tag: 'trunk',
    flow: [0.8, 0.8],
  })
  print.spine = [
    [0, y, -long * 1.05],
    [0, y, long * 0.95],
  ]
  print.shells.push({
    ...PLAIN_SHELL,
    from: 0.02 * long,
    to: 1.95 * long,
    cover: oval(1.62, 0.2, 0.25),
    thick: 0.016,
    dome: 0.02,
    rim: 0.012,
    fade: 0.1,
  })
  const knobs = Array.from({ length: 9 }, () => [
    mix(0.05, 0.85, rand()) * w,
    mix(-0.75, 0.6, rand()) * long,
    mix(0.03, 0.06, rand()),
  ])
  for (const [x, z, r] of knobs) {
    // Lumps and bumps all over the shell
    print.add({
      a: [x, y + h * 0.62 * Math.sqrt(Math.max(0.1, 1 - (x / w) ** 2 - (z / long) ** 2 * 0.8)), z],
      ra: [r, r * 0.7],
      caps: [r, r],
      k: 0.05,
      bone: chest,
      tag: 'trunk',
      flow: [0.5, 0.5],
    })
  }
  print.tint = (_p, n, paint) => {
    const below = smoothstep(0.05, -0.4, n[1])
    return {
      ...paint,
      color: mixColour(paint.color, mixColour(coat.belly, [0.8, 0.72, 0.6], 0.5), below),
    }
  }

  // Four pairs of walking legs fanned out from the sides
  const reach = (spider ? 0.86 : 0.55) * mix(0.9, 1.15, genes.limb)
  for (let row = 0; row < 4; row++) {
    const turn = mix(0.72, -0.85, row / 3)
    const [c, s] = [Math.cos(turn), Math.sin(turn)]
    const root: V3 = [w * 0.7 * c ** 0.4, y - h * 0.3, s * long * 0.75]
    const size = reach * [0.94, 1.05, 1, 0.84][row]
    const at = (d: number, up: number): V3 => [root[0] + c * d * size, up, root[2] + s * d * size]
    archLeg(
      print,
      chest,
      [root, at(0.42, y + (spider ? 0.26 : 0.17)), at(0.86, 0.11), at(1, 0.012)],
      1.25 * b.heavy ** 0.5,
      row * 0.27,
      0.4 - row * 0.1
    )
  }

  // Claws: a thick arm, a swollen hand and two curved fingers, one side bigger than the other
  const size = mix(0.85, 1.2, genes.head) * (spider ? 0.85 : 1)
  const shoulder: V3 = [w * 0.72, y - h * 0.2, long * 0.62]
  const elbow: V3 = add(shoulder, [0.16 * size, 0.05, 0.13 * size])
  const wrist: V3 = add(elbow, [-0.05 * size, 0.0, 0.17 * size])
  const upper = print.pair(chest, shoulder)
  const lower = print.pair(upper, elbow)
  const hand = print.pair(lower, wrist)
  const flesh = (a: V3, c: V3, ra: number, rb: number, pair: [number, number], k = 0.025) =>
    print.add({
      a,
      b: c,
      ra: [ra, ra * 0.82],
      rb: [rb, rb * 0.82],
      k,
      bone: pair[0],
      twin: pair[1],
      tag: 'trunk',
      flow: [0.8, 0.9],
    })
  flesh(shoulder, elbow, 0.042 * size, 0.055 * size, upper, 0.05)
  flesh(elbow, wrist, 0.05 * size, 0.042 * size, lower)
  const palm = add(wrist, [-0.05 * size, 0.015, 0.16 * size])
  print.add({
    a: add(wrist, [0, 0, 0.03]),
    b: palm,
    ra: [0.06 * size, 0.07 * size],
    rb: [0.09 * size, 0.1 * size],
    k: 0.03,
    bone: hand[0],
    twin: hand[1],
    tag: 'trunk',
    flow: [0.95, 1],
  })
  for (const side of [0, 1] as const) {
    const m = side === 0 ? 1 : -1
    addOar(
      print,
      [upper[side], lower[side], hand[side]],
      m,
      stroke({ swing: [0.1, 0.1, 0], rate: 0.55, lag: 0.6, phase: side * 2.1, idle: 1, grow: 1.2 })
    )
    const thumb = print.bone(hand[side], mirror(add(palm, [0.02, 0.045 * size, 0.07 * size]), m))
    addOar(
      print,
      [thumb],
      m,
      stroke({ swing: [0.16, 0, 0], hold: [-0.12, 0, 0], rate: 0.8, phase: side * 2, idle: 1 })
    )
    print.finish((out) => {
      const finger = (from: V3, points: V3[], r: number, bone: number) =>
        tube(out, {
          points: [from, ...points].map((p) => mirror(add(palm, scale(p, size)), m)),
          radius: (t) => {
            const v = r * size * (1 - t) ** 0.6 + 0.0008
            return [v * 0.85, v]
          },
          rings: 14,
          sides: 9,
          chain: [{ bone, from: 0 }],
          paint: (t) => ({
            color: mixColour(coat.accent, coat.hornTip, smoothstep(0.45, 0.75, t)),
            gloss: 0.6,
            pattern: 0.3,
          }),
        })
      finger(
        [0.0, -0.035, 0.03],
        [
          [-0.01, -0.05, 0.13],
          [-0.03, -0.035, 0.22],
          [-0.055, 0.005, 0.29],
        ],
        0.056,
        hand[side]
      )
      finger(
        [0.0, 0.04, 0.03],
        [
          [-0.01, 0.075, 0.12],
          [-0.03, 0.07, 0.21],
          [-0.055, 0.025, 0.285],
        ],
        0.05,
        thumb
      )
      // Blunt teeth along the lower finger
      for (let i = 0; i < 4; i++) {
        const z = 0.1 + i * 0.045
        ball(
          out,
          mirror(add(palm, scale([-0.014 - i * 0.008, -0.004, z], size)), m),
          [0.012 * size, 0.014 * size, 0.012 * size],
          [0, 0, 1],
          [0, 1, 0],
          [[hand[side], 1]],
          () => ({ color: mixColour(coat.belly, [0.9, 0.85, 0.75], 0.6), gloss: 0.5 }),
          4
        )
      }
    })
  }

  // Eyes on stalks
  const eyes = 0.05 * mix(0.85, 1.2, genes.eye)
  const stalk = spider ? 0.1 : 0.13
  for (const side of [1, -1]) {
    const root: V3 = [side * w * 0.2, y + h * 0.3, long * 0.82]
    const top: V3 = add(root, [side * 0.035, stalk, 0.04])
    const bone = print.bone(chest, root)
    addOar(print, [bone], side, stroke({ swing: [0.09, 0, 0.1], rate: 0.7, phase: side, idle: 1 }))
    print.finish((out) => {
      tube(out, {
        points: [add(root, [0, -0.02, -0.02]), add(root, [side * 0.02, stalk * 0.5, 0.03]), top],
        radius: (t) => [mix(0.022, 0.026, t), mix(0.022, 0.026, t)],
        rings: 8,
        sides: 9,
        chain: [{ bone, from: 0 }],
        paint: (t) => ({ color: mixColour(coat.accent, coat.body, t), gloss: 0.4 }),
      })
      eyeball(
        out,
        {
          centre: top,
          radius: eyes,
          forward: normalize([side * 0.45, 0.15, 1]),
          up: [0, 1, 0],
          pupil: [0.62, 0.34],
          iris: 0.95,
        },
        coat.eye,
        [[bone, 1]]
      )
      ball(
        out,
        add(top, scale(normalize([side * 0.45 + 0.2, 0.6, 1]), eyes * 1.03)),
        [eyes * 0.14, eyes * 0.14, eyes * 0.04],
        [0, 0.4, 1],
        [0, 1, 0],
        [[bone, 1]],
        () => ({ color: [1.6, 1.6, 1.6], gloss: 1 }),
        4
      )
    })
  }
  // Mouthparts and short feelers
  print.finish((out) => {
    for (const side of [1, -1]) {
      for (const [x, z, l] of [
        [0.05, 0.93, 0.1],
        [0.1, 0.9, 0.08],
      ]) {
        const from: V3 = [side * x, y - h * 0.15, z * long]
        tube(out, {
          points: [
            from,
            add(from, [side * 0.01, -0.05, 0.03]),
            add(from, [side * -0.01, -l, 0.02]),
          ],
          radius: (t) => [0.016 * (1 - 0.6 * t), 0.012 * (1 - 0.6 * t)],
          rings: 5,
          sides: 6,
          chain: [{ bone: chest, from: 0 }],
          paint: () => ({ color: coat.belly, gloss: 0.4 }),
        })
      }
    }
  })
}
