import { el, meter, setMeter } from '@ui/kit'
import * as THREE from 'three'

const _at = new THREE.Vector3()

/** What a fight writes in the world: a strength bar over each fighter, and what each hit took. */
export class FightTags {
  private readonly layer = el('div')
  private readonly bars = new Map<object, HTMLElement>()
  private readonly shown = new Set<object>()
  /** The size of the page in its own (scaled) pixels. */
  private width = 0
  private height = 0

  constructor() {
    this.layer.id = 'fight-tags'
    document.body.append(this.layer)
  }

  /** Before the bars of a frame. */
  public begin(): void {
    const scale = getComputedStyle(document.documentElement).getPropertyValue('--ui-scale')
    this.width = window.innerWidth / (Number.parseFloat(scale) || 1)
    this.height = window.innerHeight / (Number.parseFloat(scale) || 1)
    this.shown.clear()
  }

  /** After them: whoever got none has none. */
  public end(): void {
    for (const [key, bar] of this.bars) {
      if (this.shown.has(key)) continue
      bar.remove()
      this.bars.delete(key)
    }
  }

  /** Where a point in the world is on the page, or null if out of view. */
  private place(at: THREE.Vector3, camera: THREE.Camera): { x: number; y: number } | null {
    _at.copy(at).project(camera)
    if (_at.z > 1 || Math.abs(_at.x) > 1.1 || Math.abs(_at.y) > 1.1) return null
    return { x: ((_at.x + 1) / 2) * this.width, y: ((1 - _at.y) / 2) * this.height }
  }

  /** Show `strength` (0..1) over `head`, for this frame. */
  public bar(
    key: object,
    strength: number,
    mine: boolean,
    head: THREE.Vector3,
    camera: THREE.Camera,
    /** What is left of its life, once it has no strength. */
    life = false
  ): void {
    let bar = this.bars.get(key)
    if (!bar) {
      bar = meter(100)
      bar.classList.add('ft-bar')
      bar.classList.toggle('mine', mine)
      this.layer.append(bar)
      this.bars.set(key, bar)
    }
    this.shown.add(key)
    setMeter(bar, strength * 100, life ? 'bad' : undefined)
    const at = this.place(head, camera)
    bar.hidden = at === null
    if (at) bar.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`
  }

  /** A number (or a word) that jumps up and fades. */
  public pop(
    text: string,
    tone: 'plain' | 'big' | 'mine',
    at: THREE.Vector3,
    camera: THREE.Camera
  ) {
    const spot = this.place(at, camera)
    if (!spot) return
    const pop = el('b', `ft-pop ${tone}`, text)
    pop.style.left = `${spot.x + (Math.random() - 0.5) * 26}px`
    pop.style.top = `${spot.y}px`
    pop.addEventListener('animationend', () => pop.remove())
    this.layer.append(pop)
  }

  public clear(): void {
    this.layer.replaceChildren()
    this.bars.clear()
  }
}
