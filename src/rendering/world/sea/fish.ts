import { TAU } from '@core/constants'
import { createRng } from '@systems/terrain/noise-utils'
import { WATER_LEVEL } from '@systems/terrain/terrain-height'
import * as THREE from 'three'
import { patchMaterial } from '../world-uniforms'
import { type SeaZone, seaZoneAt } from './seabed'

/**
 * Schools of little fish. They are scenery, not creatures: nobody can catch or feed them. A school
 * follows a looping path worked out in the shader, each fish a little behind the last and to one
 * side, so a hundred of them cost one draw and no work per frame.
 */

interface Kind {
  length: number
  /** Height and width of the body as shares of its length. */
  deep: number
  thin: number
  back: number
  flank: number
  belly: number
  band?: number
  /** Shines by itself. */
  glow?: boolean
  /** Built and swims like a whale: flukes that beat up and down. */
  whale?: boolean
}

const KINDS = {
  silver: {
    length: 0.46,
    deep: 0.27,
    thin: 0.12,
    back: 0x2f5f7a,
    flank: 0xc7d6da,
    belly: 0xf3f6f2,
  },
  gold: { length: 0.31, deep: 0.5, thin: 0.16, back: 0xe0a01c, flank: 0xffd042, belly: 0xfff0b0 },
  coral: { length: 0.2, deep: 0.4, thin: 0.17, back: 0xd2492a, flank: 0xff8a4a, belly: 0xffd2b0 },
  azure: { length: 0.25, deep: 0.42, thin: 0.16, back: 0x1c3fae, flank: 0x3f7ff0, belly: 0xf2d23a },
  banded: {
    length: 0.34,
    deep: 0.56,
    thin: 0.13,
    back: 0xefe6c8,
    flank: 0xfaf4dc,
    belly: 0xffffff,
    band: 0x1b1b22,
  },
  /** Far-off giants. */
  whale: {
    length: 11,
    deep: 0.27,
    thin: 0.23,
    back: 0x24384a,
    flank: 0x3f5a6c,
    belly: 0xb9c6c8,
    whale: true,
  },
  tuna: { length: 0.95, deep: 0.3, thin: 0.2, back: 0x1d3550, flank: 0x9db4c0, belly: 0xe9eef0 },
  lantern: {
    length: 0.2,
    deep: 0.3,
    thin: 0.16,
    back: 0x0f1a30,
    flank: 0x1c3a5c,
    belly: 0x5fe8ff,
    glow: true,
  },
} satisfies Record<string, Kind>

interface School {
  kind: keyof typeof KINDS
  zone: SeaZone
  count: number
  /** Metres from one side of the loop to the middle, and of the school itself. */
  loop: number
  spread: number
  /** Metres above the floor, at least. */
  over: number
  speed: number
  /** Where, for a school that needs more room than chance would find. */
  home?: readonly [x: number, y: number, z: number]
}

