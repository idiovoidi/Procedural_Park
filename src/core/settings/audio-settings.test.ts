import { describe, expect, it } from 'vitest'
import {
  AUDIO_STORAGE_KEY,
  DEFAULT_AUDIO_SETTINGS,
  loadAudioSettings,
  sanitizeAudioSettings,
  saveAudioSettings,
} from './audio-settings'

const store = (value: string | null) => {
  let held = value
  const setItem = (_key: string, next: string) => {
    held = next
  }
  return { getItem: () => held, setItem }
}

describe('audio settings', () => {
  it('survive a round trip', () => {
    const storage = store(null)
    const mine = { ...DEFAULT_AUDIO_SETTINGS, musicVolume: 0.25, enabled: false }
    saveAudioSettings(mine, storage)
    expect(loadAudioSettings(storage)).toEqual(mine)
    expect(AUDIO_STORAGE_KEY).toBe('pp.audio-settings')
  })

  it('fall back to the defaults on anything unreadable, value by value', () => {
    for (const bad of [null, '', 'nope', '[]', '7', 'null']) {
      expect(loadAudioSettings(store(bad))).toEqual(DEFAULT_AUDIO_SETTINGS)
    }
    expect(
      sanitizeAudioSettings({ masterVolume: 9, musicVolume: -1, sfxVolume: 'loud', enabled: 'no' })
    ).toEqual({ ...DEFAULT_AUDIO_SETTINGS, masterVolume: 1, musicVolume: 0 })
  })

  it('do not mind storage that throws', () => {
    const angry = {
      getItem: () => {
        throw new Error('denied')
      },
      setItem: () => {
        throw new Error('denied')
      },
    }
    expect(loadAudioSettings(angry)).toEqual(DEFAULT_AUDIO_SETTINGS)
    expect(() => saveAudioSettings(DEFAULT_AUDIO_SETTINGS, angry)).not.toThrow()
  })
})
