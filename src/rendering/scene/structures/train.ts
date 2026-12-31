import { disposeMaterial } from '@core/utils'
import { Kit, PAINT, type SurfaceKind } from '@rendering/world/kit'
import type { LampSpot } from '@rendering/world/lamps'
import { buildSign } from '@rendering/world/sign'
import { movingSurfaceMaterial } from '@rendering/world/surface-material'
import { type Train, VEHICLES } from '@systems/track'
import * as THREE from 'three'
import { Smoke } from './train-smoke'

/** Half the track gauge: the middle of each wheel's tread. */
const WHEEL_AT = 0.72
/** The crank pins sit this far out from the middle of the driving wheels. */
const CRANK = 0.2
const TAIL_LAMP = 0xff4a38

// Every vehicle is built with -Z forward and y = 0 at the rail heads.

/** A pair of spoked wheels on an axle, one metre in radius so any size can be made from it. */
function wheelset(): THREE.BufferGeometry {
  const kit = new Kit()
  const across: [number, number, number] = [0, 0, -Math.PI / 2]
  for (const side of [-1, 1]) {
    // Tyre: a dark rim with a bright tread, and the flange inside the rail
    const ring = (profile: Array<[r: number, y: number]>, hex: number, surface: SurfaceKind) =>
      kit.shape(
        new THREE.LatheGeometry(
          profile.map(([r, y]) => new THREE.Vector2(r, y)),
          28
        ),
        { at: [side * WHEEL_AT, 0, 0], turn: [0, side < 0 ? Math.PI : 0, -Math.PI / 2] },
        hex,
        surface
      )
    ring(
      [
        [1, 0.05],
        [0.85, 0.06],
        [0.85, -0.09],
        [1.09, -0.09],
        [1.09, -0.06],
      ],
      PAINT.iron,
      'paint'
    )
    ring(
      [
        [1.09, -0.06],
        [1, -0.05],
        [1, 0.05],
      ],
      PAINT.steel,
      'metal'
    )
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2
      kit.box(
        [0.045, 0.72, 0.12],
        {
          at: [side * WHEEL_AT, Math.cos(a) * 0.5, Math.sin(a) * 0.5],
          turn: [a, 0, 0],
        },
        PAINT.red
      )
    }
    kit.shape(
      new THREE.CylinderGeometry(0.24, 0.24, 0.13, 12),
      { at: [side * WHEEL_AT, 0, 0], turn: across },
      PAINT.red
    )
  }
  kit.shape(
    new THREE.CylinderGeometry(0.12, 0.12, WHEEL_AT * 2, 8),
    { at: [0, 0, 0], turn: across },
    PAINT.iron,
    'metal'
  )
  return kit.geometry()
}

/** A gently arched roof of boards, `half` metres to each side, its edges at height `y`. */
function archedRoof(kit: Kit, half: number, length: number, y: number, z: number, hex: number) {
  const radius = 2.1
  const reach = Math.asin(half / radius)
  const low = Math.cos(reach) * radius
  const steps = 10
  const edge = (r: number, i: number) => {
    const a = -reach + (2 * reach * i) / steps
    return new THREE.Vector2(Math.sin(a) * r, Math.cos(a) * r - low)
  }
  const points = [
    ...Array.from({ length: steps + 1 }, (_, i) => edge(radius, i)),
    ...Array.from({ length: steps + 1 }, (_, i) => edge(radius - 0.06, steps - i)),
  ]
  kit.shape(
    new THREE.ExtrudeGeometry(new THREE.Shape(points), { depth: length, bevelEnabled: false }),
    { at: [0, y, z - length / 2] },
    hex,
    'planks'
  )
}

/** Cream lining round a painted panel that faces sideways. */
function lining(kit: Kit, x: number, y: number, z: number, high: number, long: number) {
  const t = 0.025
  for (const s of [-1, 1]) {
    kit.box([0.012, t, long], { at: [x, y + (s * high) / 2, z] }, PAINT.cream)
    kit.box([0.012, high, t], { at: [x, y, z + (s * long) / 2] }, PAINT.cream)
  }
}

