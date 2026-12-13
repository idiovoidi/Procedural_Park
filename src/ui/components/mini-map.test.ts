import { describe, expect, it } from 'vitest'
import { GAME_CONFIG } from '../../core/constants'
import { MAP_SIZE } from '../../systems/terrain/terrain-height'
import { miniMapBiomes, miniMapTrack, toMiniMap } from './mini-map'

const B = { minX: -150, maxX: 150, minZ: -150, maxZ: 150 }

describe('mini-map', () => {
  it('puts the map centre in the middle and the corners at the corners', () => {
    expect(toMiniMap({ x: 0, z: 0 }, B, 150)).toEqual({ x: 75, y: 75 })
    expect(toMiniMap({ x: -150, z: -150 }, B, 150)).toEqual({ x: 0, y: 0 })
    expect(toMiniMap({ x: 150, z: 150 }, B, 150)).toEqual({ x: 150, y: 150 })
    // +x is right, +z is down.
    expect(toMiniMap({ x: 30, z: -60 }, B, 150)).toEqual({ x: 90, y: 45 })
  })

  it('keeps the dot inside the rim when the player is off the map', () => {
    expect(toMiniMap({ x: 999, z: -999 }, B, 150, 6)).toEqual({ x: 144, y: 6 })
    expect(toMiniMap({ x: 0, z: 0 }, B, 150, 6)).toEqual({ x: 75, y: 75 })
  })

  it('covers the whole hub map', () => {
    const b = GAME_CONFIG.MINIMAP_BOUNDS
    expect(b.maxX - b.minX).toBe(MAP_SIZE)
    expect(b.maxZ - b.minZ).toBe(MAP_SIZE)
  })

  it('samples the track from start to end and biomes on a grid', () => {
    const track = miniMapTrack({ getPoint: (t) => ({ x: t * 100, z: -t * 50 }) })
    expect(track[0]).toEqual({ x: 0, z: -0 })
    expect(track.at(-1)?.x).toBeCloseTo(100)
    const biomes = miniMapBiomes((x) => (x < 0 ? 'forest' : 'meadow'))
    const { min, max } = GAME_CONFIG.MINIMAP_BIOME_SAMPLE_RANGE
    expect(biomes.get(`${min},${min}`)).toBe('forest')
    expect(biomes.get(`${max},${max}`)).toBe('meadow')
  })
})
