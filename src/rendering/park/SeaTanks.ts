import { GAME_CONFIG } from '@core/constants'
import type { Random } from '@core/types'
import { Kit, PAINT } from '@rendering/world/kit'
import { type PropKind, propGeometry, propMaterial } from '@rendering/world/plant-library'
import { surfaceMaterial } from '@rendering/world/surface-material'
import { BUMP_GLSL, patchMaterial } from '@rendering/world/world-uniforms'
import { createSeededRandom, type Genome, hashSeed } from '@systems/creatures/genome'
import type { Swims } from '@systems/creatures/types'
import { type Cell, clampToPen } from '@systems/park'
import { swimsIn, type Water } from '@systems/sea/SeaLife'
import * as THREE from 'three'

const CELL = GAME_CONFIG.PARK.CELL_SIZE_M
const { HEIGHT_M, WALL_INSET_M, CORALS_PER_CELL } = GAME_CONFIG.PARK.SEA_TANK
/** How far under the rim the water stands. */
const FREEBOARD = 0.14
/** How deep the sand lies on the floor. */
const BED = 0.07

const GARDEN: ReadonlyArray<readonly [kind: PropKind, size: number]> = [
  ['brain-coral', 0.5],
  ['staghorn', 0.55],
  ['seagrass', 0.75],
  ['tube-sponge', 0.5],
  ['anemone', 0.8],
  ['sea-fan', 0.55],
]

interface Tank {
  key: string
  group: THREE.Group
  own: THREE.BufferGeometry[]
  water: Water
}

/**
 * Glass tanks for creatures of the sea. A pond in a pen where one lives is built up into a tank:
 * glass walls round the deep water, filled to the brim, with a little reef on its floor. Nothing
 * is saved: take the creature away and the pond is a pond again.
 */
export class SeaTanks {
  private readonly scene: THREE.Object3D
  private readonly heightAt: (x: number, z: number) => number
  private readonly tanks = new Map<string, Tank>()

  constructor(scene: THREE.Object3D, heightAt: (x: number, z: number) => number) {
    this.scene = scene
    this.heightAt = heightAt
  }

  /** Stand a tank on each pen's deep water, and take the others down. */
  public sync(wanted: ReadonlyMap<string, readonly Cell[]>): void {
    for (const [id, tank] of this.tanks) {
      if (wanted.get(id)?.length) continue
      this.empty(tank)
      this.tanks.delete(id)
    }
    for (const [id, cells] of wanted) {
      const key = cells.map(({ x, z }) => `${x},${z}`).join(' ')
      const before = this.tanks.get(id)
      if (!cells.length || before?.key === key) continue
      if (before) this.empty(before)
      this.tanks.set(id, this.build(key, cells))
    }
  }

  public setVisible(visible: boolean): void {
    for (const { group } of this.tanks.values()) group.visible = visible
  }

  /** The way a creature swims in a pen's tank. */
  public swimsIn(penId: string, genome: Genome, rand: Random): Swims | undefined {
    const tank = this.tanks.get(penId)
    return tank && swimsIn(tank.water, genome, rand)
  }

  private build(key: string, cells: readonly Cell[]): Tank {
    const inside = new Set(cells.map((c) => `${c.x},${c.z}`))
    const has = (x: number, z: number) => inside.has(`${x},${z}`)
    const ground = cells.map((c) => this.heightAt((c.x + 0.5) * CELL, (c.z + 0.5) * CELL))
    const [low, high] = [Math.min(...ground), Math.max(...ground)]
    const top = high + HEIGHT_M
    const level = top - FREEBOARD

    const frame = new Kit()
    const glass = new Sheets()
    for (const { x, z } of cells) {
      for (const [dx, dz] of SIDES) {
        if (has(x + dx, z + dz)) continue
        // Along the wall, a quarter turn from the way it faces
        const [ax, az] = [-dz, dx]
        /** How far the wall runs past the middle of its cell, toward either end. */
        const run = (way: number) => {
          const beside = has(x + ax * way, z + az * way)
          if (!beside) return CELL / 2 - WALL_INSET_M
          return has(x + ax * way + dx, z + az * way + dz) ? CELL / 2 + WALL_INSET_M : CELL / 2
        }
        const [back, ahead] = [run(-1), run(1)]
        const out = CELL / 2 - WALL_INSET_M
        const cx = (x + 0.5) * CELL + dx * out
        const cz = (z + 0.5) * CELL + dz * out
        const [from, to] = [
          [cx - ax * back, cz - az * back],
          [cx + ax * ahead, cz + az * ahead],
        ]
        glass.wall(from, to, [dx, dz], low - 0.1, level)
        const middle = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]
        const long = back + ahead
        const yaw = Math.atan2(dx, dz)
        const rail = (y: number, tall: number, deep: number, hex: number, wood: boolean) =>
          frame.box(
            [long + deep, tall, deep],
            { at: [middle[0], y, middle[1]], turn: [0, yaw, 0] },
            hex,
            wood ? 'planks' : 'metal'
          )
        rail(low + 0.1, 0.42, 0.2, PAINT.darkOak, true)
        rail(low + 0.33, 0.05, 0.24, PAINT.brass, false)
        rail(top, 0.12, 0.17, PAINT.darkOak, true)
        rail(top + 0.075, 0.035, 0.2, PAINT.brass, false)
        for (const [end, way] of [
          [from, -1],
          [to, 1],
        ] as const) {
          const corner =
            has(x + ax * way, z + az * way) === has(x + ax * way + dx, z + az * way + dz)
          if (!corner && way < 0) continue
          const wide = corner ? 0.15 : 0.07
          frame.box(
            [wide, top - low, wide],
            { at: [end[0], (top + low) / 2, end[1]], turn: [0, yaw, 0] },
            corner ? PAINT.darkOak : PAINT.iron,
            corner ? 'planks' : 'metal'
          )
        }
      }
    }

