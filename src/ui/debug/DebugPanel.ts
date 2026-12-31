import type { DebugReadout } from './DebugReadout'

/** `F3`: the frame rate and other figures. Few players ever look, so it loads when one does. */
export class DebugPanel {
  private readout: DebugReadout | null = null
  private loading = false

  constructor() {
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'F3') return
      e.preventDefault()
      this.toggle()
    })
  }

  public toggle(): void {
    if (this.readout) {
      this.readout.toggle()
      return
    }
    if (this.loading) return
    this.loading = true
    void import('./DebugReadout')
      .then((m) => {
        this.readout = new m.DebugReadout()
        this.readout.toggle()
      })
      .catch(() => {})
      .finally(() => {
        this.loading = false
      })
  }

  public update(...figures: Parameters<DebugReadout['update']>): void {
    this.readout?.update(...figures)
  }

  public isOpen(): boolean {
    return this.readout?.isOpen() ?? false
  }
}
