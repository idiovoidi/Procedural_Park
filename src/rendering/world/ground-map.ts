import { type Shape, signedDistance } from '@systems/layout/footprint'
import * as THREE from 'three'
import { worldUniforms } from './world-uniforms'

/** Texels along each side: colour changes slowly, so it needs far fewer than paths do. */
const TINT_RES = 256
const MASK_RES = 768
const HEIGHT_RES = 256

/** What a stamp can change: bare earth, paving, lamplight, and how tall the grass stands. */
const CHANNEL = { earth: 0, paving: 1, lamp: 2, grass: 3 } as const
export type GroundChannel = keyof typeof CHANNEL

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))

/**
 * The land seen from above, as three small pictures the ground, grass and water shaders share.
 * Structures and the railway stamp themselves in (paths, paving, short grass, pools of light), so
 * the ground wears where people and trains go and grass never grows through a floor.
 */
export class GroundMap {
  private readonly mapSize: number
  private readonly tint = new Uint8Array(TINT_RES * TINT_RES * 4)
  private readonly mask = new Uint8Array(MASK_RES * MASK_RES * 4)
  private kept: Uint8Array | null = null
  private readonly height = new Uint16Array(HEIGHT_RES * HEIGHT_RES)
  private readonly tintTexture: THREE.DataTexture
  private readonly maskTexture: THREE.DataTexture
  private readonly heightTexture: THREE.DataTexture

  constructor(mapSize: number) {
    this.mapSize = mapSize
    const make = (
      data: Uint8Array<ArrayBuffer> | Uint16Array<ArrayBuffer>,
      size: number,
      format: THREE.PixelFormat,
      type: THREE.TextureDataType
    ) => {
      const texture = new THREE.DataTexture(data, size, size, format, type)
      texture.minFilter = THREE.LinearFilter
      texture.magFilter = THREE.LinearFilter
      return texture
    }
    this.tintTexture = make(this.tint, TINT_RES, THREE.RGBAFormat, THREE.UnsignedByteType)
    this.maskTexture = make(this.mask, MASK_RES, THREE.RGBAFormat, THREE.UnsignedByteType)
    this.heightTexture = make(this.height, HEIGHT_RES, THREE.RedFormat, THREE.HalfFloatType)
  }

  /** Paint the whole map: `paint` returns the colour, stoniness and grass height of a spot. */
  public fill(
    heightAt: (x: number, z: number) => number,
    paint: (x: number, z: number, out: THREE.Color) => { rock: number; grass: number }
  ): void {
    const color = new THREE.Color()
    const grass = new Float32Array(TINT_RES * TINT_RES)
    for (let j = 0; j < TINT_RES; j++) {
      for (let i = 0; i < TINT_RES; i++) {
        const k = j * TINT_RES + i
        const spot = paint(this.toWorld(i, TINT_RES), this.toWorld(j, TINT_RES), color)
        this.tint[k * 4] = Math.round(Math.sqrt(clamp01(color.r)) * 255)
        this.tint[k * 4 + 1] = Math.round(Math.sqrt(clamp01(color.g)) * 255)
        this.tint[k * 4 + 2] = Math.round(Math.sqrt(clamp01(color.b)) * 255)
        this.tint[k * 4 + 3] = Math.round(clamp01(spot.rock) * 255)
        grass[k] = spot.grass
      }
    }
    // The finer mask starts as the coarse grass heights, smoothed between
    const ratio = TINT_RES / MASK_RES
    for (let j = 0; j < MASK_RES; j++) {
      const fj = Math.max(0, Math.min(TINT_RES - 1.001, (j + 0.5) * ratio - 0.5))
      const j0 = Math.floor(fj)
      const tj = fj - j0
      for (let i = 0; i < MASK_RES; i++) {
        const fi = Math.max(0, Math.min(TINT_RES - 1.001, (i + 0.5) * ratio - 0.5))
        const i0 = Math.floor(fi)
        const ti = fi - i0
        const a = j0 * TINT_RES + i0
        const near = grass[a] * (1 - ti) + grass[a + 1] * ti
        const far = grass[a + TINT_RES] * (1 - ti) + grass[a + TINT_RES + 1] * ti
        const o = (j * MASK_RES + i) * 4
        this.mask[o] = 0
        this.mask[o + 1] = 0
        this.mask[o + 2] = 0
        this.mask[o + 3] = Math.round(clamp01(near * (1 - tj) + far * tj) * 255)
      }
    }
    for (let j = 0; j < HEIGHT_RES; j++) {
      for (let i = 0; i < HEIGHT_RES; i++) {
        this.height[j * HEIGHT_RES + i] = THREE.DataUtils.toHalfFloat(
          heightAt(this.toWorld(i, HEIGHT_RES), this.toWorld(j, HEIGHT_RES))
        )
      }
    }
    this.tintTexture.needsUpdate = true
    this.heightTexture.needsUpdate = true
    this.commit()
  }