const SCHOOLS: School[] = [
  { kind: 'coral', zone: 'reef', count: 105, loop: 4.5, spread: 1.3, over: 1.2, speed: 0.9 },
  { kind: 'azure', zone: 'reef', count: 90, loop: 6, spread: 1.5, over: 1.5, speed: 1 },
  { kind: 'gold', zone: 'reef', count: 81, loop: 7, spread: 1.6, over: 1.4, speed: 0.8 },
  { kind: 'banded', zone: 'reef', count: 39, loop: 6, spread: 1.6, over: 1.3, speed: 0.6 },
  { kind: 'coral', zone: 'reef', count: 105, loop: 4, spread: 1.2, over: 1.1, speed: 0.9 },
  { kind: 'azure', zone: 'reef', count: 72, loop: 5, spread: 1.3, over: 1.6, speed: 1 },
  { kind: 'silver', zone: 'reef', count: 135, loop: 8, spread: 1.7, over: 1.8, speed: 1.6 },
  { kind: 'gold', zone: 'kelp', count: 90, loop: 10, spread: 2, over: 4, speed: 1 },
  { kind: 'silver', zone: 'kelp', count: 165, loop: 14, spread: 2.6, over: 6, speed: 1.6 },
  { kind: 'banded', zone: 'meadow', count: 51, loop: 9, spread: 2, over: 1.6, speed: 0.7 },
  { kind: 'silver', zone: 'blue', count: 330, loop: 15, spread: 3.6, over: 7, speed: 2.4 },
  { kind: 'silver', zone: 'blue', count: 270, loop: 18, spread: 3.2, over: 9, speed: 2.6 },
  { kind: 'gold', zone: 'blue', count: 90, loop: 9, spread: 2, over: 3, speed: 1.3 },
  {
    kind: 'whale',
    zone: 'blue',
    count: 3,
    loop: 25,
    spread: 9,
    over: 9,
    speed: 1.5,
    home: [22, -15, -96],
  },
  { kind: 'tuna', zone: 'blue', count: 26, loop: 20, spread: 4.5, over: 6, speed: 3.2 },
  { kind: 'azure', zone: 'blue', count: 90, loop: 7, spread: 2, over: 2.4, speed: 1.1 },
  { kind: 'coral', zone: 'blue', count: 110, loop: 5, spread: 1.7, over: 1.2, speed: 0.8 },
  { kind: 'silver', zone: 'meadow', count: 180, loop: 11, spread: 2.4, over: 2.6, speed: 1.7 },
  { kind: 'gold', zone: 'meadow', count: 70, loop: 6, spread: 1.6, over: 1.4, speed: 0.8 },
  { kind: 'azure', zone: 'meadow', count: 80, loop: 5, spread: 1.4, over: 1.2, speed: 0.9 },
  { kind: 'lantern', zone: 'trench', count: 135, loop: 6, spread: 2.2, over: 3, speed: 0.7 },
  { kind: 'lantern', zone: 'trench', count: 165, loop: 7, spread: 2.6, over: 5, speed: 0.6 },
]

/** One fish, nose toward +z, a metre long; the shader scales it. */
function fishGeometry(kind: Kind): THREE.InstancedBufferGeometry {
  const positions: number[] = []
  const colors: number[] = []
  const indices: number[] = []
  const back = new THREE.Color(kind.back)
  const flank = new THREE.Color(kind.flank)
  const belly = new THREE.Color(kind.belly)
  const band = new THREE.Color(kind.band ?? kind.back)
  const color = new THREE.Color()
  const put = (x: number, y: number, z: number, c: THREE.Color) => {
    positions.push(x, y, z)
    colors.push(c.r, c.g, c.b)
    return positions.length / 3 - 1
  }
  // Rings from nose to tail root: how far along, and how full
  const rings: ReadonlyArray<readonly [number, number]> = kind.whale
    ? [
        [0.5, 0.08],
        [0.48, 0.36],
        [0.41, 0.66],
        [0.3, 0.88],
        [0.16, 1],
        [0, 0.96],
        [-0.14, 0.76],
        [-0.27, 0.48],
        [-0.38, 0.24],
        [-0.45, 0.13],
      ]
    : [
        [0.5, 0.02],
        [0.42, 0.42],
        [0.24, 0.88],
        [0.02, 1],
        [-0.2, 0.7],
        [-0.36, 0.26],
      ]
  const sides = kind.whale ? 14 : 6
  const rows = rings.map(([z, full]) =>
    Array.from({ length: sides }, (_, s) => {
      const a = (s / sides) * TAU
      const up = Math.cos(a)
      color.copy(flank).lerp(up > 0 ? back : belly, Math.abs(up) ** 1.5)
      if (kind.band !== undefined && (Math.abs(z - 0.24) < 0.03 || Math.abs(z + 0.2) < 0.03)) {
        color.copy(band)
      }
      return put(Math.sin(a) * kind.thin * full * 0.5, up * kind.deep * full * 0.5, z, color)
    })
  )
  for (let r = 0; r < rows.length - 1; r++) {
    for (let s = 0; s < sides; s++) {
      const n = (s + 1) % sides
      indices.push(rows[r][s], rows[r][n], rows[r + 1][s])
      indices.push(rows[r][n], rows[r + 1][n], rows[r + 1][s])
    }
  }
  // Fins: flat, seen from both sides
  const sheet = (at: number[]) => {
    for (let i = 1; i < at.length - 1; i++) indices.push(at[0], at[i], at[i + 1])
  }
  const fin = (points: Array<[number, number]>, c: THREE.Color) =>
    sheet(points.map(([y, z]) => put(0, y, z, c)))
  const d = kind.deep
  if (kind.whale) {
    for (const s of [-1, 1]) {
      sheet(
        [
          [0, 0, -0.42],
          [0.05, 0.004, -0.455],
          [0.15, 0.012, -0.55],
          [0.075, 0.006, -0.53],
          [0, 0, -0.5],
        ].map(([x, y, z]) => put(x * s, y, z, back))
      )
      sheet(
        [
          [0.09, -0.06, 0.25],
          [0.17, -0.1, 0.18],
          [0.25, -0.13, 0.06],
          [0.15, -0.09, 0.09],
          [0.09, -0.06, 0.15],
        ].map(([x, y, z]) => put(x * s, y, z, back))
      )
    }
    fin(
      [
        [d * 0.4, -0.12],
        [d * 0.56, -0.2],
        [d * 0.27, -0.23],
      ],
      back
    )
    return finish()
  }
  fin(
    [
      [0, -0.33],
      [d * 0.62, -0.6],
      [d * 0.1, -0.48],
      [-d * 0.62, -0.6],
    ],
    flank
  )
  fin(
    [
      [d * 0.42, 0.16],
      [d * 0.78, -0.06],
      [d * 0.36, -0.24],
    ],
    back
  )
  fin(
    [
      [-d * 0.4, 0],
      [-d * 0.68, -0.16],
      [-d * 0.3, -0.24],
    ],
    back
  )
  return finish()

  function finish(): THREE.InstancedBufferGeometry {
    const flat = new THREE.BufferGeometry()
    flat.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    flat.setIndex(indices)
    flat.computeVertexNormals()
    const geometry = new THREE.InstancedBufferGeometry()
    geometry.setIndex(indices)
    geometry.setAttribute('position', flat.attributes.position)
    geometry.setAttribute('normal', flat.attributes.normal)
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    return geometry
  }
}

