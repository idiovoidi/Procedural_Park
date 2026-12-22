import { TAU } from '@core/constants'
import { Kit, PAINT } from '@rendering/world/kit'
import { LAB_SITE } from '@systems/layout/park-sites'
import * as THREE from 'three'
import { type Structure, setDown } from './structure'

const DOME = 7.4
const PYLONS = 6

export interface LabSign {
  canvas: HTMLCanvasElement
  texture: THREE.CanvasTexture
}

export function drawLabSignText(sign: LabSign, text: string): void {
  const { canvas, texture } = sign
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.fillStyle = '#0d1a20'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = '#2f7f88'
  ctx.lineWidth = 5
  ctx.strokeRect(9, 9, canvas.width - 18, canvas.height - 18)
  let size = 50
  do {
    ctx.font = `bold ${size}px "Courier New", monospace`
    size -= 2
  } while (ctx.measureText(text).width > canvas.width - 56 && size > 14)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.shadowBlur = 18
  ctx.shadowColor = '#57e3e8'
  ctx.fillStyle = '#9ff4f6'
  ctx.fillText(text, canvas.width / 2, canvas.height / 2)
  ctx.shadowBlur = 0
  ctx.fillText(text, canvas.width / 2, canvas.height / 2)
  texture.needsUpdate = true
}

/** The steel ribs of the dome: the edges of a subdivided icosahedron, upper half only. */
function domeRibs(kit: Kit): void {
  const ball = new THREE.IcosahedronGeometry(DOME, 2)
  const pos = ball.attributes.position
  const seen = new Set<string>()
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const up = new THREE.Vector3(0, 1, 0)
  const turn = new THREE.Euler()
  const key = (v: THREE.Vector3) =>
    v
      .toArray()
      .map((n) => Math.round(n * 20))
      .join()
  for (let i = 0; i < pos.count; i += 3) {
    for (let k = 0; k < 3; k++) {
      a.fromBufferAttribute(pos, i + k)
      b.fromBufferAttribute(pos, i + ((k + 1) % 3))
      if (a.y < 0.02 && b.y < 0.02) continue
      // Cut struts that cross the floor off at it
      if (a.y < 0) a.lerp(b, a.y / (a.y - b.y))
      if (b.y < 0) b.lerp(a, b.y / (b.y - a.y))
      const name = [key(a), key(b)].sort().join('|')
      if (seen.has(name)) continue
      seen.add(name)
      const middle = a.clone().add(b).multiplyScalar(0.5)
      const length = a.distanceTo(b)
      turn.setFromQuaternion(
        new THREE.Quaternion().setFromUnitVectors(up, b.clone().sub(a).normalize()),
        'YXZ'
      )
      kit.shape(
        new THREE.CylinderGeometry(0.038, 0.038, length, 5, 1, true),
        { at: [middle.x, middle.y + 0.5, middle.z], turn: [turn.x, turn.y, turn.z] },
        PAINT.steel,
        'metal'
      )
    }
  }
  ball.dispose()
}