function buffers(kit: Kit, z: number, y = 0.72) {
  const out = Math.sign(z)
  for (const x of [-0.52, 0.52]) {
    const turn: [number, number, number] = [Math.PI / 2, 0, 0]
    kit.shape(
      new THREE.CylinderGeometry(0.05, 0.05, 0.2, 8),
      { at: [x, y, z + out * 0.1], turn },
      PAINT.iron,
      'metal'
    )
    kit.shape(
      new THREE.CylinderGeometry(0.12, 0.12, 0.035, 14),
      { at: [x, y, z + out * 0.2], turn },
      PAINT.steel,
      'metal'
    )
  }
  kit.box([0.09, 0.07, 0.3], { at: [0, y - 0.04, z + out * 0.14] }, PAINT.iron, 'metal')
}

/** A little green tank engine with a brass dome, a wooden cab and logs for the fire. */
function buildEngine(): Kit {
  const kit = new Kit()
  const lying: [number, number, number] = [Math.PI / 2, 0, 0]
  const drum = (r: number, long: number, y: number, z: number, hex: number, metal = false) =>
    kit.shape(
      new THREE.CylinderGeometry(r, r, long, 28),
      { at: [0, y, z], turn: lying },
      hex,
      metal ? 'metal' : 'paint'
    )

  // Frames, running plate and buffer beams
  kit.box([1.16, 0.34, 3], { at: [0, 0.66, 0] }, PAINT.iron)
  kit.box([1.62, 0.07, 3.34], { at: [0, 0.89, 0] }, PAINT.iron)
  for (const x of [-0.8, 0.8]) kit.box([0.04, 0.12, 3.34], { at: [x, 0.85, 0] }, PAINT.red)
  for (const z of [-1.66, 1.66]) kit.box([1.8, 0.3, 0.1], { at: [0, 0.76, z] }, PAINT.red)
  buffers(kit, -1.71, 0.76)
  buffers(kit, 1.71, 0.76)
  // A wooden guard low in front, to nudge a daydreaming creature aside
  for (let i = -4; i <= 4; i++) {
    const x = i * 0.18
    const reach = 0.46 - Math.abs(i) * 0.07
    kit.group({ at: [x, 0.6, -1.7] }, () => {
      const long = Math.hypot(0.46, reach)
      kit.box(
        [0.07, long, 0.05],
        { at: [0, -0.23, -reach / 2], turn: [Math.atan2(reach, 0.46), 0, 0] },
        PAINT.oak,
        'planks'
      )
    })
  }
  for (const side of [-1, 1]) {
    kit.box(
      [0.82, 0.07, 0.07],
      { at: [side * 0.37, 0.13, -1.99], turn: [0, side * -0.36, 0] },
      PAINT.darkOak,
      'planks'
    )
  }

  // Boiler, smokebox and its door
  const y = 1.46
  drum(0.47, 1.7, y, -0.35, PAINT.green)
  for (const z of [-1.0, -0.42, 0.16]) drum(0.482, 0.045, y, z, PAINT.brass, true)
  drum(0.5, 0.46, y, -1.3, PAINT.iron)
  kit.shape(
    new THREE.LatheGeometry(
      [
        [0.5, 0],
        [0.46, 0.03],
        [0.4, 0.035],
        [0.38, 0.07],
        [0.2, 0.12],
        [0.001, 0.13],
      ].map(([r, h]) => new THREE.Vector2(r, h)),
      28
    ),
    { at: [0, y, -1.53], turn: [-Math.PI / 2, 0, 0] },
    PAINT.iron
  )
  kit.box([0.3, 0.035, 0.03], { at: [0, y, -1.68] }, PAINT.brass, 'metal')
  kit.box([0.035, 0.3, 0.03], { at: [0, y, -1.7] }, PAINT.brass, 'metal')
  kit.box([0.62, 0.5, 0.42], { at: [0, 1.05, -1.3] }, PAINT.iron)

  // Chimney, dome, bell and lamp
  kit.turned(
    [
      [0.24, 0],
      [0.15, 0.1],
      [0.14, 0.46],
      [0.17, 0.5],
    ],
    [0, y + 0.44, -1.3],
    PAINT.iron,
    'paint',
    18
  )
  kit.turned(
    [
      [0.15, 0],
      [0.23, 0.05],
      [0.24, 0.13],
      [0.17, 0.14],
      [0.16, 0],
    ],
    [0, y + 0.92, -1.3],
    PAINT.brass,
    'metal',
    18
  )
  kit.turned(
    [
      [0.27, 0],
      [0.22, 0.04],
      [0.2, 0.09],
      // A round cap on straight sides
      ...Array.from({ length: 9 }, (_, i): [number, number] => {
        const a = (i / 8) * (Math.PI / 2)
        return [Math.max(0.001, Math.cos(a) * 0.195), 0.2 + Math.sin(a) * 0.15]
      }),
    ],
    [0, y + 0.42, -0.3],
    PAINT.brass,
    'metal',
    28
  )
  for (const x of [-0.13, 0.13]) {
    kit.box([0.03, 0.3, 0.05], { at: [x, y + 0.58, -0.78] }, PAINT.iron, 'metal')
  }
  kit.turned(
    [
      [0.1, 0],
      [0.075, 0.05],
      [0.06, 0.14],
      [0.001, 0.17],
    ],
    [0, y + 0.53, -0.78],
    PAINT.brass,
    'metal',
    14
  )
  kit.box([0.3, 0.28, 0.24], { at: [0, y + 0.62, -1.62] }, PAINT.green)
  kit.box([0.12, 0.2, 0.3], { at: [0, y + 0.46, -1.52] }, PAINT.iron)
  kit.shape(
    new THREE.CylinderGeometry(0.14, 0.14, 0.05, 18),
    { at: [0, y + 0.62, -1.75], turn: lying },
    PAINT.brass,
    'metal'
  )
  kit.shape(
    new THREE.CylinderGeometry(0.115, 0.115, 0.06, 18),
    { at: [0, y + 0.62, -1.76], turn: lying },
    PAINT.lamp,
    'lamp'
  )
  kit.light([0, 2.12, -2.35], 17, PAINT.lamp, false, 7)

  // Side tanks with a cream line, a brass handrail along the boiler
  for (const side of [-1, 1]) {
    kit.box([0.3, 0.62, 1.22], { at: [side * 0.64, 1.24, -0.28] }, PAINT.green)
    lining(kit, side * 0.794, 1.24, -0.28, 0.48, 1.08)
    kit.shape(
      new THREE.CylinderGeometry(0.018, 0.018, 1.9, 6),
      { at: [side * 0.5, y + 0.28, -0.6], turn: lying },
      PAINT.brass,
      'metal'
    )
    // Steam cylinders, low at the front
    kit.shape(
      new THREE.CylinderGeometry(0.19, 0.19, 0.5, 18),
      { at: [side * 0.86, 0.5, -1.32], turn: lying },
      PAINT.green
    )
    for (const z of [-1.58, -1.06]) {
      kit.shape(
        new THREE.CylinderGeometry(0.2, 0.2, 0.04, 18),
        { at: [side * 0.86, 0.5, z], turn: lying },
        PAINT.brass,
        'metal'
      )
    }
    // Cab side: a low panel, a step and two posts
    kit.box([0.06, 0.74, 1.02], { at: [side * 0.8, 1.29, 0.92] }, PAINT.green)
    lining(kit, side * 0.834, 1.29, 0.92, 0.58, 0.86)
    kit.box([0.1, 0.05, 1.1], { at: [side * 0.8, 1.68, 0.92] }, PAINT.oak, 'planks')
    kit.box([0.22, 0.04, 0.36], { at: [side * 0.88, 0.42, 1.2] }, PAINT.oak, 'planks')
    kit.box([0.03, 0.45, 0.3], { at: [side * 0.8, 0.64, 1.2] }, PAINT.iron)
    for (const z of [0.45, 1.4]) {
      kit.box([0.065, 1.1, 0.065], { at: [side * 0.8, 2.18, z] }, PAINT.darkOak, 'planks')
    }
  }
  // The cab is open in front, so whoever rides there sees the line over the boiler. Below that,
  // the back of the firebox with its gauges and levers
  kit.box([1.56, 0.86, 0.06], { at: [0, 1.36, 0.45] }, PAINT.green)
  kit.box([1.62, 0.06, 0.12], { at: [0, 1.8, 0.45] }, PAINT.oak, 'planks')
  kit.box([0.5, 0.06, 0.4], { at: [-0.4, 1.3, 1.28] }, PAINT.paleOak, 'planks')
  for (const [x, r] of [
    [-0.34, 0.09],
    [-0.1, 0.11],
    [0.14, 0.09],
  ]) {
    kit.shape(
      new THREE.CylinderGeometry(r, r, 0.06, 18),
      { at: [x, 1.6, 0.51], turn: lying },
      PAINT.brass,
      'metal'
    )
    kit.shape(
      new THREE.CylinderGeometry(r * 0.78, r * 0.78, 0.065, 18),
      { at: [x, 1.6, 0.512], turn: lying },
      PAINT.cream
    )
    kit.box([0.012, r * 0.7, 0.07], { at: [x, 1.62, 0.515], turn: [0, 0, x * 4] }, PAINT.red)
  }
  kit.box(
    [0.035, 0.4, 0.035],
    { at: [0.44, 1.7, 0.6], turn: [0.35, 0, 0.15] },
    PAINT.steel,
    'metal'
  )
  kit.shape(new THREE.SphereGeometry(0.045, 10, 8), { at: [0.41, 1.89, 0.67] }, PAINT.red)
  archedRoof(kit, 1.0, 1.5, 2.7, 0.95, PAINT.redShingle)
  for (const z of [0.3, 1.6])
    kit.box([1.9, 0.09, 0.07], { at: [0, 2.7, z] }, PAINT.darkOak, 'planks')
  kit.turned(
    [
      [0.045, 0],
      [0.02, 0.03],
      [0.02, 0.1],
      [0.05, 0.12],
      [0.05, 0.15],
      [0.035, 0.16],
      [0.035, 0.26],
      [0.02, 0.29],
      [0.001, 0.3],
    ],
    [-0.24, y + 0.38, 0.22],
    PAINT.brass,
    'metal',
    16
  )

  // Logs in the bunker
  kit.box([1.56, 0.62, 0.06], { at: [0, 1.22, 1.58] }, PAINT.green)
  const log = (x: number, up: number, z: number, r: number, i: number) =>
    kit.shape(
      new THREE.CylinderGeometry(r, r, 1.36, 9),
      { at: [x, up, z], turn: [i * 0.7, 0, Math.PI / 2] },
      i % 2 ? 0x6e5238 : 0x7d6145,
      'bark',
      [r * 6.28, 1.36]
    )
  log(0, 1.03, 1.42, 0.1, 0)
  log(0.03, 1.03, 1.23, 0.09, 1)
  log(-0.02, 1.19, 1.33, 0.1, 2)
  log(0.02, 1.35, 1.44, 0.09, 3)
  log(0, 1.53, 1.44, 0.09, 4)
  return kit
}

