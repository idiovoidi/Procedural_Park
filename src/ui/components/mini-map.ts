import { BIOME_COLORS, GAME_CONFIG } from '@core/constants'
import type * as THREE from 'three'

export interface MapBounds {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
}

/** Edge gap (px) that keeps the player dot fully inside the map. */
const DOT_MARGIN = 6

/**
 * Where a world point lands on a square map of `size` px covering `bounds`. With `margin`, the
 * result is kept that far inside the edges, so a player off the map still shows at its rim.
 */
export function toMiniMap(
  point: { x: number; z: number },
  bounds: MapBounds,
  size: number,
  margin?: number
): { x: number; y: number } {
  const x = ((point.x - bounds.minX) / (bounds.maxX - bounds.minX)) * size
  const y = ((point.z - bounds.minZ) / (bounds.maxZ - bounds.minZ)) * size
  if (margin === undefined) return { x, y }
  const clamp = (v: number) => Math.max(margin, Math.min(size - margin, v))
  return { x: clamp(x), y: clamp(y) }
}

export class MiniMap {
  private miniMapCanvas: HTMLCanvasElement
  private miniMapCtx: CanvasRenderingContext2D | null
  private playerDot: HTMLDivElement
  private lastDot = ''

  constructor() {
    this.miniMapCanvas = document.getElementById('mini-map-canvas') as HTMLCanvasElement
    this.miniMapCtx = this.miniMapCanvas?.getContext('2d') || null
    this.playerDot = document.getElementById('player-dot') as HTMLDivElement

    this.initialize()
  }

  private initialize() {
    // Ensure we have a valid canvas and context
    if (!this.miniMapCanvas || !this.miniMapCtx) {
      console.warn('Mini-map canvas not found, skipping initialization')
      return
    }

    // Set up the mini-map canvas with proper scaling
    const dpr = window.devicePixelRatio || 1
    this.miniMapCanvas.width = GAME_CONFIG.MINIMAP_SIZE * dpr
    this.miniMapCanvas.height = GAME_CONFIG.MINIMAP_SIZE * dpr
    this.miniMapCtx.scale(dpr, dpr)

    // Initial clear
    this.clear()
  }

  private clear() {
    if (!this.miniMapCtx) return
    this.miniMapCtx.fillStyle = BIOME_COLORS.default
    this.miniMapCtx.fillRect(0, 0, GAME_CONFIG.MINIMAP_SIZE, GAME_CONFIG.MINIMAP_SIZE)
  }

  /** Redraws the whole map: the background and the player dot. */
  public update(
    playerPosition: { x: number; z: number },
    pathPoints: THREE.Vector3[],
    biomes?: Map<string, string>
  ) {
    this.drawBackground(pathPoints, biomes)
    this.setPlayerPosition(playerPosition)
  }

  /** Draws what does not move (biomes and the ride track). Call once, or when they change. */
  public drawBackground(
    pathPoints: ReadonlyArray<{ x: number; z: number }>,
    biomes?: Map<string, string>
  ) {
    if (!this.miniMapCanvas || !this.miniMapCtx) return
    this.clear()
    const bounds = GAME_CONFIG.MINIMAP_BOUNDS
    const mapSize = GAME_CONFIG.MINIMAP_SIZE
    if (biomes) this.drawBiomes(biomes, bounds, mapSize)
    this.drawPath(pathPoints, bounds, mapSize)
  }

  /** Moves the player dot. Cheap: call every frame. */
  public setPlayerPosition(playerPosition: { x: number; z: number }) {
    if (!this.playerDot) return
    const { x, y } = toMiniMap(
      playerPosition,
      GAME_CONFIG.MINIMAP_BOUNDS,
      GAME_CONFIG.MINIMAP_SIZE,
      DOT_MARGIN
    )
    const key = `${Math.round(x)},${Math.round(y)}`
    if (key === this.lastDot) return
    this.lastDot = key
    // In per cent, because the map is shown smaller than it is drawn on small screens.
    this.playerDot.style.left = `${(x / GAME_CONFIG.MINIMAP_SIZE) * 100}%`
    this.playerDot.style.top = `${(y / GAME_CONFIG.MINIMAP_SIZE) * 100}%`
  }

  /** One pixel a sample, drawn up smoothly, so the land reads as patches instead of squares. */
  private drawBiomes(biomes: Map<string, string>, bounds: MapBounds, mapSize: number) {
    const { min, max } = GAME_CONFIG.MINIMAP_BIOME_SAMPLE_RANGE
    const step = GAME_CONFIG.MINIMAP_BIOME_SAMPLE_STEP
    const side = Math.floor((max - min) / step) + 1
    const small = document.createElement('canvas')
    small.width = side
    small.height = side
    const ctx = small.getContext('2d')
    if (!this.miniMapCtx || !ctx) return
    for (const [position, biome] of biomes) {
      const [x, z] = position.split(',').map(Number)
      ctx.fillStyle = BIOME_COLORS[biome] ?? (biome.startsWith('#') ? biome : BIOME_COLORS.default)
      ctx.fillRect(Math.round((x - min) / step), Math.round((z - min) / step), 1, 1)
    }
    const from = toMiniMap({ x: min - step / 2, z: min - step / 2 }, bounds, mapSize)
    const to = toMiniMap({ x: max + step / 2, z: max + step / 2 }, bounds, mapSize)
    this.miniMapCtx.imageSmoothingEnabled = true
    this.miniMapCtx.drawImage(small, from.x, from.y, to.x - from.x, to.y - from.y)
  }

  private drawPath(
    pathPoints: ReadonlyArray<{ x: number; z: number }>,
    bounds: MapBounds,
    mapSize: number
  ) {
    if (!this.miniMapCtx || pathPoints.length < 2) return

    this.miniMapCtx.beginPath()
    pathPoints.forEach((point, i) => {
      const p = toMiniMap(point, bounds, mapSize)
      if (i === 0) this.miniMapCtx?.moveTo(p.x, p.y)
      else this.miniMapCtx?.lineTo(p.x, p.y)
    })
    // A dark line under a pale one reads over every kind of ground.
    for (const [colour, width] of [
      ['#142419', 5],
      ['#f3eedb', 2],
    ] as const) {
      this.miniMapCtx.strokeStyle = colour
      this.miniMapCtx.lineWidth = width
      this.miniMapCtx.stroke()
    }
  }
}

/** Points along the ride track, spaced by MINIMAP_PATH_STEP of its length. */
export function miniMapTrack(curve: {
  getPoint(t: number): { x: number; z: number }
}): Array<{ x: number; z: number }> {
  const step = GAME_CONFIG.MINIMAP_PATH_STEP
  const points: Array<{ x: number; z: number }> = []
  for (let t = 0; t <= 1 + 1e-9; t += step) {
    const p = curve.getPoint(Math.min(1, t))
    points.push({ x: p.x, z: p.z })
  }
  return points
}

/** Biomes (or #rrggbb colours) on a grid, keyed "x,z", for the mini-map background. */
export function miniMapBiomes(biomeAt: (x: number, z: number) => string): Map<string, string> {
  const { min, max } = GAME_CONFIG.MINIMAP_BIOME_SAMPLE_RANGE
  const step = GAME_CONFIG.MINIMAP_BIOME_SAMPLE_STEP
  const biomes = new Map<string, string>()
  for (let x = min; x <= max; x += step) {
    for (let z = min; z <= max; z += step) biomes.set(`${x},${z}`, biomeAt(x, z))
  }
  return biomes
}
