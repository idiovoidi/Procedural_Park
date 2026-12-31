import { makeSound, PITCH_STEP } from './made-sounds'

/** The stock recordings, by file name without `.mp3` (see recordings/CREDITS.md). */
const FILES = import.meta.glob<string>('../recordings/*.mp3', {
  eager: true,
  query: '?url',
  import: 'default',
})
const RECORDINGS: ReadonlyMap<string, string> = new Map(
  Object.entries(FILES).map(([path, url]) => [path.replace(/^.*\/|\.mp3$/g, ''), url])
)

/** Quieter than this counts as the silence MP3 files start with. */
const SILENCE = 0.004

/**
 * SampleBank
 * Hands out sounds by name: recordings are fetched and decoded, the rest is made in a worker.
 * `get` never waits. The first time a sound is asked for it starts loading and the caller goes
 * without it, so nothing is fetched or built before it is needed and nothing ever blocks.
 */
export class SampleBank {
  private readonly ctx: BaseAudioContext
  private readonly ready = new Map<string, AudioBuffer>()
  private readonly pending = new Map<string, Promise<void>>()
  private readonly starts = new Map<string, number>()
  private worker: Worker | null = null
  private readonly waiting = new Map<string, (channels: Float32Array[]) => void>()

  constructor(ctx: BaseAudioContext, worker: Worker | null = null) {
    this.ctx = ctx
    this.worker = worker
    if (!worker) return
    worker.onmessage = (event: MessageEvent<{ name: string; channels: Float32Array[] }>) => {
      this.waiting.get(event.data.name)?.(event.data.channels)
      this.waiting.delete(event.data.name)
    }
    // A worker that can't start (blocked by the page's rules, say) must not mean silence
    worker.onerror = () => {
      this.worker = null
      for (const [name, done] of this.waiting) done(makeSound(name, this.ctx.sampleRate))
      this.waiting.clear()
    }
  }

  public get(name: string): AudioBuffer | undefined {
    const buffer = this.ready.get(name)
    if (!buffer) void this.load(name)
    return buffer
  }

  /** The nearest pitch that is made for an instrument, and how far to bend it. */
  public pitched(kind: string, midi: number): { buffer?: AudioBuffer; rate: number } {
    const base = Math.round(midi / PITCH_STEP) * PITCH_STEP
    return { buffer: this.get(`${kind}:${base}`), rate: 2 ** ((midi - base) / 12) }
  }

  /** Where the sound really starts, past the silence an MP3 file opens with. */
  public startOf(name: string): number {
    return this.starts.get(name) ?? 0
  }

  public has(name: string): boolean {
    return this.ready.has(name)
  }

  /** Load a sound. Never rejects: a sound that can't be had is simply never heard. */
  public load(name: string): Promise<void> {
    const known = this.pending.get(name)
    if (known) return known
    const url = RECORDINGS.get(name)
    const work = (url ? this.fetchRecording(name, url) : this.make(name)).catch(() => {
      // Offline or refused: stay quiet, and don't ask again on every frame
    })
    this.pending.set(name, work)
    return work
  }

  /** Give memory back. A forgotten sound is made again if it is asked for. */
  public forget(names: readonly string[]): void {
    for (const name of names) {
      if (!this.ready.delete(name)) continue
      this.pending.delete(name)
      this.starts.delete(name)
    }
  }

  private async fetchRecording(name: string, url: string): Promise<void> {
    const response = await fetch(url)
    if (!response.ok) return
    const buffer = await this.ctx.decodeAudioData(await response.arrayBuffer())
    const data = buffer.getChannelData(0)
    const first = data.findIndex((v) => Math.abs(v) > SILENCE)
    this.starts.set(name, Math.max(0, first / buffer.sampleRate - 0.002))
    this.ready.set(name, buffer)
  }

  private async make(name: string): Promise<void> {
    const channels = await new Promise<Float32Array[]>((resolve) => {
      if (!this.worker) {
        resolve(makeSound(name, this.ctx.sampleRate))
        return
      }
      this.waiting.set(name, resolve)
      this.worker.postMessage({ name, sampleRate: this.ctx.sampleRate })
    })
    const buffer = this.ctx.createBuffer(channels.length, channels[0].length, this.ctx.sampleRate)
    for (const [i, data] of channels.entries()) {
      buffer.copyToChannel(data as Float32Array<ArrayBuffer>, i)
    }
    this.ready.set(name, buffer)
  }

  public dispose(): void {
    this.worker?.terminate()
    this.worker = null
  }
}

export const RECORDING_NAMES: readonly string[] = [...RECORDINGS.keys()]
