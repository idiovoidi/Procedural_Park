/**
 * Panels that load on first use (Smaller first download 2)
 *
 * The bigger dialog panels (Ranch Book, market, trade, arena, breeding den) are not needed to
 * start the game, so their code is fetched the first time a panel is opened, or a few seconds
 * after start-up when the game is idle (see UIManager.preloadPanels). Until then a LazyPanel
 * stands in for the panel: it keeps the callbacks, the latest view and whether the panel should
 * be open, and hands them all over once the real panel exists. Managers use it exactly like the
 * panel itself.
 */

import type { UICallbacks } from '@core/types'

/** The shape every on-demand panel in ui/components shares. */
export interface PanelLike<View, Callbacks> {
  setAudioCallbacks(callbacks: UICallbacks): void
  setCallbacks(callbacks: Callbacks): void
  isOpen(): boolean
  open(): void
  close(): void
  toggle(): void
  render(view: View): void
}

export class LazyPanel<View, Callbacks, Panel extends PanelLike<View, Callbacks>> {
  protected panel: Panel | null = null
  private loading: Promise<Panel | null> | null = null
  private readonly load: () => Promise<Panel>
  private readonly onLoadError: (error: unknown) => void
  private audio: UICallbacks | null = null
  private callbacks: Callbacks | null = null
  private lastView: View | null = null
  /** Whether the panel should be open once it exists (the player asked before it loaded). */
  protected wantOpen = false

  constructor(load: () => Promise<Panel>, onLoadError: (error: unknown) => void = () => {}) {
    this.load = load
    this.onLoadError = onLoadError
  }

  /** Is the real panel built yet? */
  public isLoaded(): boolean {
    return this.panel !== null
  }

  /** Fetch and build the panel (once). Resolves to null if its code could not be loaded. */
  public ensure(): Promise<Panel | null> {
    this.loading ??= this.load().then(
      (panel) => {
        this.panel = panel
        this.adopt(panel)
        return panel
      },
      (error: unknown) => {
        // Let a later open try again (for example after a dropped connection).
        this.loading = null
        this.wantOpen = false
        this.onLoadError(error)
        return null
      }
    )
    return this.loading
  }

  /** Hand everything recorded so far to the freshly built panel. */
  protected adopt(panel: Panel): void {
    if (this.audio) panel.setAudioCallbacks(this.audio)
    if (this.callbacks) panel.setCallbacks(this.callbacks)
    if (this.lastView) panel.render(this.lastView)
    if (this.wantOpen) this.openLoaded(panel)
  }

  /** How to open the real panel when it was asked for before it loaded. */
  protected openLoaded(panel: Panel): void {
    panel.open()
  }

  public setAudioCallbacks(callbacks: UICallbacks): void {
    this.audio = callbacks
    this.panel?.setAudioCallbacks(callbacks)
  }

  public setCallbacks(callbacks: Callbacks): void {
    this.callbacks = callbacks
    this.panel?.setCallbacks(callbacks)
  }

  public isOpen(): boolean {
    return this.panel ? this.panel.isOpen() : this.wantOpen
  }

  public open(): void {
    if (this.panel) {
      this.panel.open()
      return
    }
    this.wantOpen = true
    void this.ensure()
  }

  public close(): void {
    if (this.panel) this.panel.close()
    else this.wantOpen = false
  }

  public toggle(): void {
    if (this.panel) {
      this.panel.toggle()
      return
    }
    this.wantOpen = !this.wantOpen
    if (this.wantOpen) void this.ensure()
  }

  public render(view: View): void {
    this.lastView = view
    this.panel?.render(view)
  }
}

/** A lazy panel with tabs that can be opened on a given tab (the Ranch Book). */
export class LazyTabbedPanel<
  View,
  Callbacks,
  Tab,
  Panel extends PanelLike<View, Callbacks> & { openTab(tab: Tab): void },
> extends LazyPanel<View, Callbacks, Panel> {
  private pendingTab: Tab | null = null

  public openTab(tab: Tab): void {
    if (this.panel) {
      this.panel.openTab(tab)
      return
    }
    this.pendingTab = tab
    this.wantOpen = true
    void this.ensure()
  }

  protected override openLoaded(panel: Panel): void {
    if (this.pendingTab !== null) panel.openTab(this.pendingTab)
    else panel.open()
  }
}

/** A lazy panel whose coin balance is kept current between full redraws (the breeding den). */
export class LazyBalancePanel<
  View,
  Callbacks,
  Panel extends PanelLike<View, Callbacks> & { setBalance(balance: number): void },
> extends LazyPanel<View, Callbacks, Panel> {
  /** A balance newer than the last view, if one came in before the panel loaded. */
  private balance: number | null = null

  public setBalance(balance: number): void {
    if (this.panel) this.panel.setBalance(balance)
    else this.balance = balance
  }

  public override render(view: View): void {
    this.balance = null
    super.render(view)
  }

  protected override adopt(panel: Panel): void {
    super.adopt(panel)
    if (this.balance !== null) panel.setBalance(this.balance)
    this.balance = null
  }
}
