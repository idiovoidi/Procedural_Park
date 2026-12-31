import { GAME_CONFIG } from '@core/constants'
import type { Rand } from './dsp'
import type { Mixer } from './Mixer'
import type { SampleBank } from './SampleBank'

const T = GAME_CONFIG.SOUND.TRAIN

export interface TrainState {
  /** 0 (standing) to 1 (full speed). */
  speed: number
  /** How well it is heard: 1 on board, less from further away. 0 = not at all. */
  near: number
  pan: number
}

/**
 * Train
 * Steam and iron, from recordings: water on hot stones cut into chuffs, a lift door's clank for the
 * couplings and rail joints, a service bell at the stations. The whistle and the rumble are made.
 * Every beat of it follows the train's real speed.
 */
export class Train {
  private readonly mixer: Mixer
  private readonly bank: SampleBank
  private readonly rand: Rand
  private readonly rumble: { source: AudioBufferSourceNode; gain: GainNode; tone: BiquadFilterNode }
  private readonly hiss: { gain: GainNode }
  private started = false
  private chuffAt = 0
  private chuff = 0
  private jointAt = 0
  private moving = false

  constructor(mixer: Mixer, bank: SampleBank, rand: Rand) {
    this.mixer = mixer
    this.bank = bank
    this.rand = rand
    const { ctx } = mixer
    const source = ctx.createBufferSource()
    const tone = ctx.createBiquadFilter()
    tone.type = 'lowpass'
    tone.frequency.value = 90
    const gain = ctx.createGain()
    gain.gain.value = 0
    source.connect(tone).connect(gain)
    mixer.connect(gain, 'ambient')
    this.rumble = { source, gain, tone }
    const air = ctx.createBiquadFilter()
    air.type = 'highpass'
    air.frequency.value = 2600
    const hiss = ctx.createGain()
    hiss.gain.value = 0
    source.connect(air).connect(hiss)
    mixer.connect(hiss, 'ambient')
    this.hiss = { gain: hiss }
  }

  public update({ speed, near, pan }: TrainState): void {
    const { mixer, bank } = this
    const now = mixer.ctx.currentTime
    if (!this.started) {
      if (near <= 0) return
      const buffer = bank.get('air:2')
      if (!buffer) return
      this.rumble.source.buffer = buffer
      this.rumble.source.loop = true
      this.rumble.source.start()
      this.started = true
    }
    this.rumble.gain.gain.setTargetAtTime(near * (0.12 + speed * 0.88) * T.RUMBLE, now, 0.4)
    this.rumble.tone.frequency.setTargetAtTime(70 + speed * 170, now, 0.4)
    this.hiss.gain.gain.setTargetAtTime(near * (1 - speed) * T.IDLE_HISS, now, 0.8)
    if (near <= 0.01) {
      this.moving = false
      return
    }

    const until = now + T.LOOKAHEAD
    const wasMoving = this.moving
    this.moving = speed > 0.04
    if (this.moving && !wasMoving) {
      // The slack runs out of the couplings, then the first heavy chuffs
      this.clank(now + 0.05, near, pan)
      this.chuffAt = now + 0.5
      this.jointAt = now + 1.4
    }
    if (!this.moving) return

    // Four chuffs to a turn of the wheels, the first a little heavier
    this.chuffAt = Math.max(this.chuffAt, now)
    while (this.chuffAt < until) {
      const heavy = this.chuff++ % 4 === 0
      const effort = 1 - speed * 0.45
      mixer.play('steam', {
        bus: 'ambient',
        at: this.chuffAt,
        offset: this.rand() * 3.8,
        duration: 0.13 + effort * 0.16,
        fadeIn: 0.012,
        fadeOut: 0.09 + effort * 0.12,
        gain: near * (heavy ? 1 : 0.7) * (0.5 + effort * 0.5) * T.CHUFF,
        rate: 0.62 + this.rand() * 0.08 + speed * 0.15,
        lowpass: 1500 + speed * 1500,
        pan,
        echo: 0.2,
      })
      this.chuffAt += 1 / (T.CHUFFS_SLOW + speed * (T.CHUFFS_FAST - T.CHUFFS_SLOW))
    }
    // Wheels over a rail joint: two quick knocks
    this.jointAt = Math.max(this.jointAt, now)
    while (this.jointAt < until) {
      for (const [gap, gain] of [
        [0, 1],
        [0.11 + 0.12 * (1 - speed), 0.7],
      ] as const) {
        mixer.play('tom', {
          bus: 'ambient',
          at: this.jointAt + gap,
          rate: 2.1 + this.rand() * 0.1,
          gain: near * gain * T.JOINT,
          duration: 0.12,
          fadeOut: 0.08,
          highpass: 180,
          pan,
        })
      }
      this.jointAt += T.JOINT_SECONDS / Math.max(0.15, speed)
    }
  }

  private clank(at: number, near: number, pan: number): void {
    this.mixer.play('clank-2', {
      bus: 'effects',
      at,
      offset: 0.2,
      duration: 0.7,
      fadeOut: 0.5,
      gain: near * 0.16,
      rate: 1.25,
      pan,
      echo: 0.3,
    })
  }

  /** The brakes bite on the way into a halt. */
  public brake(near: number, pan: number): void {
    this.mixer.play('brake:1', {
      bus: 'ambient',
      gain: near * T.BRAKE,
      rate: 0.9 + this.rand() * 0.15,
      lowpass: 3200,
      pan,
      echo: 0.35,
    })
  }

  /** Two rings of the bell and a sigh of steam as it pulls in. */
  public arrive(near: number, pan: number): void {
    const at = this.mixer.ctx.currentTime
    for (const [wait, gain] of [
      [0.1, 1],
      [0.75, 0.8],
    ] as const) {
      this.mixer.play('bell', {
        bus: 'effects',
        at: at + wait,
        gain: near * gain * T.BELL,
        pan,
        echo: 0.4,
      })
    }
    this.mixer.play('steam', {
      bus: 'effects',
      at: at + 0.3,
      gain: near * T.CHUFF * 0.45,
      fadeIn: 0.15,
      fadeOut: 1.8,
      duration: 2.6,
      highpass: 900,
      pan,
      echo: 0.3,
    })
  }

  /** The whistle: three pipes blown together, a short and a long. */
  public whistle(near: number, pan: number): void {
    const at = this.mixer.ctx.currentTime + 0.05
    for (const [wait, length] of [
      [0, 0.35],
      [0.55, 1.15],
    ] as const) {
      for (const midi of [74, 78, 81]) {
        this.mixer.note('flute', midi, {
          bus: 'effects',
          at: at + wait,
          offset: 0.1,
          duration: length,
          fadeIn: 0.04,
          fadeOut: 0.2,
          gain: near * T.WHISTLE,
          rate: 1 + (midi - 78) * 0.0006,
          pan,
          echo: 0.8,
        })
      }
      this.mixer.play('steam', {
        bus: 'effects',
        at: at + wait,
        offset: 1,
        duration: length,
        fadeIn: 0.03,
        fadeOut: 0.2,
        gain: near * T.WHISTLE * 0.7,
        highpass: 1800,
        pan,
      })
    }
  }
}
