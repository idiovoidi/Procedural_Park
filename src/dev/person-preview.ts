/**
 * Dev-only people preview: a row of different people, each doing one of the movements.
 * Not part of the production build.
 *
 * Open /Procedural_Park/person-preview.html while `npm run dev` is running.
 *   Left / Right arrows: previous / next row of people
 *   M: next movement for everyone, drag: orbit, wheel: zoom
 */

import { buildPerson, MOVES, type MoveName, PersonPose, rollLook } from '@rendering/models/person'
import { SHOPKEEPER_LOOK } from '@rendering/scene/shopkeeper/look'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

const PEOPLE = 6
const SPACING = 1.1
const moves = Object.keys(MOVES) as MoveName[]

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
renderer.setSize(window.innerWidth, window.innerHeight)
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
document.body.appendChild(renderer.domElement)

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x9fb4bd)
scene.add(new THREE.HemisphereLight(0xcfe2f2, 0x6d6448, 1.6))
const sun = new THREE.DirectionalLight(0xfff0d8, 3)
sun.position.set(3, 4.5, 4)
sun.castShadow = true
sun.shadow.mapSize.set(2048, 2048)
Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 3, bottom: -2 })
sun.shadow.normalBias = 0.01
scene.add(sun)
const floor = new THREE.Mesh(
  new THREE.CircleGeometry(12, 48).rotateX(-Math.PI / 2),
  new THREE.MeshStandardMaterial({ color: 0x8a8672 })
)
floor.receiveShadow = true
scene.add(floor)

const camera = new THREE.PerspectiveCamera(32, window.innerWidth / window.innerHeight, 0.05, 100)
camera.position.set(0, 1.5, 9)
const controls = new OrbitControls(camera, renderer.domElement)
controls.target.set(0, 0.95, 0)
const hud = document.getElementById('hud') as HTMLDivElement

let page = 0
let move = 0
let people: PersonPose[] = []

function seeded(seed: number): () => number {
  let s = seed * 2654435761 + 1
  return () => {
    s = (Math.imul(s ^ (s >>> 15), 2246822519) + 3266489917) >>> 0
    return ((s ^ (s >>> 13)) >>> 0) / 4294967296
  }
}

function build(): void {
  for (const { person } of people) person.dispose()
  const start = performance.now()
  people = Array.from({ length: PEOPLE }, (_, i) => {
    const first = page === 0 && i === 0
    const look = first ? SHOPKEEPER_LOOK : rollLook(seeded(page * PEOPLE + i + 11))
    const person = buildPerson(look)
    person.mesh.position.x = (i - (PEOPLE - 1) / 2) * SPACING
    scene.add(person.mesh)
    return new PersonPose(person, i * 1.7)
  })
  const cost = (performance.now() - start) / PEOPLE
  const triangles = (people[0].person.mesh.geometry.index?.count ?? 0) / 3
  hud.textContent = `${cost.toFixed(0)} ms each, ${triangles} triangles, ${moves[move]}`
  setMove()
}

function setMove(): void {
  for (const p of people) p.setMove(moves[move])
}

window.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowRight') go(page + 1)
  else if (e.key === 'ArrowLeft') go(page - 1)
  else if (e.key.toLowerCase() === 'm') {
    move = (move + 1) % moves.length
    setMove()
  }
})

function go(to: number): void {
  if (to === page && people.length > 0) return
  page = Math.max(0, to)
  build()
}

go(0)
Object.assign(window, { lab: { people: () => people, camera, scene, renderer, go } })
let last = performance.now()
renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.1, (now - last) / 1000)
  last = now
  for (const p of people) {
    p.lookAt(p.person.mesh.worldToLocal(camera.position.clone()))
    p.update(dt, p.getMove() === 'walk' || p.getMove() === 'carryWalk' ? dt * 1.3 : 0)
  }
  controls.update()
  renderer.render(scene, camera)
})
