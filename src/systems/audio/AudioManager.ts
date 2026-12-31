import { type AudioSettings, loadAudioSettings, saveAudioSettings } from '@core/settings'
import type { SoundScene, Soundtrack, Speaker, Utterance } from './soundtrack'
import type { Ears } from './soundtrack/Mixer'
import type { SoundEffect } from './types'

/** Browsers only let sound start from one of these. */
const GESTURES = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const

/**
 * AudioManager
 * The small part of the sound that is there from the start: the settings, and waking up. Browsers
 * keep a page silent until the player clicks or presses a key, so the soundtrack itself (code,
 * recordings and instruments) is only fetched at that first touch, and not at all while muted.
 * Everything here is safe to call before then; it just isn't heard.
 */
export class AudioManager {
  private settings: AudioSettings = loadAudioSettings()
  private ctx: AudioContext | null = null
  private soundtrack: Soundtrack | null = null
  private loading = false
  private broken = false
  private paused = false
  private readonly readyListeners = new Set<() => void>()
  private readonly settingsListeners = new Set<(settings: AudioSettings) => void>()

  constructor() {
    for (const type of GESTURES) {
      window.addEventListener(type, this.wake, { capture: true, passive: true })
    }
    // Nobody is listening to a tab they can't see
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return
      if (document.hidden) void this.ctx.suspend().catch(() => {})
      else if (this.settings.enabled) void this.ctx.resume().catch(() => {})
    })
  }

  /**
   * Start, or carry on after the browser stopped the sound (a phone call, a locked screen). Must
   * run inside a click or key press, which is why it stays on every one of them.
   */
  private readonly wake = (): void => {
    if (this.broken || !this.settings.enabled || document.hidden) return
    if (this.ctx) {
      if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {})
      return
    }
    const Context = window.AudioContext ?? window.webkitAudioContext
    try {
      this.ctx = new Context({ latencyHint: 'interactive' })
    } catch {
      this.broken = true
      return
    }
    void this.ctx.resume().catch(() => {})
    void this.load(this.ctx)
  }

  private async load(ctx: AudioContext): Promise<void> {
    if (this.loading) return
    this.loading = true
    try {
      const { createSoundtrack } = await import('./soundtrack')
      this.soundtrack = createSoundtrack(ctx, this.settings)
      this.soundtrack.setPaused(this.paused)
      for (const listener of this.readyListeners) listener()
    } catch {
      // The download failed: let the next click try again with a fresh context
      this.ctx = null
      void ctx.close().catch(() => {})
    } finally {
      this.loading = false
    }
  }

  /** Runs once the soundtrack is there (at once if it already is). */
  public onReady(listener: () => void): void {
    this.readyListeners.add(listener)
    if (this.soundtrack) listener()
  }

  public isReady(): boolean {
    return this.soundtrack !== null
  }

  public playSoundEffect(effect: SoundEffect, volume = 1): void {
    if (this.canPlay()) this.soundtrack?.play(effect, volume)
  }

  /** Let a creature speak from where it stands. */
  public speak(
    speaker: Speaker,
    meaning: Utterance,
    position: { x: number; y: number; z: number },
    volume = 1
  ): void {
    if (this.canPlay()) this.soundtrack?.speak(speaker, meaning, position, volume)
  }

  public setEars(ears: Ears): void {
    this.soundtrack?.setEars(ears)
  }

  /** Call a few times a second with what is around the player. */
  public update(scene: SoundScene): void {
    if (this.canPlay()) this.soundtrack?.update(scene)
  }

  /** The train, `near` 0 to 1 and `pan` -1 (left) to 1 (right). */
  public trainArrives(near: number, pan = 0): void {
    if (this.canPlay()) this.soundtrack?.trainArrives(near, pan)
  }

  public trainWhistles(near: number, pan = 0): void {
    if (this.canPlay()) this.soundtrack?.trainWhistles(near, pan)
  }

  public trainBrakes(near: number, pan = 0): void {
    if (this.canPlay()) this.soundtrack?.trainBrakes(near, pan)
  }

  public setPaused(paused: boolean): void {
    this.paused = paused
    this.soundtrack?.setPaused(paused)
  }

  private canPlay(): boolean {
    return this.settings.enabled && this.ctx?.state === 'running'
  }

  public getSettings(): AudioSettings {
    return { ...this.settings }
  }

  public updateSettings(patch: Partial<AudioSettings>): void {
    const turnedOn = patch.enabled === true && !this.settings.enabled
    this.settings = { ...this.settings, ...patch }
    saveAudioSettings(this.settings)
    this.soundtrack?.setSettings(this.settings)
    // Asleep while muted, so silence costs no battery
    if (!this.settings.enabled) void this.ctx?.suspend().catch(() => {})
    else if (turnedOn) this.wake()
    for (const listener of this.settingsListeners) listener(this.getSettings())
  }

  /** Mute or unmute. Returns whether the sound is now on. */
  public toggle(): boolean {
    this.updateSettings({ enabled: !this.settings.enabled })
    return this.settings.enabled
  }

  public onSettingsChange(listener: (settings: AudioSettings) => void): void {
    this.settingsListeners.add(listener)
  }

  /** Which music is playing, for tests and the debug panel. */
  public getMoodId(): string | null {
    return this.soundtrack?.getMoodId() ?? null
  }

  /** Leave for good: called when the game stops. */
  public stop(): void {
    for (const type of GESTURES) window.removeEventListener(type, this.wake, { capture: true })
    this.soundtrack?.dispose()
    this.soundtrack = null
    void this.ctx?.close().catch(() => {})
    this.ctx = null
  }
}
