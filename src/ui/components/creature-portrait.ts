/**
 * Creature portrait
 * A small live picture of one creature on a turntable, grown from its genome the same way as in
 * the park. It turns slowly, and a drag turns it by hand. It draws only while it is on screen.
 */

import { disposeThreeObject } from '@core/utils'
import { type CreatureInstance, type Genome, spawnCreatureAt } from '@systems/creatures'
import * as THREE from 'three'
import { el } from '../kit'

// Not THREE.MathUtils: using it puts all of that module into the first download.
const RAD = Math.PI / 180

const VIEW = {
  FOV_DEG: 30,
  /** Camera height above the creature's middle, as an angle. */
  TILT_DEG: 12,
  /** Room left round the creature, as a share of it. */
  MARGIN: 1.12,
  /** The turntable's size, as a share of the creature's reach. */
  DISC: 0.8,
  TURN_RAD_PER_S: 0.35,
  /** Facing a little to one side shows more of a body than head on. */
  START_YAW: 0.6,
  RAD_PER_DRAG_PX: 0.012,
  /** After a drag it stays as the player left it for a while. */
  REST_AFTER_DRAG_S: 4,
  MAX_PIXEL_RATIO: 2,
}

export class CreaturePortrait {
  public readonly node = el('div', 'cs-portrait')
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.PerspectiveCamera(VIEW.FOV_DEG, 1, 0.05, 100)
  private readonly turntable = new THREE.Group()
  private readonly disc: THREE.Mesh
  private renderer: THREE.WebGLRenderer | null = null
  /** The browser refused a second 3D view: the page does without a picture. */
  private failed = false
  private creature: CreatureInstance | null = null
  private framed = false
  private frame: number | null = null
  private last = 0
  private rest = 0
  private yaw = VIEW.START_YAW

  constructor() {
    this.node.setAttribute('role', 'img')
    this.scene.add(new THREE.HemisphereLight(0xfff6e0, 0x47604f, 1.5))
    const sun = new THREE.DirectionalLight(0xfff1d6, 2.2)
    sun.position.set(3, 5, 4)
    const rim = new THREE.DirectionalLight(0xbfe3ff, 1.2)
    rim.position.set(-4, 3, -4)
    this.disc = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1.04, 0.05, 48),
      new THREE.MeshStandardMaterial({ color: 0x7a9a5c, roughness: 0.95 })
    )
    this.scene.add(sun, rim, this.turntable)
    this.turntable.add(this.disc)
    this.listenForDrags()
  }

  /** Swap the creature on the turntable. */
  public show(genome: Genome, label: string): void {
    this.node.setAttribute('aria-label', label)
    this.clear()
    if (this.failed) return
    // Its own scratch scene, so the behaviour that comes with a creature can't walk it away.
    this.creature = spawnCreatureAt(new THREE.Scene(), new THREE.Vector3(), genome)
    this.turntable.add(this.creature.group)
    this.framed = false
    this.yaw = VIEW.START_YAW
    this.rest = 0
  }

  public start(): void {
    if (this.frame !== null || this.failed || !this.creature) return
    if (!this.renderer && !this.init()) return
    this.last = performance.now()
    this.draw()
  }

  /** Stop drawing and let the creature go. */
  public stop(): void {
    if (this.frame !== null) cancelAnimationFrame(this.frame)
    this.frame = null
  }

  private init(): boolean {
    try {
      this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    } catch {
      this.failed = true
      this.node.classList.add('hidden')
      return false
    }
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, VIEW.MAX_PIXEL_RATIO))
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.node.append(this.renderer.domElement)
    return true
  }

  private clear(): void {
    if (!this.creature) return
    this.turntable.remove(this.creature.group)
    disposeThreeObject(this.creature.group)
    this.creature = null
  }

  private draw = (): void => {
    const { renderer, creature } = this
    if (!renderer || !creature) return
    this.frame = requestAnimationFrame(this.draw)
    const now = performance.now()
    const dt = Math.min((now - this.last) / 1000, 0.1)
    this.last = now

    const width = this.node.clientWidth
    const height = this.node.clientHeight
    if (width === 0 || height === 0) return
    const size = renderer.getSize(new THREE.Vector2())
    if (size.x !== width || size.y !== height) {
      renderer.setSize(width, height, false)
      this.framed = false
    }

    const calm = document.documentElement.classList.contains('reduce-motion')
    if (this.rest > 0) this.rest -= dt
    else if (!calm) this.yaw += dt * VIEW.TURN_RAD_PER_S

    // Alive, but standing still: breathing, blinking and looking about.
    creature.anchor.set(0, 0, 0)
    creature.update(dt, now / 1000, undefined, [])
    creature.group.position.set(0, 0, 0)
    creature.group.rotation.set(0, 0, 0)
    this.turntable.rotation.y = this.yaw
    if (!this.framed) this.framed = this.fit(width / height)
    renderer.render(this.scene, this.camera)
  }

  /** Put the camera where the whole creature is in the picture whichever way it is turned. */
  private fit(aspect: number): boolean {
    const group = this.creature?.group
    if (!group || group.children.length === 0) return false // its body is still downloading
    const box = new THREE.Box3()
    group.updateMatrixWorld(true)
    group.traverse((o) => {
      // As it is posed now: a snake lies coiled, but its skin was grown straight.
      if (!(o instanceof THREE.SkinnedMesh)) return
      o.computeBoundingBox()
      if (o.boundingBox) box.union(o.boundingBox)
    })
    if (box.isEmpty()) return false
    const reach = Math.max(
      Math.hypot(Math.max(-box.min.x, box.max.x), Math.max(-box.min.z, box.max.z)),
      0.1
    )
    // The disc's near edge is lower in the picture than the feet: leave it room.
    const low = box.min.y - reach * VIEW.DISC * Math.sin(VIEW.TILT_DEG * RAD)
    const middle = (low + box.max.y) / 2
    const tan = Math.tan((VIEW.FOV_DEG * RAD) / 2)
    const distance =
      VIEW.MARGIN * Math.max((box.max.y - low) / 2 / tan, reach / (tan * aspect)) + reach * 0.2
    const tilt = VIEW.TILT_DEG * RAD
    this.camera.aspect = aspect
    this.camera.position.set(0, middle + Math.sin(tilt) * distance, Math.cos(tilt) * distance)
    this.camera.near = distance / 50
    this.camera.far = distance * 4
    this.camera.lookAt(0, middle, 0)
    this.camera.updateProjectionMatrix()
    this.disc.scale.set(reach * VIEW.DISC, reach, reach * VIEW.DISC)
    this.disc.position.y = box.min.y - reach * 0.03
    return true
  }

  private listenForDrags(): void {
    let from: number | null = null
    this.node.addEventListener('pointerdown', (e) => {
      from = e.clientX
      this.node.setPointerCapture?.(e.pointerId)
    })
    this.node.addEventListener('pointermove', (e) => {
      if (from === null) return
      this.yaw += (e.clientX - from) * VIEW.RAD_PER_DRAG_PX
      from = e.clientX
      this.rest = VIEW.REST_AFTER_DRAG_S
    })
    for (const type of ['pointerup', 'pointercancel'] as const) {
      this.node.addEventListener(type, () => {
        from = null
      })
    }
  }
}
