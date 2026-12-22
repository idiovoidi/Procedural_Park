import { createRng, noise2D } from './noise-utils'
import type { BiomeType } from './types'

/**
 * Work out which biome each cell of the map is, from how high it lies and two slow noise fields.
 * `lean` lets a map favour its own kinds (see the themes in `src/rendering/world/themes.ts`).
 */
export function generateBiomeMap(
  heightMap: number[][],
  resolution: number,
  seed: number,
  lean?: (natural: BiomeType, height: number, noise: number) => BiomeType
): BiomeType[][] {
  const rand = createRng(seed)
  const biomeMap: BiomeType[][] = []

  for (let x = 0; x < resolution; x++) {
    biomeMap[x] = []
    for (let z = 0; z < resolution; z++) {
      const height = heightMap[x][z]
      const moisture = noise2D(x * 0.04, z * 0.04)
      const temperature = noise2D(x * 0.03 + 100, z * 0.03 + 100)

      let biome: BiomeType

      if (height > 4.5) {
        biome = rand() > 0.75 ? 'crystal_cave' : 'rocky'
      } else if (height > 2.5) {
        biome = temperature > 0 ? 'rocky' : 'forest'
      } else if (height < -0.5) {
        biome = 'wetland'
      } else if (moisture > -0.12) {
        biome = 'forest'
      } else {
        biome = 'meadow'
      }

      // Add some floating islands at high altitudes
      if (height > 5.5 && rand() > 0.8) {
        biome = 'floating_islands'
      }

      if (lean) biome = lean(biome, height, noise2D(x * 0.09 + 50, z * 0.09 + 20) * 0.5 + 0.5)
      biomeMap[x][z] = biome
    }
  }

  return biomeMap
}
