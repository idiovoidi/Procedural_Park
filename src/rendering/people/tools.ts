import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/** One material for every tool: they are told apart by the colours painted into them. */
const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 })

type Turn = [number, number, number]

function painted(
  geometry: THREE.BufferGeometry,
  color: number,
  at: Turn = [0, 0, 0],
  turn: Turn = [0, 0, 0]
): THREE.BufferGeometry {
  const g = geometry.index ? geometry.toNonIndexed() : geometry
  g.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(...at),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)),
      new THREE.Vector3(1, 1, 1)
    )
  )
  const c = new THREE.Color(color)
  const colors = new Float32Array(g.getAttribute('position').count * 3)
  for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i)
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  g.deleteAttribute('uv')
  return g
}

const STEEL = 0x8f9a9c
const GRAIN = 0xc9a253
const WOOD = 0x8a5a32
const LEATHER = 0x5f3a22
const BRASS = 0xb08d3c
const RUBBER = 0x24292b

/** Everything they carry, each in its own space. Shapes are made once and shared by everyone. */
const SHAPES = {
  /** Its middle at the origin, its handle's grip 0.24 above. */
  pail: () => [
    painted(new THREE.CylinderGeometry(0.15, 0.115, 0.26, 18, 1, true), STEEL),
    painted(new THREE.CylinderGeometry(0.146, 0.112, 0.255, 18, 1, true).scale(-1, 1, 1), STEEL),
    painted(new THREE.CylinderGeometry(0.115, 0.115, 0.01, 18), STEEL, [0, -0.13, 0]),
    painted(
      new THREE.TorusGeometry(0.15, 0.008, 6, 22),
      0x6d787a,
      [0, 0.13, 0],
      [Math.PI / 2, 0, 0]
    ),
    painted(new THREE.TorusGeometry(0.133, 0.006, 6, 22), 0x6d787a, [0, 0, 0], [Math.PI / 2, 0, 0]),
  ],
  handle: () => [painted(new THREE.TorusGeometry(0.148, 0.006, 5, 16, Math.PI), 0x4b5254)],
  /** What a pail is full of, level with its rim. */
  feed: () => [
    painted(
      new THREE.SphereGeometry(0.138, 14, 5, 0, Math.PI * 2, 0, 1.2).scale(1, 0.42, 1),
      GRAIN
    ),
  ],
  goods: () => [
    painted(new THREE.IcosahedronGeometry(0.075, 1), 0xe9e2d0, [-0.05, 0.02, 0.03]),
    painted(new THREE.IcosahedronGeometry(0.07, 1), 0xb7c9c4, [0.055, 0.02, 0.045]),
    painted(new THREE.IcosahedronGeometry(0.075, 1), 0xd8c6a0, [0.02, 0.03, -0.055]),
  ],
  /** One of those, on its way from the bin. */
  handful: () => [painted(new THREE.IcosahedronGeometry(0.062, 1), 0xe9e2d0)],
  /** Falling from the origin down -y, one metre long. */
  stream: () => [
    painted(new THREE.CylinderGeometry(0.028, 0.06, 1, 9, 6).translate(0, -0.5, 0), GRAIN),
  ],
  /** Bristles down -y, its length along x. */
  brush: () => [
    painted(
      new THREE.CapsuleGeometry(0.034, 0.12, 4, 10),
      WOOD,
      [0, 0.012, 0],
      [0, 0, Math.PI / 2]
    ),
    painted(new THREE.BoxGeometry(0.17, 0.034, 0.056), 0xe5d9b4, [0, -0.026, 0]),
  ],
  /** Its handle's grip at the origin. */
  bag: () => [
    painted(
      new THREE.CapsuleGeometry(0.085, 0.2, 5, 12),
      LEATHER,
      [0, -0.16, 0],
      [0, 0, Math.PI / 2]
    ),
    painted(new THREE.BoxGeometry(0.36, 0.1, 0.17), LEATHER, [0, -0.215, 0]),
    painted(new THREE.BoxGeometry(0.3, 0.018, 0.03), BRASS, [0, -0.072, 0]),
    painted(new THREE.TorusGeometry(0.06, 0.009, 5, 14, Math.PI), 0x3a2414, [0, -0.062, 0]),
  ],
  /** Round the back of the neck and down the front, in the chest's space. */
  stethoscope: () => {
    const curve = new THREE.CatmullRomCurve3(
      [
        [0.075, 0.06, 0.148],
        [0.085, 0.14, 0.13],
        [0.082, 0.235, 0.055],
        [0.055, 0.268, -0.045],
        [0, 0.274, -0.08],
        [-0.055, 0.268, -0.045],
        [-0.082, 0.235, 0.055],
        [-0.07, 0.13, 0.135],
        [-0.045, 0.02, 0.155],
      ].map(([x, y, z]) => new THREE.Vector3(x, y, z))
    )
    return [painted(new THREE.TubeGeometry(curve, 36, 0.0085, 6), RUBBER)]
  },
  /** The end that listens, facing +y. */
  listener: () => [
    painted(new THREE.CylinderGeometry(0.026, 0.021, 0.018, 14), 0xc9ced0),
    painted(new THREE.CylinderGeometry(0.009, 0.009, 0.03, 8), RUBBER, [0, -0.02, 0]),
  ],
}
export type Tool = keyof typeof SHAPES

const made = new Map<Tool, THREE.BufferGeometry>()

/** A tool to hold. Its shape and material are shared, so there is nothing to clean up. */
export function makeTool(tool: Tool): THREE.Mesh {
  let geometry = made.get(tool)
  if (!geometry) {
    geometry = mergeGeometries(SHAPES[tool]())
    made.set(tool, geometry)
  }
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = tool
  mesh.castShadow = true
  return mesh
}
