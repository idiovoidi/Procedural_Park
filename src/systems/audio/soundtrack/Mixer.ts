import { GAME_CONFIG } from '@core/constants'
import type { AudioSettings } from '../types'
import type { SampleBank } from './SampleBank'

export type Bus = 'music' | 'ambient' | 'effects'

export interface PlayOptions {
  bus: Bus
  gain?: number
  rate?: number
  /** Glide to this rate over the sound's length. */
  rateTo?: number
  /** When, on the audio clock. Defaults to now. */
  at?: number
  /** -1 (left) to 1 (right). Ignored when `position` is given. */
  pan?: number
  /** Where in the park the sound comes from. */
  position?: { x: number; y: number; z: number }
  /** 0..1: how much of the place's echo to add. */
  echo?: number
  lowpass?: number
  highpass?: number
  /** Start this far into the sound, play for this long, and fade in and out. */
  offset?: number
  duration?: number
  fadeIn?: number
  fadeOut?: number
  loop?: boolean
}

const V = GAME_CONFIG.SOUND

/**
 * Mixer
 * One gain per volume slider, a shared echo that follows the place, and a gentle limiter, so many
 * sounds at once never distort.
 */
export class Mixer {
  public readonly ctx: BaseAudioContext
  private readonly bank: SampleBank
  private readonly buses: Record<Bus, GainNode>
  private readonly echoIn: Record<Bus, GainNode>
  private readonly master: GainNode
  private readonly rooms: { open: GainNode; cave: GainNode }
  private readonly convolvers: Record<'open' | 'cave', ConvolverNode>
  private hushed = false
  private settings: AudioSettings

  constructor(ctx: BaseAudioContext, bank: SampleBank, settings: AudioSettings) {
    this.ctx = ctx
    this.bank = bank
    this.settings = settings
    const gain = (value: number) => {
      const node = ctx.createGain()
      node.gain.value = value
      return node
    }
    this.master = gain(0)
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -12
    limiter.knee.value = 10
    limiter.ratio.value = 6
    limiter.attack.value = 0.004
    limiter.release.value = 0.22
    this.master.connect(limiter).connect(ctx.destination)

    this.buses = { music: gain(0), ambient: gain(0), effects: gain(0) }
    this.echoIn = { music: gain(0), ambient: gain(0), effects: gain(0) }
    this.rooms = { open: gain(1), cave: gain(0) }
    this.convolvers = { open: ctx.createConvolver(), cave: ctx.createConvolver() }
    for (const bus of ['music', 'ambient', 'effects'] as const) {
      this.buses[bus].connect(this.master)
      this.echoIn[bus].connect(this.rooms.open)
      this.echoIn[bus].connect(this.rooms.cave)
    }
    for (const room of ['open', 'cave'] as const) {
      this.convolvers[room].normalize = false
      this.rooms[room].connect(this.convolvers[room]).connect(this.master)
      void bank.load(`echo-${room}`).then(() => {
        const buffer = bank.get(`echo-${room}`)
        if (buffer) this.convolvers[room].buffer = buffer
      })
    }
    this.apply(0.4)
  }

  public setSettings(settings: AudioSettings): void {
    this.settings = settings
    this.apply(0.05)
  }

  /** Paused: music and background sink away, effects (menu clicks) stay. */
  public setHushed(hushed: boolean): void {
    if (hushed === this.hushed) return
    this.hushed = hushed
    this.apply(0.5)
  }

  /** 0 = open air, 1 = deep in a cave. */
  public setCave(amount: number): void {
    const t = this.ctx.currentTime
    this.rooms.open.gain.setTargetAtTime(1 - amount, t, 1.5)
    this.rooms.cave.gain.setTargetAtTime(amount, t, 1.5)
  }

  private apply(seconds: number): void {
    const s = this.settings
    const t = this.ctx.currentTime
    const set = (param: AudioParam, value: number) => param.setTargetAtTime(value, t, seconds)
    // Squared, because loudness is not heard in a straight line: half way sounds half as loud
    const curve = (v: number) => v * v
    set(this.master.gain, s.enabled ? curve(s.masterVolume) * V.MASTER_GAIN : 0)
    const levels: Record<Bus, number> = {
      music: curve(s.musicVolume) * V.MUSIC_GAIN * (this.hushed ? V.PAUSED_LEVEL : 1),
      ambient: curve(s.ambientVolume) * V.AMBIENT_GAIN * (this.hushed ? 0 : 1),
      effects: curve(s.sfxVolume) * V.EFFECTS_GAIN,
    }
    for (const bus of ['music', 'ambient', 'effects'] as const) {
      set(this.buses[bus].gain, levels[bus])
      set(this.echoIn[bus].gain, levels[bus])
    }
  }