/** The experiment lab: a glass dome on a stone dais, held between six light pylons. */
export function buildExperimentLab(): { structure: Structure; sign: LabSign | null } {
  const kit = new Kit()
  kit.turned(
    [
      [8.9, -0.4],
      [8.8, 0.14],
      [8.35, 0.16],
      [8.3, 0.34],
      [7.95, 0.36],
      [7.9, 0.5],
      [0, 0.5],
    ],
    [0, 0, 0],
    PAINT.stone,
    'masonry',
    64
  )
  kit.shape(new THREE.CylinderGeometry(6.6, 6.6, 0.05, 56), { at: [0, 0.51, 0] }, 0x8f989d, 'metal')
  kit.shape(
    new THREE.TorusGeometry(DOME, 0.12, 8, 64),
    { at: [0, 0.55, 0], turn: [Math.PI / 2, 0, 0] },
    PAINT.steel,
    'metal'
  )
  domeRibs(kit)

  // The plinth the creature floats over
  kit.turned(
    [
      [2.7, 0.5],
      [2.6, 0.72],
      [2.2, 0.82],
      [1.95, 1.35],
      [2.1, 1.46],
      [2.06, 1.56],
      [0, 1.6],
    ],
    [0, 0, 0],
    PAINT.slate,
    'metal',
    40
  )
  for (const [radius, y] of [
    [2.32, 1.02],
    [2.02, 1.62],
    [5.4, 0.55],
  ]) {
    kit.shape(
      new THREE.TorusGeometry(radius, 0.05, 6, 56),
      { at: [0, y, 0], turn: [Math.PI / 2, 0, 0] },
      PAINT.labLight,
      'lamp'
    )
  }

  // Pylons curve in over the dome, each tipped with light
  for (let i = 0; i < PYLONS; i++) {
    kit.group({ at: [0, 0, 0], turn: [0, ((i + 0.5) / PYLONS) * TAU, 0] }, () => {
      kit.box([0.9, 0.5, 1.1], { at: [0, 0.4, 8.25] }, PAINT.darkStone, 'masonry')
      kit.bent(
        [
          [0, 0.4, 8.3],
          [0, 3.2, 8.45],
          [0, 6, 7.4],
          [0, 7.9, 5.4],
        ],
        0.17,
        PAINT.slate
      )
      kit.shape(
        new THREE.SphereGeometry(0.24, 16, 12),
        { at: [0, 8.02, 5.22] },
        PAINT.labLight,
        'lamp'
      )
      kit.box([0.06, 1.5, 0.05], { at: [0, 2.1, 8.6] }, PAINT.labLight, 'lamp')
      if (i % 2 === 0) kit.light([0, 7.6, 5], 17, PAINT.labLight, true, 10)
    })
  }
  // Consoles
  for (const angle of [0.9, -0.9, 2.4, -2.4]) {
    kit.group(
      { at: [Math.sin(angle) * 4.5, 0.5, Math.cos(angle) * 4.5], turn: [0, angle, 0] },
      () => {
        kit.box([1.3, 0.85, 0.5], { at: [0, 0.42, 0] }, 0x8a9298, 'metal')
        kit.box(
          [1.25, 0.06, 0.6],
          { at: [0, 0.95, -0.05], turn: [-0.4, 0, 0] },
          PAINT.slate,
          'metal'
        )
        kit.box(
          [1, 0.02, 0.36],
          { at: [0, 0.99, -0.05], turn: [-0.4, 0, 0] },
          PAINT.labLight,
          'lamp'
        )
      }
    )
  }

  const extras: THREE.Object3D[] = []
  const glass = new THREE.Mesh(
    new THREE.IcosahedronGeometry(DOME - 0.03, 6),
    new THREE.MeshStandardMaterial({
      color: 0xa9d4de,
      transparent: true,
      opacity: 0.13,
      roughness: 0.04,
      metalness: 0.1,
      envMapIntensity: 2.4,
      depthWrite: false,
    })
  )
  // Only the half above the floor
  const index: number[] = []
  const at = glass.geometry.attributes.position
  for (let i = 0; i < at.count; i += 3) {
    if (Math.max(at.getY(i), at.getY(i + 1), at.getY(i + 2)) > 0) index.push(i, i + 1, i + 2)
  }
  glass.geometry.setIndex(index)
  glass.name = 'LabGlass'
  glass.position.y = 0.5
  glass.renderOrder = 3
  extras.push(glass)

  // Name board on two legs, facing the railway
  for (const x of [-2.1, 2.1])
    kit.box([0.12, 1.7, 0.12], { at: [x, 0.85, 9.35] }, PAINT.slate, 'metal')
  kit.box([4.9, 1.36, 0.14], { at: [0, 2.1, 9.35] }, PAINT.slate, 'metal')
  let sign: LabSign | null = null
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 128
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    sign = { canvas, texture }
    drawLabSignText(sign, 'EXPERIMENT LAB')
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(4.6, 1.15),
      new THREE.MeshBasicMaterial({ map: texture })
    )
    panel.position.set(0, 2.1, 9.44)
    extras.push(panel)
  }

  const structure = setDown('ExperimentLab', kit, LAB_SITE, extras)
  structure.group.userData.isExperimentLab = true
  return { structure, sign }
}
