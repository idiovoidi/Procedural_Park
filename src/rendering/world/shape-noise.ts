/** Noise for shaping meshes while they are built. */

function hash(x: number, y: number, z: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453
  return (n - Math.floor(n)) * 2 - 1
}

/** Smooth 3D noise, about -1 to 1. */
export function noise3(x: number, y: number, z: number): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const iz = Math.floor(z)
  const u = (x - ix) ** 2 * (3 - 2 * (x - ix))
  const v = (y - iy) ** 2 * (3 - 2 * (y - iy))
  const w = (z - iz) ** 2 * (3 - 2 * (z - iz))
  const along = (dy: number, dz: number) =>
    hash(ix, iy + dy, iz + dz) * (1 - u) + hash(ix + 1, iy + dy, iz + dz) * u
  const near = along(0, 0) * (1 - v) + along(1, 0) * v
  const far = along(0, 1) * (1 - v) + along(1, 1) * v
  return near * (1 - w) + far * w
}

/** Several sizes of noise on top of each other, about -1 to 1. */
export function fbm3(x: number, y: number, z: number, octaves: number): number {
  let sum = 0
  let amp = 0.5
  let scale = 1
  for (let o = 0; o < octaves; o++) {
    sum += noise3(x * scale + o * 17, y * scale + o * 5, z * scale) * amp
    amp *= 0.5
    scale *= 2.03
  }
  return sum
}