/** GLSL: where the head of the school is at a time, looping round its home. */
const PATH = /* glsl */ `
attribute vec4 seed;
uniform float uTime;
uniform vec4 uHome;
uniform vec4 uWay;
vec3 fishPath(float t) {
  float a = t * uWay.x + uWay.y;
  return uHome.xyz + uHome.w * vec3(cos(a) + 0.35 * cos(a * 2.3 + uWay.z), 0.16 * sin(a * 1.7 + uWay.z), sin(a * 0.9) + 0.3 * sin(a * 1.9));
}
mat3 fTurn;
`

const PLACE = /* glsl */ `{
  float lag = (seed.x - 0.5) * uWay.w * 1.5 / (uWay.x * uHome.w);
  float t = uTime - lag;
  vec3 head = fishPath(t);
  vec3 way = normalize(fishPath(t + 0.25) - head);
  vec3 side = normalize(vec3(way.z, 0.0, -way.x));
  vec3 up = cross(way, side);
  float round = seed.z * ${TAU.toFixed(4)} + uTime * 0.12 * (seed.w - 0.5);
  float wide = sqrt(seed.y) * uWay.w;
  vec3 at = head + side * cos(round) * wide + vec3(0.0, sin(round) * wide * 0.6, 0.0);
  at += 0.16 * uWay.w * vec3(sin(uTime * 0.9 + seed.w * 40.0), sin(uTime * 0.7 + seed.x * 50.0) * 0.5, cos(uTime * 0.8 + seed.z * 60.0));
  // They part round whoever swims through them
  vec3 off = at - cameraPosition;
  float near = length(off);
  at += off / max(near, 0.1) * 2.6 * smoothstep(3.4, 0.4, near) * step(uLength, 2.0);
  float phase = uTime * (7.0 + 5.0 * seed.w) * uBeat.z + seed.x * 60.0;
  float tail = smoothstep(0.3, -0.6, position.z);
  float wag = sin(phase + position.z * 5.0) * (0.03 + 0.13 * tail);
  fTurn = mat3(side, up, way);
  transformed = at + fTurn * ((position + vec3(uBeat.xy * wag, 0.0)) * uLength * (0.75 + 0.5 * seed.w));
  vNormal = normalize(normalMatrix * (fTurn * normal));
}`

