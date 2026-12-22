import * as THREE from 'three'

const SIZE = 256

/** Smooth value noise that repeats every `period` lattice cells, 0..1. */
function tiledNoise(x: number, y: number, period: number, salt: number): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const u = fx * fx * (3 - 2 * fx)
  const v = fy * fy * (3 - 2 * fy)
  const hash = (cx: number, cy: number) => {
    const h = Math.imul((cx % period) + salt * 57, 374761393) ^ Math.imul(cy % period, 668265263)
    const m = Math.imul(h ^ (h >>> 13), 1274126177)
    return ((m ^ (m >>> 16)) >>> 0) / 4294967295
  }
  const top = hash(ix, iy) * (1 - u) + hash(ix + 1, iy) * u
  const bottom = hash(ix, iy + 1) * (1 - u) + hash(ix + 1, iy + 1) * u
  return top * (1 - v) + bottom * v
}

function fbm(x: number, y: number, period: number, octaves: number, salt: number): number {
  let sum = 0
  let total = 0
  let amp = 1
  for (let o = 0; o < octaves; o++) {
    const p = period << o
    sum += tiledNoise(x * p, y * p, p, salt + o) * amp
    total += amp
    amp *= 0.5
  }
  return sum / total
}

let shared: THREE.DataTexture | null = null

/**
 * One small repeating texture every surface in the world reads its detail from, so nothing has to
 * be downloaded and no shader has to work noise out for itself. Channels: broad blotches, fine
 * grain, soft ridges, speckle.
 */
export function noiseTexture(): THREE.DataTexture {
  if (shared) return shared
  const data = new Uint8Array(SIZE * SIZE * 4)
  // Spread each channel over the full range, so shaders can rely on 0.5 being the middle
  const widen = (v: number) => Math.max(0, Math.min(255, Math.round(((v - 0.5) * 1.7 + 0.5) * 255)))
  for (let j = 0; j < SIZE; j++) {
    for (let i = 0; i < SIZE; i++) {
      const x = i / SIZE
      const y = j / SIZE
      const o = (j * SIZE + i) * 4
      data[o] = widen(fbm(x, y, 4, 5, 1))
      data[o + 1] = widen(fbm(x, y, 24, 3, 11))
      data[o + 2] = Math.round((1 - Math.abs(fbm(x, y, 6, 4, 23) * 2 - 1)) * 255)
      data[o + 3] = widen(fbm(x, y, 64, 2, 31))
    }
  }
  shared = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat)
  shared.wrapS = THREE.RepeatWrapping
  shared.wrapT = THREE.RepeatWrapping
  shared.minFilter = THREE.LinearMipmapLinearFilter
  shared.magFilter = THREE.LinearFilter
  shared.generateMipmaps = true
  shared.anisotropy = 4
  shared.needsUpdate = true
  return shared
}
