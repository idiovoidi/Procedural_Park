import { disposeThreeObject } from '@core/utils'
import { creatureModelsReady, type Genome, spawnCreatureAt } from '@systems/creatures'
import * as THREE from 'three'

const SIZE = 300
const FOV = 26
const TILT = 0.2
const YAW = 0.72

/**
 * Still pictures of creatures, for the Kinlands board: one small renderer draws each creature
 * once and copies it to the page, so a board full of portraits costs nothing after it opens.
 */
export class Portraits {
  private renderer: THREE.WebGLRenderer | null = null
  private failed = false
  private readonly cache = new Map<string, HTMLCanvasElement>()
  private queue: Array<{ key: string; genome: Genome; target: HTMLCanvasElement }> = []
  private working = false

  /** A canvas that shows this creature as soon as it has been drawn. */
  public of(genome: Genome, label: string): HTMLCanvasElement {
    const target = document.createElement('canvas')
    target.width = target.height = SIZE
    target.className = 'kin-portrait'
    target.setAttribute('role', 'img')
    target.setAttribute('aria-label', label)
    const { girth, length, limb, head } = genome.genes
    const { baseHue, lightness } = genome.palette
    const key = [genome.speciesId, genome.seed, girth, length, limb, head, baseHue, lightness]
      .map((n) => n.toFixed(3))
      .join()
    const done = this.cache.get(key)
    if (done) copy(done, target)
    else {
      this.queue.push({ key, genome, target })
      void this.work()
    }
    return target
  }

  /** Forget pictures still waiting: the page they were for has gone. */
  public clearQueue(): void {
    this.queue = []
  }

  private async work(): Promise<void> {
    if (this.working) return
    this.working = true
    await creatureModelsReady
    while (this.queue.length > 0) {
      const next = this.queue.shift()
      if (!next) break
      const picture = this.cache.get(next.key) ?? this.draw(next.genome)
      if (picture) {
        this.cache.set(next.key, picture)
        copy(picture, next.target)
      }
      // One a frame, so the board opens at once and fills in
      await new Promise((r) => setTimeout(r, 0))
    }
    this.working = false
    if (this.cache.size > 80) this.cache.clear()
  }

  private init(): THREE.WebGLRenderer | null {
    if (this.renderer || this.failed) return this.renderer
    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
      })
      this.renderer.setSize(SIZE, SIZE, false)
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    } catch {
      this.failed = true
    }
    return this.renderer
  }

  private draw(genome: Genome): HTMLCanvasElement | null {
    const renderer = this.init()
    if (!renderer) return null
    const scene = new THREE.Scene()
    const sun = new THREE.DirectionalLight(0xfff1d6, 2.6)
    sun.position.set(3, 5, 4)
    const rim = new THREE.DirectionalLight(0xbfe3ff, 1.3)
    rim.position.set(-4, 3, -4)
    scene.add(new THREE.HemisphereLight(0xfff6e0, 0x5d7360, 1.6), sun, rim)
    const creature = spawnCreatureAt(scene, new THREE.Vector3(), genome)
    // A few steps, so it stands naturally instead of as it was grown
    for (let i = 0; i < 4; i++) creature.update(0.05, 3 + i * 0.05, undefined, [])
    creature.group.position.set(0, 0, 0)
    creature.group.rotation.set(0, YAW, 0)
    scene.updateMatrixWorld(true)
    const box = new THREE.Box3()
    creature.group.traverse((o) => {
      if (!(o instanceof THREE.SkinnedMesh)) return
      o.skeleton.update()
      o.computeBoundingBox()
      if (o.boundingBox) box.union(o.boundingBox.clone().applyMatrix4(o.matrixWorld))
    })
    if (box.isEmpty()) {
      disposeThreeObject(scene)
      return null
    }
    const middle = box.getCenter(new THREE.Vector3())
    const size = box.getSize(new THREE.Vector3())
    const reach = Math.max(size.y, size.x, size.z * 0.6) * 0.54
    const away = reach / Math.tan(THREE.MathUtils.degToRad(FOV / 2)) + size.z * 0.4
    const camera = new THREE.PerspectiveCamera(FOV, 1, away / 40, away * 4)
    camera.position.set(
      middle.x,
      middle.y + Math.sin(TILT) * away,
      middle.z + Math.cos(TILT) * away
    )
    camera.lookAt(middle)
    renderer.setClearColor(0x000000, 0)
    renderer.render(scene, camera)
    const picture = document.createElement('canvas')
    picture.width = picture.height = SIZE
    copy(renderer.domElement, picture)
    disposeThreeObject(scene)
    return picture
  }

  public dispose(): void {
    this.queue = []
    this.cache.clear()
    this.renderer?.dispose()
    this.renderer = null
  }
}

function copy(from: HTMLCanvasElement, to: HTMLCanvasElement): void {
  const ctx = to.getContext('2d')
  ctx?.clearRect(0, 0, to.width, to.height)
  ctx?.drawImage(from, 0, 0, to.width, to.height)
}
