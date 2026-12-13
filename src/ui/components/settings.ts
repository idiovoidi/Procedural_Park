import { GAME_CONFIG } from '@core/constants'
import type { UICallbacks } from '@core/types'
import type { ShaderConfig } from '@rendering/shaders'

/** The ride speed one +/- key press moves to, kept inside the slider's range. */
export function nextRideSpeed(current: number, direction: 1 | -1): number {
  const base = Number.isFinite(current) ? current : GAME_CONFIG.CAMERA_SPEED_DEFAULT
  const raw = base + direction * GAME_CONFIG.RIDE_SPEED_KEY_STEP
  const clamped = Math.min(GAME_CONFIG.RIDE_SPEED_MAX, Math.max(GAME_CONFIG.RIDE_SPEED_MIN, raw))
  return Math.round(clamped * 1000) / 1000
}

export class Settings {
  private settingsPanel: HTMLDivElement
  private toggleSettingsBtn: HTMLButtonElement
  private audioCallbacks: UICallbacks = {}
  private dayNightMode: 'day' | 'night' = 'day'

  // Callback functions
  public onRideSpeedChange?: (speed: number) => void
  public onClearGallery?: () => void
  public onDayNightToggle?: (mode: 'day' | 'night') => void
  public onShaderConfigChange?: (config: Partial<ShaderConfig>) => void
  public onShaderToggle?: (enabled: boolean) => void
  public onShaderPresetLoad?: (preset: ShaderConfig) => void
  public onAutoPerformanceToggle?: (enabled: boolean) => void

  constructor() {
    this.settingsPanel = document.getElementById('settings-panel') as HTMLDivElement
    this.toggleSettingsBtn = document.getElementById('toggleSettings') as HTMLButtonElement

    this.setupEventListeners()
  }

  public setAudioCallbacks(callbacks: UICallbacks) {
    this.audioCallbacks = callbacks
  }

  private handleSettingsClick() {
    this.audioCallbacks.onClick?.()
    this.toggle()
  }

  private setupEventListeners() {
    this.toggleSettingsBtn?.addEventListener('click', () => this.handleSettingsClick())
    this.settingsPanel
      .querySelector('.close-btn')
      ?.addEventListener('click', () => this.handleSettingsClick())

    // Settings controls
    const rideSpeedSlider = document.getElementById('rideSpeed') as HTMLInputElement
    const rideSpeedValue = document.getElementById('rideSpeedValue') as HTMLSpanElement
    const showCreatureInfoCheckbox = document.getElementById('showCreatureInfo') as HTMLInputElement
    const clearGalleryBtn = document.getElementById('clearGallery') as HTMLButtonElement

    rideSpeedSlider?.addEventListener('input', (e) => {
      const value = parseFloat((e.target as HTMLInputElement).value)
      this.onRideSpeedChange?.(value)
      if (rideSpeedValue) rideSpeedValue.textContent = this.getRideSpeedLabel(value)
    })

    showCreatureInfoCheckbox?.addEventListener('change', (e) => {
      const enabled = (e.target as HTMLInputElement).checked
      this.onShowCreatureInfoChange?.(enabled)
    })

    clearGalleryBtn?.addEventListener('click', () => {
      this.onClearGallery?.()
    })

    // Shader settings button
    const shaderSettingsBtn = document.getElementById('shaderSettings') as HTMLButtonElement
    shaderSettingsBtn?.addEventListener('click', () => {
      this.audioCallbacks.onClick?.()
      this.onShaderSettingsClick?.()
    })

    // Day/Night toggle button
    const dayNightToggleBtn = document.getElementById('dayNightToggle') as HTMLButtonElement
    dayNightToggleBtn?.addEventListener('click', () => {
      this.toggleDayNight()
      this.audioCallbacks.onClick?.()
    })
  }

  /** Switch between day and night, as the 🌙 button does (also bound to N). */
  public toggleDayNight(): void {
    const button = document.getElementById('dayNightToggle') as HTMLButtonElement | null
    this.dayNightMode = this.dayNightMode === 'day' ? 'night' : 'day'
    if (button) {
      button.textContent = this.dayNightMode === 'day' ? '🌙 Night Mode' : '☀️ Day Mode'
    }
    this.onDayNightToggle?.(this.dayNightMode)
  }

  /**
   * Speed the ride up (1) or slow it down (-1), as moving the settings slider does
   * (bound to + and -). Returns the new speed's label.
   */
  public stepRideSpeed(direction: 1 | -1): string {
    const slider = document.getElementById('rideSpeed') as HTMLInputElement | null
    const label = document.getElementById('rideSpeedValue') as HTMLSpanElement | null
    const current = slider ? parseFloat(slider.value) : GAME_CONFIG.CAMERA_SPEED_DEFAULT
    const speed = nextRideSpeed(current, direction)
    if (slider) slider.value = String(speed)
    const text = this.getRideSpeedLabel(speed)
    if (label) label.textContent = text
    this.onRideSpeedChange?.(speed)
    return text
  }

  // Additional callbacks
  public onShowCreatureInfoChange?: (enabled: boolean) => void
  public onShaderSettingsClick?: () => void

  public toggle() {
    this.settingsPanel.classList.toggle('hidden')
  }

  private getRideSpeedLabel(speed: number): string {
    if (speed <= GAME_CONFIG.CAMERA_SPEED_VERY_SLOW) return 'Very Slow'
    if (speed <= GAME_CONFIG.CAMERA_SPEED_DEFAULT) return 'Slow'
    if (speed <= GAME_CONFIG.CAMERA_SPEED_NORMAL) return 'Normal'
    if (speed <= GAME_CONFIG.CAMERA_SPEED_FAST) return 'Fast'
    return 'Very Fast'
  }
}
