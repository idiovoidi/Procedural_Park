import * as THREE from 'three'

export type Mark = 'noticed' | 'charge' | 'wornOut'

const LOOK: Record<Mark, { text: string; back: string; ink: string }> = {
  noticed: { text: '?', back: '#17281f', ink: '#f3eedb' },
  charge: { text: '!', back: '#c8432f', ink: '#fff6e0' },
  wornOut: { text: 'zz', back: '#f6c945', ink: '#1c2a14' },
}

const NOTICED_S = 1.6

const materials = new Map<Mark, THREE.SpriteMaterial>()

/** A round painted badge, like the ones on the park's signs. */
function paint(mark: Mark): THREE.SpriteMaterial {
  const made = materials.get(mark)
  if (made) return made
  const { text, back, ink } = LOOK[mark]
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.fillStyle = back
    ctx.strokeStyle = ink
    ctx.lineWidth = 7
    ctx.beginPath()
    ctx.arc(64, 64, 56, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.arc(64, 64, 49, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = ink
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = `800 ${text.length > 1 ? 58 : 82}px "National Park", sans-serif`
    ctx.fillText(text, 64, 68)
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  const material = new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false })
  materials.set(mark, material)
  return material
}

/** The badge over one creature's head. */
export class MarkSprite {
  private readonly sprite = new THREE.Sprite()
  private mark: Mark | null = null
  private age = 0

  constructor(scene: THREE.Scene) {
    this.sprite.visible = false
    this.sprite.name = 'CreatureMark'
    scene.add(this.sprite)
  }

  /** Show `mark` over (x, y, z), popping up when it changes. */
  public update(dt: number, mark: Mark | null, at: THREE.Vector3, eye: THREE.Vector3): void {
    if (mark !== this.mark) {
      this.mark = mark
      this.age = 0
      if (mark) this.sprite.material = paint(mark)
    }
    this.age += dt
    // Being noticed is news for a moment; the rest lasts as long as it is true
    this.sprite.visible = mark !== null && (mark !== 'noticed' || this.age < NOTICED_S)
    if (!this.sprite.visible) return
    const pop = 1 + 0.6 * Math.max(0, 1 - this.age / 0.18)
    // Readable from across a field without growing huge up close
    const size = Math.min(1.1, 0.26 + eye.distanceTo(at) * 0.022)
    this.sprite.scale.setScalar(size * pop)
    this.sprite.position.copy(at)
    this.sprite.position.y += size * 0.75
  }

  public dispose(): void {
    this.sprite.removeFromParent()
  }
}
