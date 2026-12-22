import { describe, expect, it, vi } from 'vitest'
import {
  LazyBalancePanel,
  LazyDialog,
  LazyPanel,
  LazyTabbedPanel,
  type PanelLike,
} from './lazy-panel'

type View = { n: number }
type Callbacks = { onPick: () => void }

/** A stand-in panel that records what was done to it, like the real ones (open renders lastView). */
class FakePanel implements PanelLike<View, Callbacks> {
  public log: string[] = []
  public callbacks: Callbacks | null = null
  private open_ = false
  private lastView: View | null = null
  public tab = 'roster'
  public balance: number | null = null
  setAudioCallbacks(): void {
    this.log.push('audio')
  }
  setCallbacks(callbacks: Callbacks): void {
    this.callbacks = callbacks
    this.log.push('callbacks')
  }
  isOpen(): boolean {
    return this.open_
  }
  open(): void {
    this.open_ = true
    this.log.push('open')
    if (this.lastView) this.render(this.lastView)
  }
  close(): void {
    this.open_ = false
    this.log.push('close')
  }
  toggle(): void {
    if (this.open_) this.close()
    else this.open()
  }
  render(view: View): void {
    this.lastView = view
    if (this.open_) this.log.push(`render ${view.n}`)
  }
  openTab(tab: string): void {
    this.tab = tab
    this.open()
  }
  setBalance(balance: number): void {
    this.balance = balance
  }
}

const deferred = () => {
  let resolve: (p: FakePanel) => void = () => {}
  let reject: (e: unknown) => void = () => {}
  const promise = new Promise<FakePanel>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('LazyPanel', () => {
  it('does not load until asked', () => {
    const load = vi.fn(() => Promise.resolve(new FakePanel()))
    const lazy = new LazyPanel(load)
    lazy.setCallbacks({ onPick: () => {} })
    lazy.render({ n: 1 })
    expect(load).not.toHaveBeenCalled()
    expect(lazy.isOpen()).toBe(false)
    expect(lazy.isLoaded()).toBe(false)
  })

  it('opens with the latest view and callbacks once loaded', async () => {
    const panel = new FakePanel()
    const d = deferred()
    const lazy = new LazyPanel(() => d.promise)
    const onPick = () => {}
    lazy.setCallbacks({ onPick })
    lazy.render({ n: 1 })
    lazy.toggle()
    // Open while loading, so managers keep sending fresh views.
    expect(lazy.isOpen()).toBe(true)
    lazy.render({ n: 2 })
    d.resolve(panel)
    await lazy.ensure()
    expect(panel.callbacks?.onPick).toBe(onPick)
    expect(panel.isOpen()).toBe(true)
    expect(panel.log).toEqual(['callbacks', 'open', 'render 2'])
    expect(lazy.isLoaded()).toBe(true)
  })

  it('stays closed if toggled shut before it loads', async () => {
    const panel = new FakePanel()
    const d = deferred()
    const lazy = new LazyPanel(() => d.promise)
    lazy.toggle()
    lazy.toggle()
    expect(lazy.isOpen()).toBe(false)
    d.resolve(panel)
    await lazy.ensure()
    expect(panel.isOpen()).toBe(false)
  })

  it('loads once, then passes calls straight through', async () => {
    const panel = new FakePanel()
    const load = vi.fn(() => Promise.resolve(panel))
    const lazy = new LazyPanel(load)
    await Promise.all([lazy.ensure(), lazy.ensure()])
    expect(load).toHaveBeenCalledTimes(1)
    lazy.toggle()
    lazy.render({ n: 3 })
    expect(panel.log).toEqual(['open', 'render 3'])
    lazy.close()
    expect(lazy.isOpen()).toBe(false)
  })

  it('reports a failed load and can try again', async () => {
    const onError = vi.fn()
    let attempt = 0
    const panel = new FakePanel()
    const lazy = new LazyPanel(() => {
      attempt++
      return attempt === 1 ? Promise.reject(new Error('offline')) : Promise.resolve(panel)
    }, onError)
    lazy.open()
    expect(await lazy.ensure()).toBeNull()
    expect(onError).toHaveBeenCalledTimes(1)
    expect(lazy.isOpen()).toBe(false)
    lazy.open()
    expect(await lazy.ensure()).toBe(panel)
    expect(panel.isOpen()).toBe(true)
  })
})

describe('LazyTabbedPanel', () => {
  it('opens on the tab asked for before it loaded', async () => {
    const panel = new FakePanel()
    const lazy = new LazyTabbedPanel<View, Callbacks, string, FakePanel>(() =>
      Promise.resolve(panel)
    )
    lazy.openTab('park')
    expect(lazy.isOpen()).toBe(true)
    await lazy.ensure()
    expect(panel.tab).toBe('park')
    expect(panel.isOpen()).toBe(true)
  })
})

describe('LazyBalancePanel', () => {
  it('keeps a balance newer than the last view', async () => {
    const panel = new FakePanel()
    const lazy = new LazyBalancePanel<View, Callbacks, FakePanel>(() => Promise.resolve(panel))
    lazy.render({ n: 1 })
    lazy.setBalance(42)
    await lazy.ensure()
    expect(panel.balance).toBe(42)
  })

  it('drops a balance that a later view replaced', async () => {
    const panel = new FakePanel()
    const lazy = new LazyBalancePanel<View, Callbacks, FakePanel>(() => Promise.resolve(panel))
    lazy.setBalance(42)
    lazy.render({ n: 1 })
    await lazy.ensure()
    expect(panel.balance).toBeNull()
  })
})

describe('LazyDialog', () => {
  const make = () => {
    const panel = new FakePanel()
    return { panel, lazy: new LazyDialog(async () => panel) }
  }

  it('keeps the latest of each call until the dialog exists, then opens it', async () => {
    const { panel, lazy } = make()
    lazy.tell('balance', (d) => d.setBalance(1))
    lazy.tell('balance', (d) => d.setBalance(2))
    lazy.toggle()
    expect(lazy.isOpen()).toBe(true)
    await lazy.ensure()
    expect(panel.balance).toBe(2)
    expect(panel.isOpen()).toBe(true)
    lazy.tell('balance', (d) => d.setBalance(3))
    expect(panel.balance).toBe(3)
  })

  it('stays shut when a second press comes while it loads', async () => {
    const { panel, lazy } = make()
    lazy.toggle()
    lazy.toggle()
    await lazy.ensure()
    expect(panel.isOpen()).toBe(false)
  })

  it('can try again after its code failed to load', async () => {
    const panel = new FakePanel()
    let tries = 0
    const failed = vi.fn()
    const lazy = new LazyDialog(async () => {
      if (tries++ === 0) throw new Error('offline')
      return panel
    }, failed)
    lazy.open()
    expect(await lazy.ensure()).toBeNull()
    expect(failed).toHaveBeenCalledOnce()
    expect(lazy.isOpen()).toBe(false)
    lazy.open()
    await lazy.ensure()
    expect(panel.isOpen()).toBe(true)
  })
})
