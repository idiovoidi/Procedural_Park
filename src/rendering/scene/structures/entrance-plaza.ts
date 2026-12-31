import { TAU } from '@core/constants'
import { Kit, PAINT } from '@rendering/world/kit'
import { createPoolMaterial } from '@rendering/world/water'
import { PLAZA_SITE } from '@systems/layout/park-sites'
import * as THREE from 'three'
import { type Structure, setDown } from './structure'

/** Where each spout lands, and how its arc is built. */
const SPOUTS = 9
const SPOUT_REACH = 1.55

/** A lamp post with an arm either side. */
function lampPost(kit: Kit, x: number, z: number, turn: number): void {
  kit.group({ at: [x, 0, z], turn: [0, turn, 0] }, () => {
    kit.turned(
      [
        [0.3, -0.1],
        [0.28, 0.12],
        [0.17, 0.22],
        [0.12, 0.7],
        [0.075, 0.85],
        [0.055, 3.6],
        [0.09, 3.68],
        [0.03, 3.95],
        [0.001, 4.02],
      ],
      [0, 0, 0],
      PAINT.iron,
      'metal',
      12
    )
    for (const side of [-1, 1]) {
      kit.bent(
        [
          [0, 3.25, 0],
          [side * 0.32, 3.6, 0],
          [side * 0.62, 3.62, 0],
          [side * 0.72, 3.45, 0],
        ],
        0.026,
        PAINT.iron
      )
    }
    kit.lantern([0.72, 3.18, 0], 1.25, 1)
    kit.lantern([-0.72, 3.18, 0], 1.25, 1)
    // The two lanterns share one light between them
    kit.lamps.length -= 2
    kit.light([0, 3.2, 0], 17, PAINT.lamp, false, 16)
  })
}

/** The entrance plaza: a tiered stone fountain, which carries the globe, ringed by benches, planters and lamp posts. */
export function buildEntrancePlaza(): Structure {
  const kit = new Kit()
  // Basin, with a broad lip to sit on
  kit.turned(
    [
      [3.55, -0.1],
      [3.5, 0.16],
      [3.2, 0.2],
      [3.16, 0.5],
      [3.38, 0.56],
      [3.38, 0.7],
      [2.86, 0.7],
      [2.82, 0.12],
    ],
    [0, 0, 0],
    PAINT.stone,
    'masonry',
    48
  )
  // Pedestal and the two bowls it carries
  kit.turned(
    [
      [0.72, 0],
      [0.62, 0.55],
      [0.36, 0.72],
      [0.3, 1.1],
      [0.5, 1.28],
      [1.3, 1.52],
      [1.42, 1.68],
      [1.3, 1.7],
      [0.9, 1.56],
      [0.24, 1.5],
      [0.2, 2.02],
      [0.36, 2.14],
      [0.68, 2.28],
      [0.74, 2.39],
      [0.66, 2.4],
      [0.12, 2.3],
      // The holographic globe's brass stem stands here
      [0.001, 2.3],
    ],
    [0, 0, 0],
    PAINT.stone,
    'plaster',
    36
  )

  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * TAU
    kit.bench({
      at: [Math.sin(angle) * 9.4, 0.02, Math.cos(angle) * 9.4],
      turn: [0, angle + Math.PI, 0],
    })
  }
  for (const [x, z] of [
    [10.5, 6.4],
    [-10.5, 6.4],
    [10.5, -6.4],
    [-10.5, -6.4],
  ]) {
    lampPost(kit, x, z, Math.atan2(x, z))
  }
  // Round stone planters; the garden fills them
  for (const p of PLANTERS) {
    kit.turned(
      [
        [0.92, -0.1],
        [0.98, 0.1],
        [0.95, 0.5],
        [1.04, 0.56],
        [1.02, 0.66],
        [0.84, 0.66],
        [0.82, 0.5],
        [0, 0.5],
      ],
      [p.x, 0, p.z],
      PAINT.darkStone,
      'masonry',
      20
    )
  }

  const pool = createPoolMaterial(0x3f7f8c)
  const flat = (radius: number, y: number) => {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(radius, 40).rotateX(-Math.PI / 2), pool)
    disc.position.y = y
    disc.receiveShadow = true
    return disc
  }
  const water = [flat(2.9, 0.56), flat(1.24, 1.66), flat(0.62, 2.38)]

  // Spouts arc from the middle bowl into the basin; beads of light run down them
  const spray = new THREE.MeshStandardMaterial({
    color: 0xd9eef2,
    transparent: true,
    opacity: 0.5,
    roughness: 0.1,
    depthWrite: false,
  })
  const arcs: THREE.BufferGeometry[] = []
  const falls = new THREE.Group()
  falls.name = 'FountainSpray'
  for (let i = 0; i < SPOUTS; i++) {
    const angle = (i / SPOUTS) * TAU
    const points = [0, 0.25, 0.5, 0.75, 1].map((t) => {
      const r = 1.36 + (SPOUT_REACH - 0.35) * t
      return new THREE.Vector3(
        Math.sin(angle) * r,
        1.7 + 0.5 * t - 1.68 * t * t,
        Math.cos(angle) * r
      )
    })
    arcs.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 14, 0.03, 5))
  }
  for (const arc of arcs) falls.add(new THREE.Mesh(arc, spray))
  const structure = setDown('EntrancePlaza', kit, { x: PLAZA_SITE.x, z: PLAZA_SITE.z, rot: 0 }, [
    ...water,
    falls,
  ])
  structure.animate = (time) => {
    falls.children.forEach((arc, i) => {
      arc.scale.y = 1 + Math.sin(time * 7 + i * 1.9) * 0.012
    })
    spray.opacity = 0.46 + Math.sin(time * 9) * 0.05
  }
  return structure
}

/** Planter centres, measured from the middle of the plaza. */
export const PLANTERS = [1, 3, 5, 7].map((k) => ({
  x: Math.sin((k / 8) * TAU + 0.36) * 8.6,
  z: Math.cos((k / 8) * TAU + 0.36) * 8.6,
}))
