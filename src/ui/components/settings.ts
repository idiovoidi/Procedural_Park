import { GAME_CONFIG } from '@core/constants'
import type { ShaderConfig } from '@rendering/shaders'
import { button, Dialog, el } from '../kit'

/** The ride speed one +/- key press moves to, kept inside the slider's range. */
export function nextRideSpeed(current: number, direction: 1 | -1): number {
  const base = Number.isFinite(current) ? current : GAME_CONFIG.CAMERA_SPEED_DEFAULT
  const raw = base + direction * GAME_CONFIG.RIDE_SPEED_KEY_STEP
  const clamped = Math.min(GAME_CONFIG.RIDE_SPEED_MAX, Math.max(GAME_CONFIG.RIDE_SPEED_MIN, raw))
  return Math.round(clamped * 1000) / 1000
}

type Choice = readonly [value: string, label: string]

const QUALITY: readonly Choice[] = [
  ['auto', 'Auto (keeps it smooth)'],
  ['high', 'High'],
  ['medium', 'Medium'],
  ['low', 'Low'],
]
const SIZES: readonly Choice[] = [
  ['0.85', 'Small'],
  ['1', 'Normal'],
  ['1.15', 'Large'],
  ['1.3', 'Larger'],
  ['1.5', 'Largest'],
]
const TOUCH: readonly Choice[] = [
  ['auto', 'Auto'],
  ['on', 'On'],
  ['off', 'Off'],
]

/** Settings. DisplaySettingsManager binds the display controls and game/sound the volumes by their ids. */
export class Settings extends Dialog {
  private slider: HTMLInputElement
  private speedLabel: HTMLSpanElement

  public onRideSpeedChange?: (speed: number) => void
  public onRestartRide?: () => void
  /** The clock on the park sign (and N): tell the player the time of day. */
  public onTimeOfDay?: () => void
  public onShaderConfigChange?: (config: Partial<ShaderConfig>) => void
  public onShaderToggle?: (enabled: boolean) => void
  public onShaderPresetLoad?: (preset: ShaderConfig) => void
  public onAutoPerformanceToggle?: (enabled: boolean) => void
  public onShowCreatureInfoChange?: (enabled: boolean) => void
  public onShaderSettingsClick?: () => void