/** Every school of the map, swimming. */
export function buildSchools(
  seed: number,
  mapSize: number,
  heightAt: (x: number, z: number) => number
): THREE.Group {
  const rand = createRng(seed + 77)
  const group = new THREE.Group()
  group.name = 'Schools'
  const taken: Array<[number, number, number]> = []
  for (const school of SCHOOLS) {
    const home = findHome(school, rand, mapSize, heightAt, taken)
    if (!home) continue
    taken.push([home.x, home.z, school.loop])
    const kind: Kind = KINDS[school.kind]
    const geometry = fishGeometry(kind)
    geometry.instanceCount = school.count
    geometry.setAttribute(
      'seed',
      new THREE.InstancedBufferAttribute(
        Float32Array.from({ length: school.count * 4 }, () => rand()),
        4
      )
    )
    geometry.boundingSphere = new THREE.Sphere(home, school.loop * 1.4 + school.spread * 2)
    const material = patchMaterial(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.32,
        metalness: 0.15,
        side: THREE.DoubleSide,
      }),
      kind.glow ? 'fish-glow' : 'fish',
      {
        uniforms: {
          uHome: { value: new THREE.Vector4(home.x, home.y, home.z, school.loop) },
          uWay: {
            value: new THREE.Vector4(
              school.speed / school.loop,
              rand() * TAU,
              rand() * TAU,
              school.spread
            ),
          },
          uLength: { value: kind.length },
          // Which way the tail beats, and how fast: big ones slowly
          uBeat: {
            value: new THREE.Vector3(
              kind.whale ? 0 : 1,
              kind.whale ? 0.45 : 0,
              Math.min(1, 0.55 / kind.length ** 0.8)
            ),
          },
        },
        vertexHead: `${PATH}\nuniform float uLength;\nuniform vec3 uBeat;`,
        vertex: { begin_vertex: PLACE },
        fragment: kind.glow
          ? {
              emissivemap_fragment:
                'totalEmissiveRadiance += diffuseColor.rgb * smoothstep(0.5, 0.9, diffuseColor.b) * 1.6;',
            }
          : {},
      }
    )
    const mesh = new THREE.Mesh(geometry, material)
    mesh.name = `School-${school.kind}`
    group.add(mesh)
  }
  return group
}

/** A loop in the right part of the sea that keeps clear of the floor and the surface. */
function findHome(
  school: School,
  rand: () => number,
  mapSize: number,
  heightAt: (x: number, z: number) => number,
  taken: Array<[number, number, number]>
): THREE.Vector3 | null {
  if (school.home) return new THREE.Vector3(...school.home)
  // Reef fish keep near the sandbar, where the player comes in
  const range = mapSize * (school.zone === 'reef' ? 0.3 : 0.72)
  for (let tries = 0; tries < 900; tries++) {
    const x = (rand() - 0.5) * range
    const z = (rand() - 0.5) * range
    if (seaZoneAt(x, z) !== school.zone) continue
    if (taken.some(([tx, tz, r]) => Math.hypot(tx - x, tz - z) < (r + school.loop) * 0.8)) continue
    let floor = Number.NEGATIVE_INFINITY
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * TAU
      for (const r of [0.5, 1, 1.4]) {
        const reach = school.loop * r
        floor = Math.max(floor, heightAt(x + Math.cos(a) * reach, z + Math.sin(a) * reach))
      }
    }
    if (school.zone === 'trench') floor = heightAt(x, z)
    const low = floor + school.over + school.loop * 0.16
    const high = WATER_LEVEL - 0.7 - school.spread * 0.7 - school.loop * 0.16
    if (low > high) continue
    return new THREE.Vector3(x, low + Math.min(9, high - low) * rand() * 0.5, z)
  }
  return null
}
