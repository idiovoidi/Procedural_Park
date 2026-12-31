import { ENCOUNTER } from '@core/constants/encounter-config'
import { Kit, PAINT } from '@rendering/world/kit'
import { buildSign } from '@rendering/world/sign'
import * as THREE from 'three'

const { CRATE } = ENCOUNTER

/** How big a crate has to be, in metres. */
export interface CrateSize {
  width: number
  height: number
  depth: number
}

/** The crate as it is carried and thrown: its boards folded flat and strapped together. */
export function buildFoldedCrate(): THREE.Mesh {
  const kit = new Kit()
  for (let i = 0; i < 4; i++) {
    const y = (i - 1.5) * 0.085
    const wood = i % 2 === 0 ? PAINT.paleOak : PAINT.oak
    for (const z of [-0.15, 0, 0.15]) {
      kit.box([0.56, 0.05, 0.12], { at: [0, y, z] }, wood, 'planks')
    }
    for (const x of [-0.24, 0.24]) {
      kit.box([0.06, 0.07, 0.46], { at: [x, y, 0] }, PAINT.darkOak, 'planks', { grain: 'z' })
    }
  }
  for (const x of [-0.1, 0.1]) {
    kit.box([0.05, 0.4, 0.5], { at: [x, 0, 0] }, PAINT.green, 'paint', { ease: 0.02 })
  }
  // The buckle that lets go on landing
  kit.box([0.3, 0.06, 0.07], { at: [0, 0.2, 0] }, PAINT.brass, 'metal')
  return kit.build('FoldedCrate')
}

/** One slatted wall, standing on its lower edge at the origin and facing +z. */
function buildWall(width: number, height: number, label: boolean): THREE.Object3D {
  const kit = new Kit()
  const post = Math.min(0.16, 0.07 + height * 0.03)
  const boards = Math.max(3, Math.round(height / 0.42))
  const pitch = height / boards
  for (let i = 0; i < boards; i++) {
    const wood = i % 3 === 1 ? PAINT.oak : PAINT.paleOak
    kit.box([width, pitch * 0.56, 0.05], { at: [0, pitch * (i + 0.5), 0] }, wood, 'planks')
  }
  for (const side of [-1, 1]) {
    const x = side * (width / 2 - post / 2)
    kit.box([post, height, 0.1], { at: [x, height / 2, 0.06] }, PAINT.darkOak, 'planks')
  }
  // A brace from corner to corner, and iron on the corners themselves
  const slope = Math.atan2(height, width)
  const brace = { at: [0, height / 2, 0.05] as [number, number, number], turn: [0, 0, slope] }
  kit.box(
    [Math.hypot(width, height) * 0.94, post * 0.9, 0.05],
    brace as { at: [number, number, number]; turn: [number, number, number] },
    PAINT.oak,
    'planks'
  )
  for (const side of [-1, 1]) {
    for (const y of [post * 0.8, height - post * 0.8]) {
      const x = side * (width / 2 - post * 0.8)
      kit.box([post * 1.7, post * 1.7, 0.03], { at: [x, y, 0.12] }, PAINT.iron, 'metal')
    }
  }
  const wall = new THREE.Group()
  wall.add(kit.build('CrateWall'))
  if (label) {
    const board = Math.min(1.5, width * 0.72)
    const look = { back: '#35573d', ink: '#f3eedb', edge: '#f3eedb', font: '"National Park"' }
    const sign = buildSign('PROCEDURAL PARK', board, board * 0.24, look)
    sign.position.set(0, height * 0.56, 0.13)
    wall.add(sign)
  }
  return wall
}

function buildLid(width: number, depth: number): THREE.Object3D {
  const kit = new Kit()
  const boards = Math.max(3, Math.round(depth / 0.42))
  const pitch = depth / boards
  for (let i = 0; i < boards; i++) {
    const wood = i % 3 === 0 ? PAINT.oak : PAINT.paleOak
    const z = pitch * (i + 0.5) - depth / 2
    kit.box([width + 0.12, 0.06, pitch * 0.7], { at: [0, 0, z] }, wood, 'planks')
  }
  for (const side of [-1, 1]) {
    const x = side * width * 0.36
    kit.box([0.12, 0.07, depth + 0.12], { at: [x, 0.06, 0] }, PAINT.darkOak, 'planks')
  }
  return kit.build('CrateLid')
}

interface Panel {
  part: THREE.Object3D
  velocity: THREE.Vector3
  spin: THREE.Vector3
}

/** Overshoots a little and comes back, like something sprung. */
const spring = (t: number): number => {
  const u = t - 1
  return 1 + 2.4 * u * u * u + 1.4 * u * u
}
const clamp01 = (n: number): number => Math.min(1, Math.max(0, n))

/**
 * A crate that has sprung open around a creature: walls swing up from the ground, the lid drops
 * on, it rocks while the creature tests it, then it latches or flies to pieces.
 */
export class SprungCrate {
  public readonly group = new THREE.Group()
  /** The walls and lid, rocking together. */
  private readonly box = new THREE.Group()
  private readonly walls: THREE.Object3D[] = []
  private readonly lid: THREE.Object3D
  private readonly size: CrateSize
  private pieces: Panel[] = []

