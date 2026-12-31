import * as THREE from 'three'

const MAX_STREAKS = 24
const UP = new THREE.Vector3(0, 1, 0)

const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()
const _w = new THREE.Vector3()

interface Streak {
  from: THREE.Vector3
  to: THREE.Vector3
  color: THREE.Color
  width: number
  age: number
  life: number
}

/** The star of a muzzle flash. */
function flashTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.translate(64, 64)
    for (let i = 0; i < 9; i++) {
      ctx.rotate((Math.PI * 2) / 9)
      const long = i % 2 === 0 ? 62 : 40
      const ray = ctx.createLinearGradient(0, 0, long, 0)
      ray.addColorStop(0, 'rgba(255,255,255,0.95)')
      ray.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.fillStyle = ray
      ctx.beginPath()
      ctx.moveTo(0, -9)
      ctx.lineTo(long, 0)
      ctx.lineTo(0, 9)
      ctx.fill()
    }
    const heart = ctx.createRadialGradient(0, 0, 0, 0, 0, 34)
    heart.addColorStop(0, 'rgba(255,255,255,1)')
    heart.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = heart
    ctx.fillRect(-64, -64, 128, 128)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

const FLASH_S = 0.07

/** What a gun leaves in the air for a moment: the flash at its mouth and the streaks of its shot. */
export class ShotEffects {
  private readonly streaks: THREE.InstancedMesh
  private live: Streak[] = []
  private readonly flash: THREE.Sprite
  private flashFor = 0

  constructor(scene: THREE.Scene) {
    const beam = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true)
    const paint = new THREE.MeshBasicMaterial({
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
    this.streaks = new THREE.InstancedMesh(beam, paint, MAX_STREAKS)
    this.streaks.setColorAt(0, new THREE.Color())
    this.streaks.name = 'Shots'
    this.streaks.frustumCulled = false
    this.streaks.visible = false
    this.flash = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: flashTexture(),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    )
    this.flash.name = 'MuzzleFlash'
    this.flash.visible = false
    scene.add(this.streaks, this.flash)
  }

  public muzzle(at: THREE.Vector3, size: number, color: THREE.Color): void {
    this.flash.position.copy(at)
    this.flash.scale.setScalar(size)
    this.flash.material.color.copy(color)
    this.flash.material.rotation = Math.random() * Math.PI
    this.flash.visible = true
    this.flashFor = FLASH_S
  }

  /** The flash stays at the mouth while the gun jumps. */
  public followMuzzle(at: THREE.Vector3): void {
    if (this.flash.visible) this.flash.position.copy(at)
  }

  public streak(
    from: THREE.Vector3,
    to: THREE.Vector3,
    color: THREE.Color,
    width: number,
    life: number
  ): void {
    if (this.live.length >= MAX_STREAKS) this.live.shift()
    this.live.push({ from: from.clone(), to: to.clone(), color, width, age: 0, life })
  }

  /** A crackling line of `parts` short streaks. */
  public spark(from: THREE.Vector3, to: THREE.Vector3, color: THREE.Color, life = 0.1): void {
    const parts = 5
    const jump = Math.min(0.16, from.distanceTo(to) * 0.015)
    let last = from
    for (let i = 1; i <= parts; i++) {
      const next = from.clone().lerp(to, i / parts)
      if (i < parts) next.add(_w.randomDirection().multiplyScalar(jump))
      this.streak(last, next, color, 0.014, life)
      last = next
    }
  }

  public update(dt: number): void {
    this.flashFor -= dt
    if (this.flashFor <= 0) this.flash.visible = false
    if (this.live.length === 0 && !this.streaks.visible) return
    this.live = this.live.filter((s) => {
      s.age += dt
      return s.age < s.life
    })
    this.live.forEach((s, i) => {
      _w.subVectors(s.to, s.from)
      const long = _w.length()
      _q.setFromUnitVectors(UP, _w.divideScalar(long || 1))
      const left = 1 - s.age / s.life
      _p.addVectors(s.from, s.to).multiplyScalar(0.5)
      this.streaks.setMatrixAt(i, _m.compose(_p, _q, _s.set(s.width * left, long, s.width * left)))
      this.streaks.setColorAt(i, s.color)
    })
    this.streaks.count = this.live.length
    this.streaks.visible = this.live.length > 0
    this.streaks.instanceMatrix.needsUpdate = true
    if (this.streaks.instanceColor) this.streaks.instanceColor.needsUpdate = true
  }

  public clear(): void {
    this.live = []
    this.flashFor = 0
    this.update(0)
  }
}
