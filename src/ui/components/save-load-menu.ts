/**
 * Saves
 * Save, load, export and delete, slot by slot. The quick save (F5, F9) sits on top.
 */

import type { SaveSlotMetadata, WorldStateManager } from '@systems/state'
import { formatPlayTime, formatSaveDate } from '@systems/state'
import { button, Dialog, el, meter, row } from '../kit'

export interface SaveLoadCallbacks {
  onSave: (slotId: string) => void
  onLoad: (slotId: string) => void
  onDelete: (slotId: string) => void
  onExport: (slotId: string) => void
  onImport: (slotId: string, data: string) => void
}

const QUICK = 'quicksave'

export class SaveLoadMenu extends Dialog {
  private callbacks: SaveLoadCallbacks | null = null
  private worldStateManager: WorldStateManager | null = null

  constructor() {
    super({ id: 'save-load-menu', title: 'Saves', icon: 'save' })
  }

  public setWorldStateManager(manager: WorldStateManager): void {
    this.worldStateManager = manager
  }

  public setCallbacks(callbacks: SaveLoadCallbacks): void {
    this.callbacks = callbacks
  }

  protected override onOpen(): void {
    this.refresh()
  }

  private refresh(): void {
    const manager = this.worldStateManager
    if (!manager) return
    const metadata = manager.getAllMetadata()
    const find = (id: string) => metadata.find((m) => m.slotId === id)
    const slots = manager.getAvailableSlots().filter((id) => id !== QUICK)
    const info = manager.getStorageInfo()

    const storage = el('div', 'storage')
    storage.append(
      meter(info.percentage, info.percentage > 80 ? 'bad' : 'plain'),
      el('span', 'row-detail', `${info.used} of ${info.available} KB of this browser's space used`),
      button('Delete every save', { kind: 'quiet', onClick: this.act(() => this.clearAll()) })
    )
    this.body.replaceChildren(
      el('p', 'note', 'Your park also saves itself as you play. Use these to keep copies.'),
      this.slotRow(QUICK, 'Quick save', find(QUICK)),
      ...slots.map((id) => this.slotRow(id, `Slot ${id.replace('slot_', '')}`, find(id))),
      storage
    )
  }

  private slotRow(id: string, name: string, meta?: SaveSlotMetadata): HTMLElement {
    const save = button(meta ? 'Save over it' : 'Save here', {
      kind: meta ? undefined : 'main',
      onClick: this.act(() => {
        this.callbacks?.onSave(id)
        this.refresh()
      }),
    })
    if (!meta) return row('save-slot', name, 'Empty', save)
    const node = row(
      'save-slot',
      name,
      `${formatSaveDate(meta.saveDate)}, ${formatPlayTime(meta.playTime)} played, ${meta.photoCount} photos`,
      button('Load', {
        kind: 'main',
        onClick: this.act(() => {
          if (!confirm('Load this save? Anything since your last save is lost.')) return
          this.callbacks?.onLoad(id)
          this.close()
        }),
      }),
      save,
      button('Export', { onClick: this.act(() => this.callbacks?.onExport(id)) }),
      button('Delete', {
        kind: 'quiet',
        onClick: this.act(() => {
          if (!confirm('Delete this save? This cannot be undone.')) return
          this.callbacks?.onDelete(id)
          this.refresh()
        }),
      })
    )
    return node
  }

  private clearAll(): void {
    if (!confirm('Delete every save? This cannot be undone.')) return
    if (!confirm('Are you sure? Every save in this browser goes.')) return
    this.worldStateManager?.clearAllSaves()
    this.refresh()
  }
}
