import { makeSound } from './made-sounds'

/** Makes sounds off the main thread, so the game never stutters while an instrument is built. */
self.onmessage = (event: MessageEvent<{ name: string; sampleRate: number }>) => {
  const { name, sampleRate } = event.data
  const channels = makeSound(name, sampleRate)
  self.postMessage({ name, channels }, { transfer: channels.map((c) => c.buffer as ArrayBuffer) })
}