    const group = new THREE.Group()
    group.name = 'SeaTank'
    const own: THREE.BufferGeometry[] = []
    const add = (geometry: THREE.BufferGeometry, material: THREE.Material, order: number) => {
      const mesh = new THREE.Mesh(geometry, material)
      mesh.renderOrder = order
      group.add(mesh)
      own.push(geometry)
      return mesh
    }
    const posts = add(frame.geometry(), surfaceMaterial(), 0)
    posts.castShadow = true
    posts.receiveShadow = true
    // Far walls first, then the water's top, then the near walls
    const walls = glass.geometry()
    add(walls, waterMaterial('far'), 5)
    const surface = new Sheets()
    const bed = new Sheets()
    for (const { x, z } of cells) {
      surface.top(x, z, level, has)
      bed.top(x, z, high + BED, has)
    }
    add(bed.geometry(), waterMaterial('bed'), 0).receiveShadow = true
    add(surface.geometry(), waterMaterial('top'), 6)
    group.add(new THREE.Mesh(walls, waterMaterial('near')))
    group.children[group.children.length - 1].renderOrder = 7
    this.plant(group, cells)
    this.scene.add(group)

    const margin = WALL_INSET_M + 0.45
    return {
      key,
      group,
      own,
      water: {
        floorAt: this.heightAt,
        level,
        within: (x, z) => clampToPen(cells, x, z, margin),
      },
    }
  }

  /** A few corals and tufts of seagrass, the same ones every time. */
  private plant(group: THREE.Group, cells: readonly Cell[]): void {
    const spots = new Map<string, { kind: PropKind; variant: number; at: THREE.Matrix4[] }>()
    const [q, up] = [new THREE.Quaternion(), new THREE.Vector3(0, 1, 0)]
    for (const cell of cells) {
      const rand = createSeededRandom(hashSeed(cell.x * 7919 + cell.z, 0x7265))
      for (let i = 0; i < CORALS_PER_CELL; i++) {
        const [kind, size] = GARDEN[Math.floor(rand() * GARDEN.length)]
        const at = clampToPen(
          cells,
          (cell.x + rand()) * CELL,
          (cell.z + rand()) * CELL,
          WALL_INSET_M + 0.35
        )
        const variant = Math.floor(rand() * 2)
        const key = `${kind}:${variant}`
        const spot = spots.get(key) ?? { kind, variant, at: [] }
        spots.set(key, spot)
        spot.at.push(
          new THREE.Matrix4().compose(
            new THREE.Vector3(at.x, this.heightAt(at.x, at.z), at.z),
            q.setFromAxisAngle(up, rand() * Math.PI * 2),
            new THREE.Vector3().setScalar(size * (0.7 + rand() * 0.5))
          )
        )
      }
    }
    for (const { kind, variant, at } of spots.values()) {
      const mesh = new THREE.InstancedMesh(
        propGeometry(kind, variant, true),
        propMaterial(kind),
        at.length
      )
      at.forEach((m, i) => {
        mesh.setMatrixAt(i, m)
      })
      mesh.computeBoundingSphere()
      group.add(mesh)
    }
  }

  private empty({ group, own }: Tank): void {
    group.removeFromParent()
    for (const child of group.children) {
      if (child instanceof THREE.InstancedMesh) child.dispose()
    }
    for (const geometry of own) geometry.dispose()
  }

  public dispose(): void {
    for (const tank of this.tanks.values()) this.empty(tank)
    this.tanks.clear()
  }
}

const SIDES = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const

/** Flat sheets of glass and water. `depth` is how far under the surface each corner is (metres). */
class Sheets {
  private readonly position: number[] = []
  private readonly normal: number[] = []
  private readonly depth: number[] = []
  private readonly index: number[] = []

  private quad(corners: number[][], n: number[], depth: number[]): void {
    const first = this.position.length / 3
    corners.forEach((p, i) => {
      this.position.push(...p)
      this.normal.push(...n)
      this.depth.push(depth[i])
    })
    this.index.push(first, first + 1, first + 2, first, first + 2, first + 3)
  }

