import { Kit } from '@rendering/world/kit'
import { pieceRand, STUFF, stick, stone, strand } from '@rendering/world/nests/pieces'
import { movingSurfaceMaterial } from '@rendering/world/surface-material'
import type { RegionId } from '@systems/evolution'
import type { CraftId } from '@systems/nests'
import * as THREE from 'three'
import type { Body } from './herd'
import type { HomeView } from './homes'
import type { Spot } from './ways'

/** How building looks to somebody watching. Distances in metres, times in seconds. */
export const BUILDING = {
  /** How likely a rested grown one is to work on a home that needs it, and how many at once. */
  LIKELY: 0.65,
  AT_ONCE: 4,
  /** How far out they go for something to build with. */
  FETCH_M: [6, 13],
  GATHER_S: 2.2,
  PLACE_S: 1.7,
  /** The part of placing it after which the load leaves the builder for its place. */
  LET_GO: 0.45,
} as const

/** What each craft carries home. Made once for each region, and shared by all who carry it. */
const LOADS: Record<CraftId, (kit: Kit, region: RegionId, rand: () => number) => void> = {
  weave: (kit, region, rand) => {
    for (let i = 0; i < 6; i++) {
      const off = () => (rand() - 0.5) * 0.12
      strand(
        kit,
        [
          [-0.42 - rand() * 0.14, off() - 0.05, off()],
          [0, off() * 0.4, off() * 0.4],
          [0.42 + rand() * 0.14, off() - 0.05, off()],
        ],
        0.016,
        STUFF[region].twig[i % 3]
      )
    }
  },
  lodge: (kit, region) => {
    stick(kit, [-0.62, 0, 0], [0.62, 0.03, 0], 0.085, STUFF[region].wood, {
      sides: 7,
      thin: 0.8,
      cut: STUFF[region].cut,
    })
    stick(kit, [0.18, 0.04, 0], [0.4, 0.22, 0.06], 0.03, STUFF[region].wood)
  },
  hut: (kit, region) => {
    for (const [y, z, long] of [
      [0, 0, 0.75],
      [0.05, 0.07, 0.68],
      [-0.03, 0.08, 0.6],
    ]) {
      stick(kit, [-long, y, z], [long, y + 0.03, z], 0.036, STUFF[region].wood, {
        cut: STUFF[region].cut,
      })
    }
  },
  burrow: (kit, region, rand) =>
    stone(kit, [0.28, 0.23, 0.26], [0, 0, 0], [0.2, 0.4, 0], STUFF[region].earth, rand, {
      surface: 'gravel',
    }),
  spire: (kit, region, rand) =>
    stone(kit, [0.26, 0.24, 0.25], [0, 0, 0], [0, 0.3, 0.2], STUFF[region].earth, rand, {
      surface: 'plaster',
    }),
  cairn: (kit, region, rand) =>
    stone(kit, [0.44, 0.27, 0.32], [0, 0, 0], [0, 0.2, 0], STUFF[region].stone, rand),
}

const shapes = new Map<string, THREE.BufferGeometry>()

function loadFor(craft: CraftId, region: RegionId): THREE.Mesh {
  const key = `${craft}.${region}`
  let shape = shapes.get(key)
  if (!shape) {
    const kit = new Kit()
    LOADS[craft](kit, region, pieceRand(7, 0))
    shape = kit.geometry()
    shapes.set(key, shape)
  }
  const mesh = new THREE.Mesh(shape, movingSurfaceMaterial())
  mesh.name = 'Load'
  mesh.castShadow = true
  return mesh
}

const _at = new THREE.Vector3()
const _to = new THREE.Vector3()
const _scale = new THREE.Vector3()

/** Moves a builder: `walk` returns true once it is there. */
export type Legs = {
  walk: (to: Spot) => boolean
  face: (to: Spot) => void
}

/**
 * One thing brought to one home: out to where the stuff lies, back with it, and up into its place.
 * It is one of the jobs a creature can have, and knows nothing of the others.
 */
export class BuildJob {
  public readonly home: HomeView
  private readonly from: Spot
  private step: 'fetch' | 'gather' | 'carry' | 'place' = 'fetch'
  private left = 0
  /** Seconds on the way to where it is going. */
  public spent = 0
  private load: THREE.Mesh | null = null
  private readonly start = new THREE.Vector3()

  constructor(home: HomeView, from: Spot) {
    this.home = home
    this.from = from
  }

  /** What it is doing, for whoever wants to look. */
  public get doing(): string {
    return this.step
  }

  /** Get on with it. Returns true when the job is over, done or not. */
  public run(body: Body, legs: Legs, dt: number): boolean {
    const { drive } = body
    if (this.home.gone) return true
    if (this.step === 'fetch') {
      if (!legs.walk(this.from)) return false
      this.step = 'gather'
      this.left = BUILDING.GATHER_S
    } else if (this.step === 'gather') {
      drive.crouch = 0.45
      drive.state = 'curious'
      drive.tired = 0.6
      this.left -= dt
      if (this.left > 0) return false
      drive.tired = 0
      this.pickUp(body)
      this.step = 'carry'
    } else if (this.step === 'carry') {
      if (!legs.walk(this.home.standAt())) return false
      this.step = 'place'
      this.left = BUILDING.PLACE_S
    } else return this.place(body, legs, dt)
    return false
  }

  private pickUp({ creature, member }: Body): void {
    const load = loadFor(this.home.look.craft, this.home.look.region)
    const grip = creature.group.getObjectByName('grip') ?? creature.group
    grip.add(load)
    grip.updateWorldMatrix(true, false)
    grip.getWorldScale(_scale)
    // As big as suits the builder, whatever it hangs from is scaled by
    const size = 0.6 + 0.75 * this.home.look.style.scale
    load.scale.setScalar(size / Math.max(1e-3, _scale.x))
    load.rotation.set(0, ((member.seed % 5) - 2) * 0.09, ((member.seed % 3) - 1) * 0.08)
    this.load = load
  }

  /** It reaches out, lets go, and the piece finds its place. */
  private place({ drive }: Body, legs: Legs, dt: number): boolean {
    const { home, load } = this
    home.aim(_to)
    legs.face({ x: _to.x, z: _to.z })
    this.left -= dt
    const t = 1 - Math.max(0, this.left) / BUILDING.PLACE_S
    // Down for the low ones, up on its toes for the high ones
    drive.crouch =
      _to.y - home.group.position.y < 0.7 ? 0.5 * Math.sin(Math.PI * Math.min(1, t)) : 0
    drive.state = 'curious'
    if (load && t > BUILDING.LET_GO) {
      if (load.parent !== home.group.parent && home.group.parent) {
        home.group.parent.attach(load)
        this.start.copy(load.position)
      }
      const s = Math.min(1, (t - BUILDING.LET_GO) / (1 - BUILDING.LET_GO))
      const ease = s * s * (3 - 2 * s)
      load.position.lerpVectors(this.start, _at.copy(_to), ease)
      load.position.y += Math.sin(Math.PI * ease) * 0.18
    }
    if (this.left > 0) return false
    home.place()
    this.drop()
    return true
  }

  /** Whatever it was carrying is left behind. */
  public drop(): void {
    this.load?.removeFromParent()
    this.load = null
  }
}