  private toWorld(index: number, res: number): number {
    return ((index + 0.5) / res - 0.5) * this.mapSize
  }

  /** Visit the mask texels in a square round a point: `visit(offset, x, z)`. */
  private around(
    cx: number,
    cz: number,
    reach: number,
    visit: (offset: number, x: number, z: number) => void
  ): void {
    const texel = this.mapSize / MASK_RES
    const at = (w: number) => (w + this.mapSize / 2) / texel - 0.5
    const lo = (w: number) => Math.max(0, Math.ceil(at(w - reach)))
    const hi = (w: number) => Math.min(MASK_RES - 1, Math.floor(at(w + reach)))
    for (let j = lo(cz); j <= hi(cz); j++) {
      const z = this.toWorld(j, MASK_RES)
      for (let i = lo(cx); i <= hi(cx); i++) {
        visit((j * MASK_RES + i) * 4, this.toWorld(i, MASK_RES), z)
      }
    }
  }

  /**
   * Blend a channel toward `value` (0..1) inside a circle or rectangle, fading over `feather`
   * metres beyond its edge.
   */
  public stamp(shape: Shape, channel: GroundChannel, value: number, feather = 0.8): void {
    if (shape.type === 'path') {
      this.stampPath(shape.points, shape.halfWidth, channel, value, feather, shape.closed)
      return
    }
    const reach = (shape.type === 'circle' ? shape.r : Math.hypot(shape.w, shape.d) / 2) + feather
    const c = CHANNEL[channel]
    this.around(shape.x, shape.z, reach, (o, x, z) => {
      const k = 1 - clamp01(signedDistance(shape, x, z) / feather)
      if (k > 0) this.mask[o + c] += (value * 255 - this.mask[o + c]) * k
    })
  }

  /** The same along a line, such as a footpath or the railway. */
  public stampPath(
    points: ReadonlyArray<{ x: number; z: number }>,
    halfWidth: number,
    channel: GroundChannel,
    value: number,
    feather = 0.8,
    closed = false
  ): void {
    const c = CHANNEL[channel]
    // Work the coverage out over the whole line first, so overlapping pieces don't add up
    const cover = new Map<number, number>()
    const last = closed ? points.length : points.length - 1
    for (let s = 0; s < last; s++) {
      const a = points[s]
      const b = points[(s + 1) % points.length]
      const dx = b.x - a.x
      const dz = b.z - a.z
      const length = Math.hypot(dx, dz)
      const reach = length / 2 + halfWidth + feather
      this.around((a.x + b.x) / 2, (a.z + b.z) / 2, reach, (o, x, z) => {
        const t = length === 0 ? 0 : clamp01(((x - a.x) * dx + (z - a.z) * dz) / (length * length))
        const d = Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t)) - halfWidth
        const k = 1 - clamp01(d / feather)
        if (k > (cover.get(o) ?? 0)) cover.set(o, k)
      })
    }
    for (const [o, k] of cover) this.mask[o + c] += (value * 255 - this.mask[o + c]) * k
  }

  /** Add a soft round pool of lamplight. */
  public light(x: number, z: number, radius: number, strength = 1): void {
    this.around(x, z, radius, (o, px, pz) => {
      const d = Math.hypot(px - x, pz - z) / radius
      if (d >= 1) return
      const add = (1 - d) * (1 - d) * strength * 255
      this.mask[o + CHANNEL.lamp] = Math.min(255, this.mask[o + CHANNEL.lamp] + add)
    })
  }

  /** Remember the ground as it is now, for `restore` to go back to. Returns what it kept. */
  public keep(): Uint8Array {
    this.kept = this.mask.slice()
    this.commit()
    return this.kept
  }

  /** Take back every stamp made since the last `keep`, or since an earlier one it returned. */
  public restore(kept: Uint8Array | null = this.kept): void {
    if (kept) this.mask.set(kept)
  }

  /** A channel's value (0..1) at a point, for placement rules and tests. */
  public read(x: number, z: number, channel: GroundChannel): number {
    const at = (w: number) =>
      Math.max(0, Math.min(MASK_RES - 1, Math.floor((w / this.mapSize + 0.5) * MASK_RES)))
    return this.mask[(at(z) * MASK_RES + at(x)) * 4 + CHANNEL[channel]] / 255
  }

  /** Send the stamps to the graphics card. */
  public commit(): void {
    this.maskTexture.needsUpdate = true
  }

  /** Make this the ground every world shader reads. */
  public show(): void {
    worldUniforms.uGroundTint.value = this.tintTexture
    worldUniforms.uGroundMask.value = this.maskTexture
    worldUniforms.uGroundHeight.value = this.heightTexture
    worldUniforms.uMapSize.value = this.mapSize
  }

  public dispose(): void {
    this.tintTexture.dispose()
    this.maskTexture.dispose()
    this.heightTexture.dispose()
  }
}
