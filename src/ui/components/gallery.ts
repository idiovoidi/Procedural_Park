/**
 * Photos
 * Every photo taken this session, newest first. Click one to see it full size.
 */

import { button, Dialog, el } from '../kit'

interface Photo {
  dataUrl: string
  score: number
  name: string
}

export class Gallery extends Dialog {
  private photos: Photo[] = []
  private viewing: Photo | null = null
  /** Called when the player clears the gallery. */
  public onClear?: () => void
  /** Called when the player asks for the creature cards they saved. */
  public onSavedCards?: () => void

  constructor() {
    super({ id: 'gallery', title: 'Photos', icon: 'gallery', size: 'wide' })
    document.getElementById('toggleGallery')?.addEventListener(
      'click',
      this.act(() => this.toggle())
    )
  }

  protected override onOpen(): void {
    this.viewing = null
    this.draw()
  }

  public addPhoto(dataUrl: string, score: number, creatureName?: string): void {
    this.photos.unshift({ dataUrl, score, name: creatureName || 'Unknown creature' })
    if (this.isOpen()) this.draw()
  }

  public clear(): void {
    this.photos = []
    this.viewing = null
    if (this.isOpen()) this.draw()
  }

  public getPhotoCount(): number {
    return this.photos.length
  }

  public getTotalScore(): number {
    return this.photos.reduce((sum, p) => sum + p.score, 0)
  }

  private savedCards(): HTMLElement {
    return button('Saved cards', { onClick: this.act(() => this.onSavedCards?.()) })
  }

  private draw(): void {
    if (this.viewing) {
      this.drawOne(this.viewing)
      return
    }
    if (this.photos.length === 0) {
      this.headerSide.replaceChildren(this.savedCards())
      this.body.replaceChildren(
        el('p', 'note', 'No photos yet. Point the camera at a creature and press T.')
      )
      return
    }
    const best = Math.max(...this.photos.map((p) => p.score))
    this.headerSide.replaceChildren(
      this.savedCards(),
      button('Delete all', {
        kind: 'quiet',
        icon: 'trash',
        onClick: this.act(() => this.askClear()),
      })
    )
    const grid = el('div', 'photo-grid')
    for (const p of this.photos) {
      const node = el('button', 'photo')
      node.type = 'button'
      const img = new Image()
      img.src = p.dataUrl
      img.alt = p.name
      node.append(img, el('span', undefined, p.name), el('b', undefined, String(p.score)))
      node.addEventListener(
        'click',
        this.act(() => {
          this.viewing = p
          this.draw()
        })
      )
      grid.append(node)
    }
    this.body.replaceChildren(
      el(
        'p',
        'note',
        `${this.photos.length} photo${this.photos.length === 1 ? '' : 's'}, ${this.getTotalScore().toLocaleString('en-US')} points in all. Your best scored ${best}.`
      ),
      grid
    )
  }

  private drawOne(photo: Photo): void {
    this.headerSide.replaceChildren(
      button('Delete', {
        kind: 'quiet',
        icon: 'trash',
        onClick: this.act(() => {
          this.photos = this.photos.filter((p) => p !== photo)
          this.viewing = null
          this.draw()
        }),
      }),
      button('All photos', {
        onClick: this.act(() => {
          this.viewing = null
          this.draw()
        }),
      })
    )
    const img = new Image()
    img.src = photo.dataUrl
    img.alt = photo.name
    img.className = 'photo-large'
    this.body.replaceChildren(img, el('p', 'photo-caption', `${photo.name}, ${photo.score} points`))
  }

  private askClear(): void {
    if (confirm('Delete every photo? This cannot be undone.')) this.onClear?.()
  }
}
