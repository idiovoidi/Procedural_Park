import { disposeMaterial } from '@core/utils'
import { Kit, PAINT } from '@rendering/world/kit'
import type { LampSpot } from '@rendering/world/lamps'
import { MeshBuilder, Surface } from '@rendering/world/mesh-builder'
import { buildSign } from '@rendering/world/sign'
import { surfaceMaterial } from '@rendering/world/surface-material'
import { STATION_SIDE_OFFSET, type StationDef, stationYaw } from '@systems/track/track-path'
import * as THREE from 'three'
import { setDown } from './structure'

const GAUGE_HALF = 0.72
const SLEEPER_SPACING = 0.78
const PILLAR_SPACING = 7
const PLATFORM = { length: 14, width: 3.4, top: 0.3 }

const UP = new THREE.Vector3(0, 1, 0)

interface Frame {
  point: THREE.Vector3
  right: THREE.Vector3
  up: THREE.Vector3
  back: THREE.Vector3
}

function frameAt(curve: THREE.Curve<THREE.Vector3>, t: number): Frame {
  const point = curve.getPointAt(t)
  const tangent = curve.getTangentAt(t)
  const right = new THREE.Vector3().crossVectors(tangent, UP).normalize()
  const up = new THREE.Vector3().crossVectors(right, tangent).normalize()
  return { point, right, up, back: tangent.clone().negate() }
}

/**
 * Sweeps a 2D outline (x sideways, y up, metres from the centre line) round the loop. Each edge of
 * the outline has its own corners, so its faces stay crisp.
 */
function sweep(
  mesh: MeshBuilder,
  frames: Frame[],
  outline: ReadonlyArray<readonly [number, number]>,
  side: number,
  color: THREE.Color,
  surface: number,
  closed: boolean
): void {
  const edges = closed ? outline.length : outline.length - 1
  for (let e = 0; e < edges; e++) {
    const a = outline[e]
    const b = outline[(e + 1) % outline.length]
    const nx = -(b[1] - a[1])
    const ny = b[0] - a[0]
    const l = Math.hypot(nx, ny) || 1
    const rows = [...frames, frames[0]].map((f, i) => {
      const normal = f.right
        .clone()
        .multiplyScalar(nx / l)
        .addScaledVector(f.up, ny / l)
      return [a, b].map(([x, y]) => {
        const p = f.point
          .clone()
          .addScaledVector(f.right, x + side)
          .addScaledVector(f.up, y)
        return mesh.corner(
          [p.x, p.y, p.z],
          [normal.x, normal.y, normal.z],
          [i * 0.6, x + y],
          color,
          surface
        )
      })
    })
    for (let i = 0; i < rows.length - 1; i++) {
      mesh.tri(rows[i][0], rows[i][1], rows[i + 1][0])
      mesh.tri(rows[i][1], rows[i + 1][1], rows[i + 1][0])
    }
  }
}