  public wall(a: number[], b: number[], n: readonly number[], low: number, high: number): void {
    this.quad(
      [
        [b[0], low, b[1]],
        [a[0], low, a[1]],
        [a[0], high, a[1]],
        [b[0], high, b[1]],
      ],
      [n[0], 0, n[1]],
      [high - low, high - low, 0, 0]
    )
  }

  /** One cell of the surface, drawn in from the sides that meet a wall. */
  public top(x: number, z: number, y: number, has: (x: number, z: number) => boolean): void {
    const inset = (dx: number, dz: number) => (has(x + dx, z + dz) ? 0 : WALL_INSET_M)
    const [x0, x1] = [x * CELL + inset(-1, 0), (x + 1) * CELL - inset(1, 0)]
    const [z0, z1] = [z * CELL + inset(0, -1), (z + 1) * CELL - inset(0, 1)]
    this.quad(
      [
        [x0, y, z1],
        [x1, y, z1],
        [x1, y, z0],
        [x0, y, z0],
      ],
      [0, 1, 0],
      [0, 0, 0, 0]
    )
  }

  public geometry(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3))
    geometry.setAttribute('depth', new THREE.Float32BufferAttribute(this.depth, 1))
    geometry.setIndex(this.index)
    return geometry
  }
}

type Sheet = 'near' | 'far' | 'top' | 'bed'
const materials = new Map<Sheet, THREE.MeshStandardMaterial>()

/** Water seen through glass: bluer the deeper you look, with light rippling through it. */
function waterMaterial(sheet: Sheet): THREE.MeshStandardMaterial {
  let material = materials.get(sheet)
  if (material) return material
  const flat = sheet === 'top' || sheet === 'bed'
  material = patchMaterial(
    new THREE.MeshStandardMaterial({
      transparent: sheet !== 'bed',
      depthWrite: sheet === 'bed',
      // Over the pond it covers, which is itself laid over the ground
      polygonOffset: sheet === 'bed',
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
      roughness: sheet === 'bed' ? 1 : 0.06,
      envMapIntensity: sheet === 'far' || sheet === 'bed' ? 0.2 : 1.6,
      side: sheet === 'far' ? THREE.BackSide : sheet === 'top' ? THREE.DoubleSide : THREE.FrontSide,
    }),
    `tank-${sheet}`,
    {
      vertexHead: 'attribute float depth;\nvarying float vDepth;\nvarying vec3 vWorld;',
      vertex: {
        begin_vertex: 'vDepth = depth;\nvWorld = (modelMatrix * vec4(position, 1.0)).xyz;',
      },
      fragmentHead: `
uniform sampler2D uNoise;
uniform float uTime;
uniform float uNight;
varying float vDepth;
varying vec3 vWorld;
float tRipple;
${BUMP_GLSL}`,
      fragment: {
        color_fragment: `{
          float down = clamp(vDepth / ${HEIGHT_M.toFixed(2)}, 0.0, 1.0);
          vec2 p = ${flat ? 'vWorld.xz' : 'vec2(vWorld.x + vWorld.z, vWorld.y * 0.35)'};
          float a = texture2D(uNoise, p * 0.21 + uTime * vec2(0.011, 0.017)).r;
          float b = texture2D(uNoise, p * 0.34 - uTime * vec2(0.013, 0.009)).r;
          tRipple = pow(1.0 - min(1.0, abs(a - b) * 5.0), 3.0);
          diffuseColor.rgb = mix(vec3(0.05, 0.42, 0.5), vec3(0.01, 0.12, 0.22), down);
          diffuseColor.a = ${{ near: 'mix(0.16, 0.3, down)', far: 'mix(0.42, 0.72, down)', top: '0.42', bed: '1.0' }[sheet]};
          ${sheet === 'top' ? 'tRipple *= 0.5;' : ''}
          ${
            sheet === 'bed'
              ? `float grain = texture2D(uNoise, p * 0.9).g;
          diffuseColor.rgb = mix(vec3(0.3, 0.36, 0.3), vec3(0.56, 0.58, 0.46), grain) * (0.8 + 0.5 * a);`
              : ''
          }
        }`,
        ...(sheet === 'top'
          ? {
              normal_fragment_maps:
                'normal = worldBump(normal, -vViewPosition, tRipple * 0.035, 0.5, faceDirection);',
            }
          : {}),
        // Light that has come down through the water, and at night a glow of its own
        emissivemap_fragment: `{
          float lit = exp(-vDepth * 0.5);
          totalEmissiveRadiance += vec3(0.06, 0.34, 0.4) * ${{ far: '1.0', bed: '0.35', near: '0.25', top: '0.4' }[sheet]}
            * mix(0.35 + 0.8 * tRipple * lit, 0.75 + 0.7 * tRipple * lit, uNight);
        }`,
      },
    }
  )
  materials.set(sheet, material)
  return material
}