/** An open-sided coach: two benches, a striped awning edge and an arched roof to match the halts. */
function buildCoach(): Kit {
  const kit = new Kit()
  const long = 2.86
  const end = long / 2
  kit.box([1.1, 0.2, long - 0.1], { at: [0, 0.62, 0] }, PAINT.darkOak, 'planks')
  kit.box([1.86, 0.07, long], { at: [0, 0.76, 0] }, PAINT.oak, 'planks', { grain: 'x' })
  buffers(kit, -end)
  buffers(kit, end)
  for (const side of [-1, 1]) {
    kit.box([0.05, 0.16, long], { at: [side * 0.92, 0.72, 0] }, PAINT.green)
    kit.box([0.24, 0.04, 1.9], { at: [side * 0.98, 0.4, 0] }, PAINT.oak, 'planks')
    for (const z of [-0.8, 0.8]) {
      kit.box([0.04, 0.34, 0.06], { at: [side * 0.92, 0.56, z] }, PAINT.iron, 'metal')
    }
    // Low doorless sides with a gap to step in
    for (const z of [-0.98, 0.98]) {
      kit.box([0.05, 0.5, 0.84], { at: [side * 0.9, 1.05, z] }, PAINT.green)
      lining(kit, side * 0.93, 1.05, z, 0.36, 0.7)
      kit.box([0.1, 0.05, 0.9], { at: [side * 0.9, 1.32, z] }, PAINT.oak, 'planks')
    }
    for (const z of [-end + 0.05, -0.52, 0.52, end - 0.05]) {
      kit.box([0.075, 1.84, 0.075], { at: [side * 0.9, 1.72, z] }, PAINT.darkOak, 'planks')
    }
    kit.box([0.09, 0.1, long], { at: [side * 0.9, 2.6, 0] }, PAINT.darkOak, 'planks')
    // The Food Store's awning again, along the edge of the roof
    kit.box([0.02, 0.12, long + 0.16], { at: [side * 1.05, 2.58, 0] }, PAINT.red, 'stripes', {
      grain: 'z',
    })
    for (const z of [-0.45, 0.45]) {
      kit.post(0.018, 1.2, [side * 0.96, 1.32, z], PAINT.brass, 'metal', 6)
    }
  }
  for (const z of [-end + 0.05, end - 0.05]) {
    kit.box([1.76, 0.5, 0.05], { at: [0, 1.05, z] }, PAINT.green)
    kit.box([1.8, 0.05, 0.1], { at: [0, 1.32, z] }, PAINT.oak, 'planks')
    kit.box([1.8, 0.1, 0.08], { at: [0, 2.62, z] }, PAINT.darkOak, 'planks')
  }
  for (const z of [-0.62, 0.72]) {
    for (const dz of [-0.13, 0.05]) {
      kit.box([1.6, 0.05, 0.16], { at: [0, 1.2, z + dz] }, PAINT.paleOak, 'planks')
    }
    for (const h of [1.42, 1.6]) {
      kit.box(
        [1.6, 0.13, 0.04],
        { at: [0, h, z + 0.2 + (h - 1.42) * 0.2], turn: [0.2, 0, 0] },
        PAINT.paleOak,
        'planks'
      )
    }
    for (const x of [-0.72, 0.72]) {
      kit.box([0.06, 0.4, 0.34], { at: [x, 0.98, z] }, PAINT.iron, 'metal')
      kit.box(
        [0.05, 0.6, 0.05],
        { at: [x, 1.42, z + 0.24], turn: [0.2, 0, 0] },
        PAINT.iron,
        'metal'
      )
    }
  }
  archedRoof(kit, 1.08, long + 0.2, 2.64, 0, PAINT.redShingle)
  kit.lantern([0, 2.6, 0.1], 0.75, 8)
  return kit
}