  constructor(size: CrateSize) {
    this.size = size
    const { width, height, depth } = size
    const sides: Array<[length: number, x: number, z: number, turn: number]> = [
      [width, 0, depth / 2, 0],
      [depth, width / 2, 0, Math.PI / 2],
      [width, 0, -depth / 2, Math.PI],
      [depth, -width / 2, 0, -Math.PI / 2],
    ]
    for (const [length, x, z, turn] of sides) {
      const hinge = new THREE.Group()
      hinge.position.set(x, 0, z)
      hinge.rotation.order = 'YXZ'
      hinge.rotation.y = turn
      hinge.add(buildWall(length, height, true))
      this.walls.push(hinge)
      this.box.add(hinge)
    }
    this.lid = buildLid(width, depth)
    this.box.add(this.lid)
    this.group.add(this.box)
    this.setOpen(0)
  }

  /** 0 lying open on the ground, 1 shut. */
  public setOpen(shut: number): void {
    const up = spring(clamp01(shut / 0.75))
    for (const wall of this.walls) wall.rotation.x = (1 - up) * (Math.PI / 2)
    const lid = clamp01((shut - 0.5) / 0.5)
    this.lid.visible = shut > 0.5
    this.lid.position.y = this.size.height + 0.03 + (1 - lid) ** 2 * this.size.height * 0.8
    this.lid.rotation.z = (1 - lid) * 0.5
  }

  /** Lean over one lower edge: -1..1 of how far it can tip. */
  public rock(lean: number, sideways: boolean): void {
    const { width, depth } = this.size
    const tip = lean * 0.2
    const half = (sideways ? width : depth) / 2
    this.box.rotation.set(sideways ? 0 : tip, 0, sideways ? -tip : 0)
    // The edge it tips over stays where it is
    this.box.position.y = Math.abs(Math.sin(tip)) * half
  }

  /** The latch drops: a short squash. */
  public latch(t: number): void {
    const s = Math.sin(clamp01(t) * Math.PI) * 0.06
    this.box.rotation.set(0, 0, 0)
    this.box.position.y = 0
    this.box.scale.set(1 + s, 1 - s * 1.5, 1 + s)
  }

  /** Fold away: shrink to nothing where it stands. */
  public shrink(t: number): void {
    const left = Math.max(0.001, 1 - clamp01(t) ** 2)
    this.group.scale.setScalar(left)
  }

  /** The creature is out: every board goes its own way. */
  public burst(): void {
    const { width, height, depth } = this.size
    const big = Math.cbrt(width * height * depth)
    for (const [i, wall] of this.walls.entries()) {
      const out = new THREE.Vector3(wall.position.x, 0, wall.position.z).normalize()
      this.pieces.push({
        part: wall,
        velocity: out.multiplyScalar(3.4 + big * 0.7).setY(3 + (i % 2) * 1.2),
        spin: new THREE.Vector3(1.5 + i * 0.6, (i - 1.5) * 1.3, (i % 2 ? 1 : -1) * 1.1),
      })
    }
    this.pieces.push({
      part: this.lid,
      velocity: new THREE.Vector3(0.7, 7.5 + big * 0.5, -0.9),
      spin: new THREE.Vector3(2.8, 1.1, 3.6),
    })
  }

  /** Move the flying boards. `t` runs 0..1 over their life. */
  public fly(dt: number, t: number): void {
    for (const { part, velocity, spin } of this.pieces) {
      velocity.y -= 13 * dt
      part.position.addScaledVector(velocity, dt)
      if (part.position.y < 0.05) {
        // Lie where they land
        part.position.y = 0.05
        velocity.multiplyScalar(0.4).setY(Math.abs(velocity.y) * 0.25)
        spin.multiplyScalar(0.35)
      }
      part.rotation.x += spin.x * dt
      part.rotation.y += spin.y * dt
      part.rotation.z += spin.z * dt
      part.scale.setScalar(Math.max(0.001, 1 - clamp01((t - 0.7) / 0.3)))
    }
  }

  public dispose(): void {
    this.group.removeFromParent()
    this.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      o.geometry.dispose()
      const { material } = o
      // Signs have their own paint; the timber's material belongs to the whole park
      if (o.name.startsWith('Sign:') && material instanceof THREE.MeshStandardMaterial) {
        material.map?.dispose()
        material.dispose()
      }
    })
  }
}

/** The crate that fits a creature of this size, and how far to shrink one too big for any crate. */
export function fitCrate(body: CrateSize): { crate: CrateSize; squeeze: number } {
  const longest = Math.max(body.width, body.height, body.depth)
  const squeeze = Math.min(1, (CRATE.MAX_M - CRATE.MARGIN_M * 2) / longest)
  const side = (n: number) => Math.max(CRATE.MIN_M, n * squeeze + CRATE.MARGIN_M * 2)
  return {
    crate: { width: side(body.width), height: side(body.height), depth: side(body.depth) },
    squeeze,
  }
}