/** A country halt: boarded platform on a stone base, a pitched shelter, benches, lamps and a name. */
function buildStation(curve: THREE.Curve<THREE.Vector3>, station: StationDef) {
  const frame = frameAt(curve, station.t)
  const { length, width, top } = PLATFORM
  const kit = new Kit()
  const deep = 3
  kit.box(
    [width - 0.1, deep, length - 0.1],
    { at: [0, top - 0.1 - deep / 2, 0] },
    PAINT.stone,
    'masonry'
  )
  kit.box([width, 0.12, length], { at: [0, top - 0.06, 0] }, PAINT.paleOak, 'planks', {
    grain: 'z',
  })
  // A pale line along the edge by the rails (the platform is on the rider's right)
  kit.box([0.22, 0.02, length - 0.1], { at: [-width / 2 + 0.18, top + 0.008, 0] }, PAINT.cream)
  // Ramps at both ends
  for (const end of [-1, 1]) {
    kit.box(
      [width - 0.4, 0.14, 2],
      { at: [0, top - 0.32, end * (length / 2 + 0.88)], turn: [end * 0.3, 0, 0] },
      PAINT.paleOak,
      'planks',
      { grain: 'x' }
    )
  }

  // Shelter: four posts with braces, a shingled roof along the platform
  const span = 6.4
  const eaves = top + 2.75
  for (const z of [-span / 2 + 0.2, span / 2 - 0.2]) {
    for (const x of [-0.95, 1.3]) {
      kit.box([0.17, 2.75, 0.17], { at: [x, top + 1.37, z] }, PAINT.darkOak, 'planks')
      kit.box(
        [0.09, 0.8, 0.09],
        { at: [x, top + 2.36, z - Math.sign(z) * 0.28], turn: [Math.sign(z) * -0.8, 0, 0] },
        PAINT.darkOak,
        'planks'
      )
    }
    kit.box([2.7, 0.16, 0.16], { at: [0.18, eaves, z] }, PAINT.darkOak, 'planks')
  }
  for (const x of [-0.95, 1.3]) {
    kit.box([0.16, 0.18, span], { at: [x, eaves, 0] }, PAINT.darkOak, 'planks')
  }
  kit.group({ at: [0.18, 0, 0], turn: [0, Math.PI / 2, 0] }, () => {
    kit.gable(span, 2.5, eaves + 0.06, 0.95, PAINT.redShingle, { eaves: 0.55, verge: 0.5 })
  })
  // Boarded back wall with a window, and a bench against it
  kit.box([0.08, 1.15, span - 0.5], { at: [1.3, top + 0.62, 0] }, PAINT.oak, 'planks', {
    grain: 'z',
  })
  for (let i = 0; i < 3; i++) {
    kit.window(1.5, 1.05, { at: [1.3, top + 1.85, (i - 1) * 1.85], turn: [0, -Math.PI / 2, 0] })
  }
  kit.bench({ at: [0.85, top, -1.2], turn: [0, -Math.PI / 2, 0] })
  kit.bench({ at: [0.85, top, 1.2], turn: [0, -Math.PI / 2, 0] })
  kit.lantern([0.15, eaves - 0.2, 0], 1, 13)
  for (const z of [-5.6, 5.6]) {
    kit.post([0.09, 0.05], 2.9, [1.2, top, z], PAINT.iron, 'metal')
    kit.lantern([1.2, top + 3, z], 1.15, 13)
  }
  // Luggage that has been waiting for someone
  kit.box([0.75, 0.42, 0.34], { at: [0.9, top + 0.21, 3.7], turn: [0, 1.3, 0] }, 0x7a4a34)
  kit.box([0.55, 0.32, 0.28], { at: [0.92, top + 0.58, 3.66], turn: [0, 1.5, 0] }, 0x3f5b55)
  kit.barrel([1.1, top, -4.2])

  // The name on both faces, hung under the eaves on the railway side
  const signs = [-1, 1].map((face) => {
    const sign = buildSign(station.name, 3.4, 0.62, {
      back: '#24402f',
      ink: '#f4ecd0',
      edge: '#c79b4b',
    })
    sign.position.set(-1.02 + face * 0.05, eaves - 0.42, 0)
    sign.rotation.y = (face * Math.PI) / 2
    return sign
  })
  kit.box([0.08, 0.7, 3.5], { at: [-1.02, eaves - 0.42, 0] }, PAINT.darkOak, 'planks')

  // Local +Z runs along the track; the platform sits on the rider's right.
  const at = frame.point.clone().addScaledVector(frame.right, STATION_SIDE_OFFSET)
  // Set down turned end for end, so local -X is the railway side
  return setDown(
    `Station:${station.name}`,
    kit,
    { x: at.x, y: at.y - 0.02, z: at.z, rot: stationYaw(frame.back) + Math.PI },
    signs
  )
}

/**
 * Builds a real railway over the loop: a gravel bed, steel rails, wooden sleepers, stone piers
 * where the line rises off the ground, and a halt at each stop.
 */
