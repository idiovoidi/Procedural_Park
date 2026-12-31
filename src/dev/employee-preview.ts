/**
 * Dev-only employees preview: one person for every thing an employee does, beside a creature
 * or a trough. Not part of the production build.
 *
 * Open /Procedural_Park/employee-preview.html while `npm run dev` is running.
 *   Drag: orbit, wheel: zoom, Left / Right arrows: other people and creatures
 */

import { buildPropPiece } from '@rendering/park/pieces'
import { trunkSize } from '@rendering/people/creature-size'
import { EmployeeFigure } from '@rendering/people/EmployeeFigure'
import { creatureModelsReady, generateGenome, spawnCreatureAt } from '@systems/creatures'
import type { Employee, Job } from '@systems/staff'
import type { Act } from '@systems/staff/crew/worker'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

const SHOWN: ReadonlyArray<readonly [Job, Act, level: number]> = [
  ['keeper', 'walk', 1],
  ['keeper', 'pour', 5],
  ['keeper', 'gather', 9],
  ['keeper', 'pat', 2],
  ['groomer', 'brush', 14],
  ['vet', 'listen', 5],
  ['vet', 'walk', 1],
  ['keeper', 'shrug', 1],
  ['groomer', 'climb', 1],
]
const SPACING = 2.2

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
renderer.setSize(window.innerWidth, window.innerHeight)
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.shadowMap.enabled = true
document.body.appendChild(renderer.domElement)

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x9fb4bd)
scene.add(new THREE.HemisphereLight(0xcfe2f2, 0x6d6448, 1.6))
const sun = new THREE.DirectionalLight(0xfff0d8, 3)
sun.position.set(5, 7, 6)
sun.castShadow = true
sun.shadow.mapSize.set(4096, 2048)
Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 5, bottom: -5 })
sun.shadow.normalBias = 0.02
scene.add(sun)
const floor = new THREE.Mesh(
  new THREE.CircleGeometry(30, 48).rotateX(-Math.PI / 2),
  new THREE.MeshStandardMaterial({ color: 0x8a8672 })
)
floor.receiveShadow = true
scene.add(floor)

const camera = new THREE.PerspectiveCamera(32, window.innerWidth / window.innerHeight, 0.05, 100)
camera.position.set(3, 2.2, 14)
const controls = new OrbitControls(camera, renderer.domElement)
controls.target.set(0, 0.9, 0)
const hud = document.getElementById('hud') as HTMLDivElement

interface Shown {
  figure: EmployeeFigure
  act: Act
  things: THREE.Object3D[]
  creature: THREE.Object3D | null
  t: number
}
let shown: Shown[] = []
let page = 0

async function build(): Promise<void> {
  await creatureModelsReady
  for (const s of shown) {
    s.figure.dispose()
    for (const t of s.things) t.removeFromParent()
  }
  const start = performance.now()
  const figures = SHOWN.map(
    ([job, act, level], i) =>
      new EmployeeFigure({ id: `e${i + 1 + page * 9}`, name: act, job, level } as Employee)
  )
  hud.textContent = `${((performance.now() - start) / SHOWN.length).toFixed(0)} ms each`
  shown = SHOWN.map(([, act], i) => {
    const x = (i - (SHOWN.length - 1) / 2) * SPACING
    const figure = figures[i]
    figure.group.position.set(x, 0, 0)
    figure.group.rotation.y = 0.5
    scene.add(figure.group)
    const things: THREE.Object3D[] = []
    let creature: THREE.Object3D | null = null
    if (act === 'pat' || act === 'brush' || act === 'listen') {
      const made = spawnCreatureAt(
        scene,
        new THREE.Vector3(x, 0, 0),
        generateGenome(40 + i + page * 9)
      )
      creature = made.group
      const away = (trunkSize(creature)?.side ?? 0.4) + 0.46
      creature.position.set(x + Math.sin(0.5) * away, 0, Math.cos(0.5) * away)
      creature.rotation.y = 0.5 - Math.PI / 2
      creature.updateMatrixWorld(true)
      creature.position.y = -new THREE.Box3().setFromObject(creature).min.y
      things.push(creature)
    } else if (act === 'pour' || act === 'gather') {
      const prop = new THREE.Mesh(
        buildPropPiece(act === 'pour' ? 'trough' : 'bin'),
        new THREE.MeshStandardMaterial({ vertexColors: true })
      )
      prop.position.set(x + Math.sin(0.5) * 1.05, 0, Math.cos(0.5) * 1.05)
      prop.rotation.y = 0.5
      scene.add(prop)
      things.push(prop)
    }
    return { figure, act, things, creature, t: 0 }
  })
}

function step(dt: number): void {
  for (const s of shown) {
    s.t += dt
    if (s.act === 'pour' && s.t > 5) s.t = 0
    s.figure.update(dt, {
      act: s.act,
      actTime: s.t,
      walked: s.act === 'walk' ? dt * 1.5 : s.act === 'climb' ? dt * 0.7 : 0,
      back: s.creature ? s.creature.position.y + (trunkSize(s.creature)?.back ?? 1) : 1,
      look: null,
    })
  }
}

window.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowRight') page++
  else if (e.key === 'ArrowLeft') page = Math.max(0, page - 1)
  else return
  void build()
})
const ready = build()
Object.assign(window, {
  lab: { ready, step, camera, controls, scene, renderer, shown: () => shown, paused: false },
})
let last = performance.now()
renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.1, (now - last) / 1000)
  last = now
  if (!(window as unknown as { lab: { paused: boolean } }).lab.paused) step(dt)
  controls.update()
  renderer.render(scene, camera)
})
