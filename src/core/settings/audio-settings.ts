/**
 * Sound settings: one volume per slider and an on/off switch. Kept in the browser like the
 * display settings, so they belong to the player and not to a save, and old saves need nothing.
 */

export interface AudioSettings {
  /** 0..1 each. */
  masterVolume: number
  musicVolume: number
  ambientVolume: number
  sfxVolume: number
  /** False = muted. */
  enabled: boolean
}

export const AUDIO_STORAGE_KEY = 'pp.audio-settings'

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  masterVolume: 0.8,
  musicVolume: 0.7,
  ambientVolume: 0.7,
  sfxVolume: 0.8,
  enabled: true,
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>

/** Keep what is valid in whatever was stored; the rest falls back to the defaults. */
export function sanitizeAudioSettings(raw: unknown): AudioSettings {
  const clean = { ...DEFAULT_AUDIO_SETTINGS }
  if (typeof raw !== 'object' || raw === null) return clean
  const r = raw as Record<string, unknown>
  for (const key of ['masterVolume', 'musicVolume', 'ambientVolume', 'sfxVolume'] as const) {
    const v = r[key]
    if (typeof v === 'number' && Number.isFinite(v)) clean[key] = Math.min(1, Math.max(0, v))
  }
  if (typeof r.enabled === 'boolean') clean.enabled = r.enabled
  return clean
}

const browserStorage = (): StorageLike | null => {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

export function loadAudioSettings(storage: StorageLike | null = browserStorage()): AudioSettings {
  try {
    return sanitizeAudioSettings(JSON.parse(storage?.getItem(AUDIO_STORAGE_KEY) ?? 'null'))
  } catch {
    return { ...DEFAULT_AUDIO_SETTINGS }
  }
}

export function saveAudioSettings(
  settings: AudioSettings,
  storage: StorageLike | null = browserStorage()
): void {
  try {
    storage?.setItem(AUDIO_STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // Private browsing or full storage: the settings last until the page is closed
  }
}