  constructor() {
    super({ id: 'settings-panel', title: 'Settings', icon: 'settings', size: 'narrow' })

    this.slider = el('input')
    this.slider.type = 'range'
    this.slider.id = 'rideSpeed'
    this.slider.min = String(GAME_CONFIG.RIDE_SPEED_MIN)
    this.slider.max = String(GAME_CONFIG.RIDE_SPEED_MAX)
    this.slider.step = String(GAME_CONFIG.RIDE_SPEED_KEY_STEP)
    this.slider.value = String(GAME_CONFIG.CAMERA_SPEED_DEFAULT)
    this.speedLabel = el('span', 'setting-value')
    this.speedLabel.id = 'rideSpeedValue'
    this.showSpeed(GAME_CONFIG.CAMERA_SPEED_DEFAULT)
    this.slider.addEventListener('input', () => {
      const speed = Number.parseFloat(this.slider.value)
      this.showSpeed(speed)
      this.onRideSpeedChange?.(speed)
    })

    const info = toggle('showCreatureInfo', true)
    info.addEventListener('change', () => this.onShowCreatureInfoChange?.(info.checked))
    const filter = button('Retro filter', {
      onClick: this.act(() => this.onShaderSettingsClick?.()),
    })
    filter.id = 'shaderSettings'

    this.body.append(
      el('h3', undefined, 'Reading and seeing'),
      setting('uiScaleSelect', 'Text and button size', '', choices('uiScaleSelect', SIZES)),
      setting('highContrast', 'High contrast', '', toggle('highContrast')),
      setting('reducedMotion', 'Reduce motion and flicker', '', toggle('reducedMotion')),
      setting('showCreatureInfo', 'Name the creature ahead of you', '', info),
      el('h3', undefined, 'Sound'),
      setting('soundOn', 'Sound', 'Press 0 to turn it on or off.', toggle('soundOn', true)),
      setting('soundMaster', 'Overall volume', '', volume('soundMaster')),
      setting('soundMusic', 'Music', '', volume('soundMusic')),
      setting(
        'soundAmbient',
        'Background',
        'Wind, water, birds and the train.',
        volume('soundAmbient')
      ),
      setting('soundEffects', 'Effects', 'Creatures, footsteps and menus.', volume('soundEffects')),
      el('h3', undefined, 'Playing'),
      setting('touchSelect', 'Touch controls', '', choices('touchSelect', TOUCH)),
      setting('rideSpeed', 'Train speed', '', this.slider, this.speedLabel),
      setting(
        '',
        'Train',
        'Sends the train back to the start of the track (R)',
        button('Restart the ride', { onClick: this.act(() => this.onRestartRide?.()) })
      ),
      el('h3', undefined, 'Graphics'),
      setting('qualitySelect', 'Detail', '', choices('qualitySelect', QUALITY)),
      setting(
        'shellFur',
        'Layered fur (trial)',
        'Furry creatures grow layered fur up close. Heavier on the graphics card.',
        toggle('shellFur')
      ),
      setting('', 'Filter', 'The old-television look. V turns it on and off.', filter)
    )

    document.getElementById('toggleSettings')?.addEventListener(
      'click',
      this.act(() => this.toggle())
    )
    document.getElementById('dayNightToggle')?.addEventListener(
      'click',
      this.act(() => this.showTimeOfDay())
    )
  }

  /** Say what time of day it is, as the clock on the park sign does (also bound to N). */
  public showTimeOfDay(): void {
    this.onTimeOfDay?.()
  }

  /**
   * Speed the ride up (1) or slow it down (-1), as moving the settings slider does
   * (bound to + and -). Returns the new speed's label.
   */
  public stepRideSpeed(direction: 1 | -1): string {
    const speed = nextRideSpeed(Number.parseFloat(this.slider.value), direction)
    this.slider.value = String(speed)
    this.onRideSpeedChange?.(speed)
    return this.showSpeed(speed)
  }

  private showSpeed(speed: number): string {
    const label = this.getRideSpeedLabel(speed)
    this.speedLabel.textContent = label
    return label
  }

  private getRideSpeedLabel(speed: number): string {
    if (speed <= GAME_CONFIG.CAMERA_SPEED_VERY_SLOW) return 'Very slow'
    if (speed <= GAME_CONFIG.CAMERA_SPEED_DEFAULT) return 'Slow'
    if (speed <= GAME_CONFIG.CAMERA_SPEED_NORMAL) return 'Normal'
    if (speed <= GAME_CONFIG.CAMERA_SPEED_FAST) return 'Fast'
    return 'Very fast'
  }
}

function toggle(id: string, on = false): HTMLInputElement {
  const node = el('input')
  node.type = 'checkbox'
  node.id = id
  node.checked = on
  return node
}

function volume(id: string): HTMLInputElement {
  const node = el('input')
  node.type = 'range'
  node.id = id
  node.max = '100'
  node.step = '5'
  return node
}

function choices(id: string, options: readonly Choice[]): HTMLSelectElement {
  const node = el('select')
  node.id = id
  node.append(...options.map(([value, label]) => new Option(label, value)))
  return node
}

function setting(
  id: string,
  name: string,
  detail: string,
  ...controls: HTMLElement[]
): HTMLDivElement {
  const node = el('div', 'row setting')
  const words = el('label', 'row-words')
  if (id) words.htmlFor = id
  words.append(el('div', 'row-name', name))
  if (detail) words.append(el('div', 'row-detail', detail))
  const side = el('div', 'row-side')
  side.append(...controls)
  node.append(words, side)
  return node
}