/** The last wagon carries what a creature park needs: a crate, feed, water and fruit. */
function buildWagon(): Kit {
  const kit = new Kit()
  const long = 2.6
  const end = long / 2
  kit.box([1.1, 0.2, long - 0.1], { at: [0, 0.62, 0] }, PAINT.darkOak, 'planks')
  kit.box([1.8, 0.07, long], { at: [0, 0.76, 0] }, PAINT.oak, 'planks', { grain: 'x' })
  buffers(kit, -end)
  buffers(kit, end)
  for (const h of [0.9, 1.08]) {
    for (const side of [-1, 1]) {
      kit.box([0.05, 0.15, long], { at: [side * 0.88, h, 0] }, PAINT.green)
      kit.box([1.76, 0.15, 0.05], { at: [0, h, side * (end - 0.03)] }, PAINT.green)
    }
  }
  for (const side of [-1, 1]) {
    for (const z of [-end + 0.1, 0, end - 0.1]) {
      kit.box([0.06, 0.46, 0.09], { at: [side * 0.92, 0.97, z] }, PAINT.iron, 'metal')
    }
  }
  // A travelling crate, slatted so its passenger can look out
  const [w, h, d] = [1.2, 1.0, 1.05]
  kit.group({ at: [0, 0.8, -0.62] }, () => {
    kit.box([w, 0.06, d], { at: [0, 0.05, 0] }, PAINT.darkOak, 'planks')
    kit.box([w + 0.06, 0.06, d + 0.06], { at: [0, h, 0] }, PAINT.oak, 'planks')
    for (const x of [-w / 2, w / 2]) {
      for (const z of [-d / 2, d / 2]) {
        kit.box([0.09, h, 0.09], { at: [x, h / 2, z] }, PAINT.darkOak, 'planks')
      }
      for (let i = 0; i < 4; i++) {
        kit.box([0.035, 0.13, d], { at: [x, 0.17 + i * 0.23, 0] }, PAINT.oak, 'planks')
      }
    }
    for (const z of [-d / 2, d / 2]) {
      for (let i = 0; i < 4; i++) {
        kit.box([w, 0.13, 0.035], { at: [0, 0.17 + i * 0.23, z] }, PAINT.oak, 'planks')
      }
    }
    // Straw to lie on
    kit.box([w - 0.1, 0.12, d - 0.1], { at: [0, 0.12, 0] }, 0xc9a557, 'bark')
  })
  kit.barrel([-0.45, 0.8, 0.45])
  kit.barrel([-0.42, 0.8, 0.98], PAINT.darkOak)
  kit.crate({ at: [0.4, 0.8, 0.42] }, Array(12).fill(0xb63a2c))
  kit.crate({ at: [0.4, 0.8, 0.95], turn: [0, 0.06, 0] }, Array(8).fill(0x7f9a3c))
  // Tail lamp
  kit.box([0.14, 0.2, 0.1], { at: [0.6, 1.24, end + 0.03] }, PAINT.iron)
  kit.shape(
    new THREE.CylinderGeometry(0.055, 0.055, 0.04, 12),
    { at: [0.6, 1.24, end + 0.09], turn: [Math.PI / 2, 0, 0] },
    TAIL_LAMP,
    'lamp'
  )
  kit.light([0.6, 1.24, end + 0.3], 5, TAIL_LAMP, false, 3)
  return kit
}

