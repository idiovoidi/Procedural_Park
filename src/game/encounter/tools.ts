import { Kit, PAINT } from '@rendering/world/kit'
import * as THREE from 'three'
import type { Shape } from './body'

const ROPE = '#d9c8a0'
/** One square of the rope pattern, in metres. */
const MESH_M = 0.42

let rope: THREE.CanvasTexture | null = null

/** Knotted rope in diamonds, see-through between. */
function ropeTexture(): THREE.CanvasTexture {
  if (rope) return rope
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.strokeStyle = ROPE
    ctx.fillStyle = ROPE
    ctx.lineWidth = 10
    ctx.beginPath()
    for (const [x0, y0, x1, y1] of [
      [-8, -8, 72, 72],
      [72, -8, -8, 72],
    ]) {
      ctx.moveTo(x0, y0)
      ctx.lineTo(x1, y1)
    }
    ctx.stroke()
    for (const [x, y] of [
      [32, 32],
      [0, 0],
      [64, 0],
      [0, 64],
      [64, 64],
    ]) {
      ctx.beginPath()
      ctx.arc(x, y, 8, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  rope = new THREE.CanvasTexture(canvas)
  rope.colorSpace = THREE.SRGBColorSpace
  rope.wrapS = rope.wrapT = THREE.RepeatWrapping
  rope.anisotropy = 4
  return rope
}

let netting: THREE.MeshStandardMaterial | null = null
function netMaterial(): THREE.MeshStandardMaterial {
  netting ??= new THREE.MeshStandardMaterial({
    map: ropeTexture(),
    alphaTest: 0.3,
    side: THREE.DoubleSide,
    roughness: 0.95,
  })
  return netting
}

/** A sheet of net `size` metres across with rope squares of about a hand. */
function sheet(size: number, bend: (x: number, z: number) => number): THREE.BufferGeometry {
  const parts = 20
  const geometry = new THREE.PlaneGeometry(size, size, parts, parts).rotateX(-Math.PI / 2)
  const { position, uv } = geometry.attributes
  for (let i = 0; i < position.count; i++) {
    // Round it off: pull the corners in to the circle inside the square
    let x = position.getX(i) / (size / 2)
    let z = position.getZ(i) / (size / 2)
    uv.setXY(i, (x * size) / MESH_M, (z * size) / MESH_M)
    const [sx, sz] = [x * Math.sqrt(1 - (z * z) / 2), z * Math.sqrt(1 - (x * x) / 2)]
    x = (sx * size) / 2
    z = (sz * size) / 2
    position.setXYZ(i, x, bend(x, z), z)
  }
  geometry.computeVertexNormals()
  return geometry
}

/** The net in the air, opening as it goes. */
export function buildFlyingNet(): THREE.Object3D {
  const net = new THREE.Group()
  const mesh = new THREE.Mesh(
    sheet(2, (x, z) => 0.25 * (x * x + z * z)),
    netMaterial()
  )
  mesh.castShadow = true
  net.add(mesh, weights(1, 0.25))
  return net
}

/** Little weights round the edge. */
function weights(radius: number, y: number, a = 1, b = 1): THREE.Mesh {
  const kit = new Kit()
  for (let i = 0; i < 8; i++) {
    const turn = (i / 8) * Math.PI * 2
    const at: [number, number, number] = [
      Math.sin(turn) * radius * a,
      y,
      Math.cos(turn) * radius * b,
    ]
    kit.shape(new THREE.SphereGeometry(0.06, 7, 5), { at }, PAINT.iron, 'metal')
  }
  return kit.build('NetWeights')
}

/** Down over a creature `a` by `b` metres (half widths) and `top` high, and out along the ground. */
function drapeOver(a: number, b: number, top: number): THREE.BufferGeometry {
  const [rings, spokes] = [18, 40]
  const at: number[] = []
  const uv: number[] = []
  const index: number[] = []
  for (let i = 0; i <= spokes; i++) {
    const turn = (i / spokes) * Math.PI * 2
    const [sin, cos] = [Math.sin(turn), Math.cos(turn)]
    const half = 1 / Math.hypot(sin / a, cos / b)
    let [length, lastR, lastY] = [0, 0, top]
    for (let k = 0; k <= rings; k++) {
      const out = (k / rings) * 1.6
      const r = out * half
      // Folds that deepen towards the ground
      const fold = 1 + 0.07 * out * Math.sin(turn * 7 + 1)
      const y = 0.05 + top * (1 - 0.3 * out * out) * (1 - THREE.MathUtils.smoothstep(out, 0.7, 1.4))
      length += Math.hypot(r - lastR, y - lastY)
      ;[lastR, lastY] = [r, y]
      at.push(sin * r * fold, y, cos * r * fold)
      uv.push((sin * length) / MESH_M, (cos * length) / MESH_M)
      if (i === spokes || k === rings) continue
      const n = i * (rings + 1) + k
      index.push(n, n + 1, n + rings + 1, n + 1, n + rings + 2, n + rings + 1)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

/** A net lying over a creature, pulled down at the edges. */
export class NetDrape {
  public readonly group = new THREE.Group()
  private readonly mesh: THREE.Mesh

  constructor(shape: Shape) {
    const a = Math.max(0.35, shape.width * 0.55)
    const b = Math.max(0.35, shape.depth * 0.5)
    this.mesh = new THREE.Mesh(drapeOver(a, b, shape.height * 0.85), netMaterial())
    this.mesh.castShadow = true
    this.group.add(this.mesh, weights(1.55, 0.06, a, b))
    this.group.name = 'Net'
  }

  /** Strain with whatever is under it. `age` is seconds since it landed. */
  public strain(age: number): void {
    const settle = Math.min(1, age / 0.18)
    const pull = Math.max(0, Math.sin(age * 9)) * 0.07 * (1 + Math.sin(age * 2.3))
    this.mesh.scale.set(settle, (1 + pull) * (2 - settle), settle)
    this.group.children[1].scale.set(settle, 1, settle)
  }

  /** Thrown off: `t` 0..1. */
  public fling(t: number): void {
    this.group.position.y += 0.03
    this.group.scale.setScalar(Math.max(0.001, 1 - t))
  }

  public dispose(): void {
    disposeBuilt(this.group)
  }
}

/** The net gathered in the hand, hanging in folds from its strap. */
export function buildNetInHand(): THREE.Object3D {
  const net = new THREE.Group()
  const profile = [0.035, 0.05, 0.085, 0.12, 0.15, 0.17, 0.18]
  const drop = 0.075
  const folds = new THREE.LatheGeometry(
    profile.map((r, i) => new THREE.Vector2(r, -i * drop)),
    48
  )
  const { position, uv } = folds.attributes
  for (let i = 0; i < position.count; i++) {
    const [x, z] = [position.getX(i), position.getZ(i)]
    const down = -position.getY(i) / (drop * 6)
    const pleat = 1 + 0.22 * down * Math.sin(Math.atan2(x, z) * 9)
    position.setX(i, x * pleat)
    position.setZ(i, z * pleat)
    uv.setXY(i, uv.getX(i) * 14, uv.getY(i) * 6)
  }
  folds.computeVertexNormals()
  net.add(new THREE.Mesh(folds, netMaterial()))
  const kit = new Kit()
  const strap = new THREE.CylinderGeometry(0.042, 0.05, 0.09, 14)
  kit.shape(strap, { at: [0, 0.01, 0] }, PAINT.green)
  kit.shape(new THREE.TorusGeometry(0.05, 0.012, 8, 18), { at: [0, 0.1, 0] }, PAINT.brass, 'metal')
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2
    const at: [number, number, number] = [Math.sin(a) * 0.19, -drop * 6, Math.cos(a) * 0.19]
    kit.shape(new THREE.SphereGeometry(0.022, 8, 6), { at }, PAINT.iron, 'metal')
  }
  net.add(kit.build('NetStrap'))
  return net
}

/** A dart with a tuft, pointing along -z. */
export function buildDart(): THREE.Mesh {
  const kit = new Kit()
  const along = Math.PI / 2
  const steel = new THREE.ConeGeometry(0.014, 0.2, 6)
  kit.shape(steel, { at: [0, 0, -0.18], turn: [-along, 0, 0] }, PAINT.steel, 'metal')
  const body = new THREE.CylinderGeometry(0.022, 0.022, 0.12, 8)
  kit.shape(body, { at: [0, 0, -0.03], turn: [along, 0, 0] }, PAINT.labLight, 'lamp')
  const tuft = new THREE.ConeGeometry(0.06, 0.14, 7)
  kit.shape(tuft, { at: [0, 0, 0.09], turn: [-along, 0, 0] }, 0xe8693a)
  return kit.build('SleepDart')
}

/** The blowpipe, pointing along -z. */
export function buildBlowpipe(): THREE.Mesh {
  const kit = new Kit()
  const along = Math.PI / 2
  const tube = new THREE.CylinderGeometry(0.013, 0.015, 1.5, 14)
  kit.shape(tube, { at: [0, 0, -0.45], turn: [along, 0, 0] }, PAINT.oak, 'planks', [0.2, 1.5])
  for (const z of [-1.17, -0.55, 0.1]) {
    const band = new THREE.CylinderGeometry(0.018, 0.018, 0.05, 14)
    kit.shape(band, { at: [0, 0, z], turn: [along, 0, 0] }, PAINT.green)
  }
  const mouth = new THREE.CylinderGeometry(0.024, 0.015, 0.05, 14)
  kit.shape(mouth, { at: [0, 0, 0.32], turn: [along, 0, 0] }, PAINT.brass, 'metal')
  // Spare darts strapped alongside
  for (const x of [-0.014, 0.014]) {
    const tuft = new THREE.ConeGeometry(0.013, 0.05, 9)
    kit.shape(tuft, { at: [x, 0.025, -0.22], turn: [-along, 0, 0] }, 0xe8693a)
  }
  return kit.build('Blowpipe')
}

/** Free the shapes of something built here. The materials are shared. */
export function disposeBuilt(root: THREE.Object3D): void {
  root.removeFromParent()
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) o.geometry.dispose()
  })
}
