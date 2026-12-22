import { getRarityTier } from '@systems/economy'
import type { CreatureCardMetadata } from '@systems/photo'
import { button, Dialog, el } from '../kit'

export interface CapturedCreature {
  id: string
  metadata: CreatureCardMetadata
  thumbnail: string // base64 image data
  captureTime: number
}

/** Creature cards saved with E, kept in this browser. Reached from Photos. */
export class CreatureCollection extends Dialog {
  private capturedCreatures: CapturedCreature[] = []
  private maxCreatures = 10

  constructor() {
    super({ id: 'collection-panel', title: 'Saved creature cards', icon: 'gallery', size: 'wide' })
    this.loadFromLocalStorage()
  }

  protected override onOpen(): void {
    this.render()
  }

  public addCreature(metadata: CreatureCardMetadata, thumbnail: string): boolean {
    // Check if already captured
    const creatureId = this.getCreatureId(metadata)

    const exists = this.capturedCreatures.some((c) => c.id === creatureId)
    if (exists) {
      return false
    }

    // Remove oldest if at max capacity
    if (this.capturedCreatures.length >= this.maxCreatures) {
      const removed = this.capturedCreatures.shift()
      if (removed) {
        this.removeFromLocalStorage(removed.id)
      }
    }

    const captured: CapturedCreature = {
      id: creatureId,
      metadata,
      thumbnail,
      captureTime: Date.now(),
    }

    this.capturedCreatures.push(captured)
    this.saveToLocalStorage(captured)
    this.render()
    return true
  }

  private getCreatureId(metadata: CreatureCardMetadata): string {
    return `${metadata.creatureName}-${metadata.seed}-${metadata.rarity.toFixed(3)}`
  }

  private render() {
    if (!this.isOpen()) return
    if (this.capturedCreatures.length === 0) {
      this.body.replaceChildren(
        el('p', 'note', 'No cards yet. Look at a creature and press E to save its card.')
      )
      return
    }
    const grid = el('div', 'photo-grid')
    grid.append(...this.capturedCreatures.map((c) => this.createCreatureCard(c)))
    this.body.replaceChildren(
      el('p', 'note', `The last ${this.maxCreatures} creatures you saved a card for.`),
      grid
    )
  }

  private createCreatureCard(creature: CapturedCreature): HTMLDivElement {
    const { creatureName, rarity, anatomy } = creature.metadata
    const tier = getRarityTier(rarity).name
    const img = new Image()
    img.src = creature.thumbnail
    img.alt = creatureName
    const words = el('div', 'row-detail', `${anatomy.archetype}, ${anatomy.size}, `)
    words.append(el('span', `rarity-${tier}`, tier))
    const actions = el('div', 'row-side')
    actions.append(
      button('PNG', {
        icon: 'load',
        onClick: this.act(() => this.exportCreature(creature, 'png')),
      }),
      button('JPG', {
        icon: 'load',
        onClick: this.act(() => this.exportCreature(creature, 'jpg')),
      }),
      button('Remove', {
        kind: 'quiet',
        onClick: this.act(() => this.removeCreature(creature.id)),
      })
    )
    const card = el('div', 'saved-card')
    card.append(img, el('div', 'row-name', creatureName), words, actions)
    return card
  }

  private exportCreature(creature: CapturedCreature, format: 'png' | 'jpg' = 'png') {
    try {
      // Create a temporary canvas to convert format if needed
      const img = new Image()
      img.onload = () => {
        const canvas = document.createElement('canvas')
        canvas.width = img.width
        canvas.height = img.height
        const ctx = canvas.getContext('2d')
        if (!ctx) throw new Error('Failed to get 2D context')

        // For JPG, add white background
        if (format === 'jpg') {
          ctx.fillStyle = '#ffffff'
          ctx.fillRect(0, 0, canvas.width, canvas.height)
        }

        ctx.drawImage(img, 0, 0)

        // Convert to desired format
        const mimeType = format === 'jpg' ? 'image/jpeg' : 'image/png'
        const quality = format === 'jpg' ? 0.95 : undefined

        canvas.toBlob(
          (blob) => {
            if (!blob) {
              console.error('Failed to create blob')
              return
            }

            const url = URL.createObjectURL(blob)
            const link = document.createElement('a')
            const filename = `creature-card-${creature.metadata.creatureName.replace(/\s+/g, '-')}.${format}`
            link.href = url
            link.download = filename
            link.style.display = 'none'

            document.body.appendChild(link)
            link.click()

            setTimeout(() => {
              document.body.removeChild(link)
              URL.revokeObjectURL(url)
            }, 100)
          },
          mimeType,
          quality
        )
      }

      img.onerror = () => {
        console.error('Failed to load image for export')
      }

      img.src = creature.thumbnail
    } catch (error) {
      console.error('Export failed:', error)
    }
  }

  private removeCreature(id: string) {
    const index = this.capturedCreatures.findIndex((c) => c.id === id)
    if (index !== -1) {
      this.capturedCreatures.splice(index, 1)
      this.removeFromLocalStorage(id)
      this.render()
    }
  }

  private saveToLocalStorage(creature: CapturedCreature) {
    const key = `captured-creature-${creature.id}`
    localStorage.setItem(key, JSON.stringify(creature))
  }

  private removeFromLocalStorage(id: string) {
    const key = `captured-creature-${id}`
    localStorage.removeItem(key)
  }

  private loadFromLocalStorage() {
    this.capturedCreatures = []

    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key?.startsWith('captured-creature-')) {
        const data = localStorage.getItem(key)
        if (data) {
          try {
            const creature = JSON.parse(data) as CapturedCreature
            this.capturedCreatures.push(creature)
          } catch (_e) {
            console.error('Failed to parse captured creature:', key)
          }
        }
      }
    }

    // Sort by capture time
    this.capturedCreatures.sort((a, b) => b.captureTime - a.captureTime)

    // Limit to max creatures
    if (this.capturedCreatures.length > this.maxCreatures) {
      this.capturedCreatures = this.capturedCreatures.slice(0, this.maxCreatures)
    }
  }

  public getCount(): number {
    return this.capturedCreatures.length
  }

  public isFull(): boolean {
    return this.capturedCreatures.length >= this.maxCreatures
  }
}