/** One side's rods: the bar that joins the driving wheels, moving in a circle with the cranks. */
function buildRod(wheelbase: number): Kit {
  const kit = new Kit()
  kit.box([0.04, 0.09, wheelbase], { at: [0, 0, 0] }, PAINT.steel, 'metal')
  for (const z of [-wheelbase / 2, wheelbase / 2]) {
    kit.shape(
      new THREE.CylinderGeometry(0.075, 0.075, 0.08, 12),
      { at: [0, 0, z], turn: [0, 0, Math.PI / 2] },
      PAINT.brass,
      'metal'
    )
  }
  return kit
}

export interface TrainModel {
  group: THREE.Group
  /** Lights that travel with the train: the same objects each time, moved by `update`. */
  lamps: LampSpot[]
  /** Stand where `train` stands now. */
  update: (train: Train, dt: number) => void
  dispose: () => void
}

/**
 * The park train: an engine, two open coaches and a wagon, in the paint and timber of the halts.
 * Every wheel is one draw, both coaches another, so the whole train is about ten.
 */
export function buildTrain(): TrainModel {
  const group = new THREE.Group()
  group.name = 'Train'
  const material = movingSurfaceMaterial()
  const mesh = (geometry: THREE.BufferGeometry, count: number, name: string) => {
    const made = new THREE.InstancedMesh(geometry, material, count)
    made.name = name
    made.castShadow = true
    made.receiveShadow = true
    // Instances roam the whole park, so their first bounds would be wrong
    made.frustumCulled = false
    group.add(made)
    return made
  }

  const kits = { engine: buildEngine(), coach: buildCoach(), wagon: buildWagon() }
  const bodies = {
    engine: mesh(kits.engine.geometry(), 1, 'TrainEngine'),
    coach: mesh(kits.coach.geometry(), 2, 'TrainCoaches'),
    wagon: mesh(kits.wagon.geometry(), 1, 'TrainWagon'),
  }
  const wheels = mesh(wheelset(), VEHICLES.length * 2, 'TrainWheels')
  const engine = VEHICLES[0]
  const rods = mesh(buildRod(engine.wheelbase).geometry(), 2, 'TrainRods')

  // The park's name on both sides of both coaches, painted like the station boards
  const first = buildSign('PROCEDURAL PARK', 1.9, 0.24, {
    back: '#24402f',
    ink: '#f4ecd0',
    edge: '#c79b4b',
  })
  const boards = VEHICLES.flatMap((v, i) =>
    v.kind !== 'coach'
      ? []
      : [-1, 1].map((side) => {
          const board = first.clone()
          group.add(board)
          const local = new THREE.Matrix4()
            .makeRotationY((side * Math.PI) / 2)
            .setPosition(side * 1.07, 2.56, 0)
          board.matrixAutoUpdate = false
          return { board, vehicle: i, local }
        })
  )

  const smoke = new Smoke()
  group.add(smoke.points)

  // Lamps in each vehicle's own space, and the same ones out in the park
  const hung = VEHICLES.flatMap((v, i) => kits[v.kind].lamps.map((lamp) => ({ lamp, vehicle: i })))
  const lamps = hung.map(({ lamp }) => ({ ...lamp }))

  const at = VEHICLES.map(() => new THREE.Matrix4())
  const spin = new THREE.Matrix4()
  const size = new THREE.Matrix4()
  const part = new THREE.Matrix4()
  const spot = new THREE.Vector3()

  const update = (train: Train, dt: number) => {
    const nth = { engine: 0, coach: 0, wagon: 0 }
    VEHICLES.forEach((v, i) => {
      train.place(v, at[i])
      bodies[v.kind].setMatrixAt(nth[v.kind]++, at[i])
      const turned = -train.travelled / v.wheelRadius
      for (const end of [0, 1]) {
        // Only the engine's wheels are joined by rods, so only they have to agree
        spin.makeRotationX(turned + (v.kind === 'engine' ? 0 : end + i))
        size.makeScale(1, v.wheelRadius, v.wheelRadius)
        part.makeTranslation(0, v.wheelRadius, (end - 0.5) * v.wheelbase)
        wheels.setMatrixAt(i * 2 + end, part.premultiply(at[i]).multiply(spin).multiply(size))
      }
      if (i > 0) return
      ;[-1, 1].forEach((side, n) => {
        // The two sides are a quarter turn apart, as on a real engine
        const a = turned + (n * Math.PI) / 2
        part.makeTranslation(
          side * (WHEEL_AT + 0.12),
          v.wheelRadius + Math.cos(a) * CRANK,
          Math.sin(a) * CRANK
        )
        rods.setMatrixAt(n, part.premultiply(at[0]))
      })
    })
    for (const made of [...Object.values(bodies), wheels, rods]) {
      made.instanceMatrix.needsUpdate = true
    }
    for (const { board, vehicle, local } of boards) {
      board.matrix.multiplyMatrices(at[vehicle], local)
      board.matrixWorldNeedsUpdate = true
    }
    hung.forEach(({ lamp, vehicle }, i) => {
      spot.set(lamp.x, lamp.y, lamp.z).applyMatrix4(at[vehicle])
      Object.assign(lamps[i], { x: spot.x, y: spot.y, z: spot.z })
    })
    spot.set(0, 2.55, -1.3).applyMatrix4(at[0])
    smoke.update(dt, spot, train.getSpeed())
  }

  const dispose = () => {
    group.removeFromParent()
    for (const made of [...Object.values(bodies), wheels, rods]) {
      made.geometry.dispose()
      made.dispose()
    }
    if (first instanceof THREE.Mesh) {
      first.geometry.dispose()
      disposeMaterial(first.material)
    }
    smoke.dispose()
  }
  return { group, lamps, update, dispose }
}
