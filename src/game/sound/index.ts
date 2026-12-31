import type { AudioSettings } from '@core/settings'
import type { CreatureInstance } from '@systems/creatures'
import type { GameLoop } from '../GameLoop'
import type { GameSystems } from '../SystemsCoordinator'
import type { SoundDirector } from './SoundDirector'

const SLIDERS = {
  soundMaster: 'masterVolume',
  soundMusic: 'musicVolume',
  soundAmbient: 'ambientVolume',
  soundEffects: 'sfxVolume',
} as const satisfies Record<string, keyof AudioSettings>

const input = (id: string) => document.getElementById(id) as HTMLInputElement | null

/**
 * Ties the sound to the game: the Sound settings, and the director, which is only fetched once
 * the player's first click has woken the soundtrack.
 */
export function installSound(
  systems: GameSystems,
  loop: GameLoop,
  /** Creatures that are not in the usual lists: those of a park being visited. */
  extraCreatures: () => CreatureInstance[]
): void {
  const { audio } = systems
  let director: SoundDirector | null = null
  loop.addAlwaysUpdater((dt, now) => director?.update(dt, now))
  audio.onReady(() => {
    if (director) return
    import('./SoundDirector')
      .then((m) => {
        director ??= new m.SoundDirector(systems, extraCreatures)
      })
      .catch(() => {}) // Offline mid-game: clicks and the shutter still sound
  })

  const sync = (settings: AudioSettings) => {
    const on = input('soundOn')
    if (on) on.checked = settings.enabled
    for (const [id, key] of Object.entries(SLIDERS)) {
      const slider = input(id)
      if (slider) slider.value = String(Math.round(settings[key] * 100))
    }
  }
  audio.onSettingsChange(sync)
  sync(audio.getSettings())
  input('soundOn')?.addEventListener('change', (e) =>
    audio.updateSettings({ enabled: (e.target as HTMLInputElement).checked })
  )
  for (const [id, key] of Object.entries(SLIDERS)) {
    input(id)?.addEventListener('input', (e) =>
      audio.updateSettings({ [key]: Number((e.target as HTMLInputElement).value) / 100 })
    )
  }
}