export function buildTrainTrack(
  trackCurve: THREE.CatmullRomCurve3,
  heightAt: (x: number, z: number) => number,
  stations: readonly StationDef[]
): { group: THREE.Group; lamps: LampSpot[]; dispose: () => void } {
  const group = new THREE.Group()
  group.name = 'TrainTrack'

  const length = trackCurve.getLength()
  const frameCount = Math.max(64, Math.ceil(length / 0.6))
  const frames = Array.from({ length: frameCount }, (_, i) => frameAt(trackCurve, i / frameCount))

  const line = new MeshBuilder()
  sweep(
    line,
    frames,
    [
      [-2.05, -0.5],
      [-1.4, -0.06],
      [-0.9, 0.03],
      [0.9, 0.03],
      [1.4, -0.06],
      [2.05, -0.5],
    ],
    0,
    new THREE.Color(0x9b948a),
    Surface.gravel,
    false
  )
  const steel = new THREE.Color(PAINT.steel)
  const rust = new THREE.Color(0x6b4a38)
  for (const side of [-GAUGE_HALF, GAUGE_HALF]) {
    // Foot and web weathered brown, the head polished by wheels
    sweep(
      line,
      frames,
      [
        [-0.085, 0.12],
        [-0.02, 0.15],
        [-0.02, 0.24],
        [-0.045, 0.25],
      ],
      side,
      rust,
      Surface.paint,
      false
    )
    sweep(
      line,
      frames,
      [
        [0.045, 0.25],
        [0.02, 0.24],
        [0.02, 0.15],
        [0.085, 0.12],
      ],
      side,
      rust,
      Surface.paint,
      false
    )
    sweep(
      line,
      frames,
      [
        [-0.045, 0.25],
        [-0.045, 0.3],
        [0.045, 0.3],
        [0.045, 0.25],
      ],
      side,
      steel,
      Surface.metal,
      false
    )
  }
  const bed = new THREE.Mesh(line.build(), surfaceMaterial())
  bed.name = 'RailBed'
  bed.receiveShadow = true
  group.add(bed)

  const matrix = new THREE.Matrix4()
  const instanced = (geometry: THREE.BufferGeometry, matrices: THREE.Matrix4[], name: string) => {
    if (matrices.length === 0) return
    const mesh = new THREE.InstancedMesh(geometry, surfaceMaterial(), matrices.length)
    matrices.forEach((m, i) => {
      mesh.setMatrixAt(i, m)
      const tone = 0.78 + ((i * 0.618) % 1) * 0.42
      mesh.setColorAt(i, new THREE.Color(tone, tone, tone))
    })
    mesh.name = name
    mesh.receiveShadow = true
    group.add(mesh)
  }
  const sleeperCount = Math.floor(length / SLEEPER_SPACING)
  instanced(
    new Kit()
      .box([2.15, 0.14, 0.27], { at: [0, 0, 0] }, PAINT.darkOak, 'planks')
      .box([0.24, 0.03, 0.2], { at: [-GAUGE_HALF, 0.08, 0] }, PAINT.iron, 'metal')
      .box([0.24, 0.03, 0.2], { at: [GAUGE_HALF, 0.08, 0] }, PAINT.iron, 'metal')
      .geometry(),
    Array.from({ length: sleeperCount }, (_, i) => {
      const f = frameAt(trackCurve, i / sleeperCount)
      matrix.makeBasis(f.right, f.up, f.back)
      return matrix.setPosition(f.point.clone().addScaledVector(f.up, 0.045)).clone()
    }),
    'Sleepers'
  )

  // Stone piers where the line stands clear of the ground
  const piers: THREE.Matrix4[] = []
  const pierCount = Math.floor(length / PILLAR_SPACING)
  for (let i = 0; i < pierCount; i++) {
    const { point } = frameAt(trackCurve, i / pierCount)
    const ground = heightAt(point.x, point.z)
    const top = point.y - 0.35
    if (point.y - ground <= 0.7) continue
    piers.push(
      new THREE.Matrix4().compose(
        new THREE.Vector3(point.x, (ground + top) / 2, point.z),
        new THREE.Quaternion(),
        new THREE.Vector3(1, top - ground, 1)
      )
    )
  }
  instanced(
    new Kit().box([1.1, 1, 1.1], { at: [0, 0, 0] }, PAINT.stone, 'masonry').geometry(),
    piers,
    'Piers'
  )

  const lamps: LampSpot[] = []
  for (const station of stations) {
    const halt = buildStation(trackCurve, station)
    group.add(halt.group)
    lamps.push(...halt.lamps)
  }
  const dispose = () => {
    group.removeFromParent()
    group.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      o.geometry.dispose()
      if (o instanceof THREE.InstancedMesh) o.dispose()
      // Only the name boards have paint of their own; everything else shares the park's material
      if (o.material !== surfaceMaterial()) disposeMaterial(o.material)
    })
  }
  return { group, lamps, dispose }
}
