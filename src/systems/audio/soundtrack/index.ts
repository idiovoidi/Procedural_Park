import type { AudioSettings } from '../types'
import { Soundtrack } from './Soundtrack'

export type { Ears } from './Mixer'
export { type SoundScene, Soundtrack } from './Soundtrack'
export type { Speaker, Utterance } from './voices'

/** The soundtrack with its sound-making worker, or without one where workers are not allowed. */
export function createSoundtrack(ctx: AudioContext, settings: AudioSettings): Soundtrack {
  let worker: Worker | null = null
  try {
    worker = new Worker(new URL('./synth.worker.ts', import.meta.url), { type: 'module' })
  } catch {
    // Made on the main thread instead: a hitch now and then beats silence
  }
  return new Soundtrack(ctx, settings, worker)
}
