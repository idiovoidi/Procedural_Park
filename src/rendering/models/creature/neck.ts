/**
 * The neck of a sculpted body: a tapered tube from the top of the chest up into the skull, and
 * a throat that flares it into the underside of the head, melted into the body's field so the
 * head grows out of the body with no seam. The skull itself stays its own object (it carries
 * the eyes, mouth and ornaments), and covers the end of the neck. See docs/design/creatures.md.
 *
 * Pure maths, no Three.js, so it runs in tests.
 */

import {
  type Box,
  type Ellipsoid,
  type Sdf,
  sdEllipsoid,
  sdTaperedCapsule,
  smoothUnion,
} from './sdf'

type Vec3 = [number, number, number]

export type Neck = {
  /** Where the tube starts, inside the chest, and where it ends, inside the skull. */
  start: Vec3
  end: Vec3
  startRadius: number
  endRadius: number
  /** Flares the tube into the underside of the head; sits almost wholly inside the skull. */
  throat: Ellipsoid
  /** How wide the fillet is where the neck meets the body. */
  blend: number
}

/**
 * Size and place the neck from the chest ellipsoid, the head's center and the skull's radii,
 * all in the body's frame. `thickness` (about 0.8 to 1.2) is the creature's own roll, and
 * `minRadius` keeps the tube a few grid cells thick so it never meshes with holes.
 */
export function neckFor(
  chest: Ellipsoid,
  head: Vec3,
  skull: { rx: number; ry: number; rz: number },
  thickness: number,
  minRadius: number
): Neck {
  const [cx, cy, cz] = chest.center
  const [crx, cry, crz] = chest.radius
  const start: Vec3 = [cx, cy + 0.45 * cry, cz + 0.55 * crz]
  const end: Vec3 = [head[0], head[1] - 0.15 * skull.ry, head[2] - 0.2 * skull.rz]
  const startRadius = Math.max(minRadius, 0.5 * thickness * Math.min(crx, cry))
  // A big head on a slim body widens the neck a little toward the top, never more
  const endRadius = Math.max(
    minRadius,
    Math.min(0.62 * thickness * Math.min(skull.rx, skull.ry), 1.15 * startRadius)
  )
  return {
    start,
    end,
    startRadius,
    endRadius,
    throat: {
      center: [head[0], head[1] - 0.25 * skull.ry, head[2] - 0.15 * skull.rz],
      radius: [0.7 * skull.rx, 0.65 * skull.ry, 0.7 * skull.rz],
    },
    blend: 0.8 * startRadius,
  }
}

/** The neck's own field: the tube and the throat, smoothly joined. */
export function neckField(neck: Neck): Sdf {
  const { start, end, startRadius, endRadius, throat } = neck
  const k = 0.5 * endRadius
  return (x, y, z) =>
    smoothUnion(
      sdTaperedCapsule(x, y, z, start, end, startRadius, endRadius),
      sdEllipsoid(
        x,
        y,
        z,
        throat.center[0],
        throat.center[1],
        throat.center[2],
        throat.radius[0],
        throat.radius[1],
        throat.radius[2]
      ),
      k
    )
}

/**
 * A body field with the neck melted into it. Outside the neck's box the neck can't change the
 * body's value, so it isn't evaluated there (most of the skin, when meshing).
 */
export function withNeck(body: Sdf, neck: Neck): Sdf {
  const field = neckField(neck)
  const { min, max } = neckBox(neck)
  return (x, y, z) => {
    const b = body(x, y, z)
    if (x < min[0] || y < min[1] || z < min[2] || x > max[0] || y > max[1] || z > max[2]) return b
    return smoothUnion(b, field(x, y, z), neck.blend)
  }
}

/**
 * Box around the neck, padded by two blend distances: room for the fillet, and far enough out
 * that the neck no longer changes the body's field past it (see `blendIntoGrid`).
 */
export function neckBox(neck: Neck): Box {
  const { start, end, startRadius, endRadius, throat, blend } = neck
  const min: Vec3 = [Infinity, Infinity, Infinity]
  const max: Vec3 = [-Infinity, -Infinity, -Infinity]
  for (let a = 0; a < 3; a++) {
    const low = Math.min(start[a] - startRadius, end[a] - endRadius)
    const high = Math.max(start[a] + startRadius, end[a] + endRadius)
    min[a] = Math.min(low, throat.center[a] - throat.radius[a]) - 2 * blend
    max[a] = Math.max(high, throat.center[a] + throat.radius[a]) + 2 * blend
  }
  return { min, max }
}