  /** Connect a node of your own to a bus, with some of it going to the echo. */
  public connect(node: AudioNode, bus: Bus, echo = 0): void {
    node.connect(this.buses[bus])
    if (echo <= 0) return
    const send = this.ctx.createGain()
    send.gain.value = echo
    node.connect(send)
    send.connect(this.echoIn[bus])
  }

  /** Play a sound by name. Returns null if it has not loaded yet (it will be there next time). */
  public play(name: string, options: PlayOptions): AudioBufferSourceNode | null {
    const buffer = this.bank.get(name)
    return buffer ? this.playBuffer(buffer, options, this.bank.startOf(name)) : null
  }

  /** Play a note on one of the made instruments. */
  public note(kind: string, midi: number, options: PlayOptions): AudioBufferSourceNode | null {
    const { buffer, rate } = this.bank.pitched(kind, midi)
    return buffer ? this.playBuffer(buffer, { ...options, rate: rate * (options.rate ?? 1) }) : null
  }

  private playBuffer(buffer: AudioBuffer, o: PlayOptions, start = 0): AudioBufferSourceNode {
    const { ctx } = this
    const at = Math.max(o.at ?? ctx.currentTime, ctx.currentTime)
    const rate = o.rate ?? 1
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.playbackRate.value = rate
    const offset = start + (o.offset ?? 0)
    const natural = (buffer.duration - offset) / Math.min(rate, o.rateTo ?? rate)
    const length = o.loop ? (o.duration ?? 0) : Math.min(o.duration ?? natural, natural)
    if (o.rateTo) source.playbackRate.linearRampToValueAtTime(o.rateTo, at + length)

    let node: AudioNode = source
    const filter = (type: BiquadFilterType, frequency: number) => {
      const f = ctx.createBiquadFilter()
      f.type = type
      f.frequency.value = Math.min(frequency, ctx.sampleRate * 0.45)
      f.Q.value = 0.5
      node = node.connect(f)
    }
    if (o.highpass) filter('highpass', o.highpass)
    if (o.lowpass) filter('lowpass', o.lowpass)

    const gain = ctx.createGain()
    const level = o.gain ?? 1
    if (o.fadeIn) {
      gain.gain.setValueAtTime(0, at)
      gain.gain.linearRampToValueAtTime(level, at + o.fadeIn)
    } else {
      gain.gain.setValueAtTime(level, at)
    }
    if (o.fadeOut && length > 0) {
      gain.gain.setValueAtTime(level, Math.max(at + (o.fadeIn ?? 0), at + length - o.fadeOut))
      gain.gain.linearRampToValueAtTime(0, at + length)
    }
    node = node.connect(gain)

    if (o.position) {
      const panner = ctx.createPanner()
      panner.panningModel = 'equalpower'
      panner.distanceModel = 'inverse'
      panner.refDistance = V.NEAR_DISTANCE
      panner.rolloffFactor = V.FALLOFF
      panner.positionX.value = o.position.x
      panner.positionY.value = o.position.y
      panner.positionZ.value = o.position.z
      node = node.connect(panner)
    } else if (o.pan) {
      const panner = ctx.createStereoPanner()
      panner.pan.value = o.pan
      node = node.connect(panner)
    }
    this.connect(node, o.bus, o.echo ?? 0)
    if (o.loop) {
      source.loop = true
      source.start(at, offset)
      if (length > 0) source.stop(at + length)
    } else {
      source.start(at, offset)
      source.stop(at + length)
    }
    return source
  }

  /** Put the ears where the camera is. */
  public setListener(at: Ears): void {
    const l = this.ctx.listener
    if (l.positionX) {
      l.positionX.value = at.x
      l.positionY.value = at.y
      l.positionZ.value = at.z
      l.forwardX.value = at.forwardX
      l.forwardY.value = at.forwardY
      l.forwardZ.value = at.forwardZ
      l.upX.value = 0
      l.upY.value = 1
      l.upZ.value = 0
      return
    }
    // Firefox still has only the older calls
    l.setPosition(at.x, at.y, at.z)
    l.setOrientation(at.forwardX, at.forwardY, at.forwardZ, 0, 1, 0)
  }
}

export interface Ears {
  x: number
  y: number
  z: number
  forwardX: number
  forwardY: number
  forwardZ: number
}
