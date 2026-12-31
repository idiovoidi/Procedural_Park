/**
 * Sounds made from scratch, as plain sample arrays.
 * Each one models something physical (a plucked string, a struck bar, breath in a pipe, wind)
 * instead of a bare tone, because bare tones are what makes generated sound feel synthetic.
 * Pure functions of their arguments and `rand`, so they run in a worker, in tests and offline.
 */

const TAU = Math.PI * 2

export type Rand = () => number

/** Small, fast seeded random numbers (mulberry32). */
export function seeded(seed: number): Rand {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const midiToHz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12)

/** Scale to a peak and fade the last few milliseconds, so nothing ends in a click. */
function finish(data: Float32Array, peak: number, sr: number, fade = 0.02): Float32Array {
  let max = 1e-9
  for (const v of data) max = Math.max(max, Math.abs(v))
  const n = Math.min(data.length, Math.floor(fade * sr))
  for (let i = 0; i < data.length; i++) data[i] *= peak / max
  for (let i = 0; i < n; i++) data[data.length - 1 - i] *= i / n
  return data
}

/** A two-pole resonator: rings at `freq` for about `decay` seconds when fed. */
function resonator(freq: number, decay: number, sr: number): (x: number) => number {
  const r = Math.exp(-3 / (decay * sr))
  const a1 = 2 * r * Math.cos((TAU * freq) / sr)
  const a2 = -r * r
  const g = 1 - r
  let y1 = 0
  let y2 = 0
  return (x) => {
    const y = g * x + a1 * y1 + a2 * y2
    y2 = y1
    y1 = y
    return y
  }
}

/** One-pole low-pass. */
function lowpass(freq: number, sr: number): (x: number) => number {
  const k = 1 - Math.exp((-TAU * freq) / sr)
  let y = 0
  return (x) => {
    y += k * (x - y)
    return y
  }
}

// ---- Instruments -------------------------------------------------------------------------------

/**
 * A plucked gut string: a burst of noise circulating in a string-length delay that loses its
 * bright parts first (Karplus-Strong), played near the middle, through a small wooden body.
 */
export function pluck(midi: number, sr: number, rand: Rand, seconds = 3.2): Float32Array {
  const freq = midiToHz(midi)
  const out = new Float32Array(Math.floor(seconds * sr))
  const period = sr / freq
  const len = Math.floor(period - 0.5)
  const frac = period - 0.5 - len
  const line = new Float32Array(len + 1)
  const soft = lowpass(Math.min(5200, 900 + freq * 5), sr)
  for (let i = 0; i <= len; i++) line[i] = soft(rand() * 2 - 1)
  // Plucking at 1/3 of the string cancels every third partial: rounder, more like a finger
  const pick = Math.max(1, Math.floor(len / 3))
  const start = Float32Array.from(line)
  for (let i = 0; i <= len; i++) line[i] = start[i] - 0.85 * start[(i + len + 1 - pick) % (len + 1)]

  // Lower strings ring longer
  const loss = 0.001 ** (1 / (freq * (2.2 + 220 / freq)))
  const body = [
    { ring: resonator(104, 0.09, sr), mix: 1.1 },
    { ring: resonator(212, 0.07, sr), mix: 0.8 },
    { ring: resonator(396, 0.04, sr), mix: 0.45 },
  ]
  let index = 0
  let last = 0
  let apX = 0
  let apY = 0
  const c = (1 - frac) / (1 + frac)
  for (let i = 0; i < out.length; i++) {
    const x = line[index]
    const damped = (0.52 * x + 0.48 * last) * loss
    last = x
    const tuned = c * damped + apX - c * apY
    apX = damped
    apY = tuned
    line[index] = tuned
    index = (index + 1) % len
    let wood = 0
    for (const b of body) wood += b.ring(x) * b.mix
    out[i] = x * 0.75 + wood
  }
  const attack = Math.floor(0.002 * sr)
  for (let i = 0; i < attack; i++) out[i] *= i / attack
  return finish(out, 0.8, sr, 0.3)
}

interface Mode {
  ratio: number
  gain: number
  decay: number
}

/** A struck bar or bowl: each of its modes rings and dies at its own rate. */
function struck(
  freq: number,
  modes: readonly Mode[],
  sr: number,
  seconds: number,
  rand: Rand,
  knock: { gain: number; freq: number; decay: number }
): Float32Array {
  const out = new Float32Array(Math.floor(seconds * sr))
  for (const mode of modes) {
    const f = freq * mode.ratio
    if (f > sr * 0.45) continue
    // Real objects are never perfectly even: two close tones per mode give a slow shimmer
    for (const [spread, share] of [
      [0, 0.78],
      [1, 0.22],
    ] as const) {
      const w = (TAU * (f + spread * (0.6 + rand() * 0.8))) / sr
      const phase = rand() * 0.4
      const k = -4.6 / (mode.decay * sr)
      for (let i = 0; i < out.length; i++) {
        const env = Math.exp(k * i)
        if (env < 0.0004) break
        out[i] += Math.sin(w * i + phase) * env * mode.gain * share
      }
    }
  }
  const tap = resonator(knock.freq, knock.decay, sr)
  const n = Math.floor(0.09 * sr)
  for (let i = 0; i < n; i++) {
    out[i] += tap((rand() * 2 - 1) * Math.exp(-i / (0.004 * sr))) * knock.gain
  }
  const attack = Math.floor(0.0015 * sr)
  for (let i = 0; i < attack; i++) out[i] *= i / attack
  return finish(out, 0.8, sr, 0.15)
}

/** A thumb piano: a metal tongue on a hollow box, with the thud of the box under it. */
export function kalimba(midi: number, sr: number, rand: Rand): Float32Array {
  const f = midiToHz(midi)
  const life = Math.min(1.9, 1.1 + 180 / f)
  return struck(
    f,
    [
      { ratio: 1, gain: 1, decay: life },
      { ratio: 2.01, gain: 0.09, decay: life * 0.45 },
      { ratio: 5.42, gain: 0.13, decay: 0.16 },
      { ratio: 8.93, gain: 0.05, decay: 0.07 },
    ],
    sr,
    2.2,
    rand,
    { gain: 9, freq: 190, decay: 0.05 }
  )
}

/** A wooden bar over a tube. */
export function marimba(midi: number, sr: number, rand: Rand): Float32Array {
  const f = midiToHz(midi)
  const life = Math.min(1.6, 0.5 + 170 / f)
  return struck(
    f,
    [
      { ratio: 1, gain: 1, decay: life },
      { ratio: 3.93, gain: 0.22, decay: life * 0.3 },
      { ratio: 9.24, gain: 0.06, decay: 0.05 },
    ],
    sr,
    1.9,
    rand,
    { gain: 12, freq: 420, decay: 0.025 }
  )
}

/** A glass bowl or a small bell: slow to die, faintly out of tune with itself. */
export function glassBell(midi: number, sr: number, rand: Rand): Float32Array {
  const f = midiToHz(midi)
  return struck(
    f,
    [
      { ratio: 1, gain: 1, decay: 3.4 },
      { ratio: 2.32, gain: 0.25, decay: 1.9 },
      { ratio: 4.25, gain: 0.12, decay: 0.9 },
      { ratio: 6.63, gain: 0.05, decay: 0.4 },
    ],
    sr,
    4,
    rand,
    { gain: 1.5, freq: 2600, decay: 0.01 }
  )
}

/** A wooden flute: breath noise shaped by the pipe, a tone that settles, vibrato that grows. */
export function flute(midi: number, sr: number, rand: Rand, seconds = 2.8): Float32Array {
  const f = midiToHz(midi)
  const out = new Float32Array(Math.floor(seconds * sr))
  const pipe = resonator(f, 0.03, sr)
  const pipe2 = resonator(f * 2, 0.02, sr)
  const air = lowpass(3800, sr)
  let phase = 0
  let drift = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / sr
    const left = seconds - t
    const env = Math.min(1, t / 0.12) * Math.min(1, left / 0.7)
    drift += (rand() - 0.5) * 0.00006 - drift * 0.0002
    const vib = Math.sin(TAU * 4.7 * t) * 0.0045 * Math.min(1, Math.max(0, (t - 0.5) / 0.9))
    const scoop = -0.018 * Math.exp(-t / 0.05)
    phase += (TAU * f * (1 + vib + scoop + drift)) / sr
    const tone =
      Math.sin(phase) +
      0.2 * Math.sin(phase * 2) +
      0.09 * Math.sin(phase * 3 + 0.6) +
      0.02 * Math.sin(phase * 4)
    const n = rand() * 2 - 1
    const breath = pipe(n) * 5 + pipe2(n) * 2.4 + air(n) * 0.05
    const chiff = Math.exp(-t / 0.05) * 1.4
    out[i] = (tone * 0.55 * (1 - Math.exp(-t / 0.06)) + breath * (0.5 + chiff)) * env * env
  }
  return finish(out, 0.75, sr, 0.05)
}

/** A round, short upright bass note. */
export function bass(midi: number, sr: number, rand: Rand): Float32Array {
  const f = midiToHz(midi)
  const out = new Float32Array(Math.floor(2.4 * sr))
  const thump = resonator(85, 0.05, sr)
  for (let i = 0; i < out.length; i++) {
    const t = i / sr
    const w = TAU * f * t
    const env = Math.min(1, t / 0.008) * Math.exp(-t / 0.75)
    const tone =
      Math.sin(w) +
      0.5 * Math.sin(2 * w + 0.3) * Math.exp(-t / 0.35) +
      0.22 * Math.sin(3 * w) * Math.exp(-t / 0.16)
    out[i] = tone * env + thump((rand() * 2 - 1) * Math.exp(-t / 0.006)) * 3
  }
  return finish(out, 0.8, sr, 0.3)
}

/** In-place inverse FFT (radix 2) of a spectrum, returning its real part. */
function inverseFft(re: Float32Array, im: Float32Array): Float32Array {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      ;[re[i], re[j]] = [re[j], re[i]]
      ;[im[i], im[j]] = [im[j], im[i]]
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1
    const cos = new Float64Array(half)
    const sin = new Float64Array(half)
    for (let k = 0; k < half; k++) {
      cos[k] = Math.cos((TAU * k) / len)
      sin[k] = Math.sin((TAU * k) / len)
    }
    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < half; k++) {
        const a = i + k
        const b = a + half
        const xr = re[b] * cos[k] - im[b] * sin[k]
        const xi = re[b] * sin[k] + im[b] * cos[k]
        re[b] = re[a] - xr
        im[b] = im[a] - xi
        re[a] += xr
        im[a] += xi
      }
    }
  }
  return re
}

/**
 * A slow ensemble (many players on one note) that loops without a seam: every harmonic is a small
 * cloud of frequencies with random phases, turned into sound in one go. Two takes make it stereo.
 */
export function ensemble(
  midi: number,
  sr: number,
  rand: Rand,
  tone: 'strings' | 'voices'
): Float32Array[] {
  const n = 1 << 17
  const f0 = midiToHz(midi)
  const take = () => {
    const re = new Float32Array(n)
    const im = new Float32Array(n)
    for (let h = 1; h * f0 < Math.min(7000, sr * 0.45); h++) {
      const f = h * f0
      let amp = tone === 'strings' ? 1 / h ** 1.45 : 1 / h ** 1.9
      if (tone === 'voices') {
        // The mouth's resonances for a soft "oo-ah"
        amp *=
          0.35 + Math.exp(-(((f - 480) / 260) ** 2)) * 1.6 + Math.exp(-(((f - 980) / 300) ** 2))
      } else {
        amp *= 1 / (1 + (f / 2600) ** 2)
      }
      const width = (f * (2 ** (18 / 1200) - 1) + 0.5) * (tone === 'voices' ? 1.25 : 1)
      const centre = (f * n) / sr
      const spread = (width * n) / sr
      const from = Math.max(1, Math.floor(centre - spread * 3))
      const to = Math.min(n / 2 - 1, Math.ceil(centre + spread * 3))
      for (let b = from; b <= to; b++) {
        const a = (amp / spread) * Math.exp(-(((b - centre) / spread) ** 2))
        const ph = rand() * TAU
        re[b] += a * Math.cos(ph)
        im[b] += a * Math.sin(ph)
      }
    }
    return inverseFft(re, im)
  }
  const pair = [take(), take()]
  for (const side of pair) {
    let sum = 0
    for (const v of side) sum += v * v
    const g = 0.2 / Math.sqrt(sum / n)
    for (let i = 0; i < n; i++) side[i] *= g
  }
  return pair
}

// ---- Air and space -----------------------------------------------------------------------------

/** Noise with equal weight per octave, blended end to start so it loops without a seam. */
export function airNoise(sr: number, rand: Rand, seconds: number): Float32Array {
  const n = Math.floor(seconds * sr)
  const lap = Math.floor(0.5 * sr)
  const raw = new Float32Array(n + lap)
  const b = [0, 0, 0, 0, 0, 0, 0]
  for (let i = 0; i < raw.length; i++) {
    const w = rand() * 2 - 1
    b[0] = 0.99886 * b[0] + w * 0.0555179
    b[1] = 0.99332 * b[1] + w * 0.0750759
    b[2] = 0.969 * b[2] + w * 0.153852
    b[3] = 0.8665 * b[3] + w * 0.3104856
    b[4] = 0.55 * b[4] + w * 0.5329522
    b[5] = -0.7616 * b[5] - w * 0.016898
    raw[i] = b[0] + b[1] + b[2] + b[3] + b[4] + b[5] + b[6] + w * 0.5362
    b[6] = w * 0.115926
  }
  const out = raw.slice(0, n)
  for (let i = 0; i < lap; i++) {
    const x = i / lap
    out[i] = raw[i] * Math.sqrt(x) + raw[n + i] * Math.sqrt(1 - x)
  }
  for (let i = 0; i < n; i++) out[i] *= 0.12
  return out
}

/** The echo of a place: early reflections, then a tail that loses its brightness as it fades. */
export function echo(sr: number, rand: Rand, seconds: number, bright: number): Float32Array[] {
  const n = Math.floor(seconds * sr)
  return [0, 1].map(() => {
    const out = new Float32Array(n)
    let y = 0
    for (let i = 0; i < n; i++) {
      const t = i / n
      const k = bright * (1 - t) ** 1.5 + 0.03
      y += k * (rand() * 2 - 1 - y)
      out[i] = y * Math.exp(-6.2 * t) * Math.min(1, i / (0.012 * sr))
    }
    for (let r = 0; r < 9; r++) {
      out[Math.floor((0.007 + rand() * 0.07) * sr)] += (rand() - 0.5) * 0.7 * (1 - r / 12)
    }
    let sum = 0
    for (const v of out) sum += v * v
    const g = 1 / Math.sqrt(sum)
    for (let i = 0; i < n; i++) out[i] *= g
    return out
  })
}

/** Iron shoes on iron wheels: a few thin, unsteady squeals that sink as the wheels slow. */
export function brake(sr: number, rand: Rand, seconds = 2.6): Float32Array {
  const n = Math.floor(seconds * sr)
  const out = new Float32Array(n)
  const squeals = [1240, 1873, 2710].map((f, i) => ({
    f: f * (0.98 + rand() * 0.04),
    phase: rand() * TAU,
    level: 1 / (1 + i * 0.7),
    flutter: 5 + rand() * 6,
  }))
  let grit = 0
  for (let i = 0; i < n; i++) {
    const x = i / n
    grit += (rand() * 2 - 1 - grit) * 0.02
    const shape = Math.sin(Math.PI * x ** 0.7) ** 1.4
    let v = 0
    for (const s of squeals) {
      s.phase += (TAU * s.f * (1 - 0.16 * x * x) * (1 + grit * 0.05)) / sr
      v += Math.sin(s.phase) * s.level * (0.6 + 0.4 * Math.sin(TAU * s.flutter * (i / sr)))
    }
    out[i] = shape * v * (0.7 + grit * 2)
  }
  return finish(out, 0.6, sr)
}

// ---- Wildlife ----------------------------------------------------------------------------------

/** One field cricket: three or four quick pulses per chirp, over and over, never quite even. */
export function cricket(sr: number, rand: Rand, seconds = 6): Float32Array {
  const out = new Float32Array(Math.floor(seconds * sr))
  const f = 3900 + rand() * 900
  const pulses = 3 + Math.floor(rand() * 2)
  const gap = 0.42 + rand() * 0.35
  let t = rand() * 0.3
  while (t < seconds - 0.3) {
    const strength = 0.75 + rand() * 0.25
    for (let p = 0; p < pulses; p++) {
      const start = Math.floor((t + p * 0.034) * sr)
      const len = Math.floor(0.021 * sr)
      const fp = f * (1 - p * 0.004)
      for (let i = 0; i < len; i++) {
        const x = i / len
        // The wing's teeth: a tone made of tiny catches, not a steady whistle
        const teeth = 0.75 + 0.25 * Math.sin(TAU * 620 * (i / sr))
        out[start + i] +=
          Math.sin((TAU * fp * i) / sr) *
          Math.sin(Math.PI * x) ** 1.3 *
          teeth *
          strength *
          (0.6 + p * 0.15)
      }
    }
    t += gap * (0.9 + rand() * 0.2)
    if (rand() < 0.05) t += 0.8 + rand()
  }
  return finish(out, 0.6, sr)
}

/** A small bird's phrase. Each `kind` is a species: the same shape every time, never the same take. */
export function birdsong(kind: number, sr: number, rand: Rand): Float32Array {
  const species = seeded(911 + kind * 7919)
  const base = 2300 + species() * 2600
  const count = 2 + Math.floor(species() * 5)
  const syllables = Array.from({ length: count }, () => ({
    from: base * (0.8 + species() * 0.5),
    to: base * (0.8 + species() * 0.5),
    bend: (species() - 0.5) * 0.35,
    length: 0.05 + species() * 0.14,
    rest: 0.03 + species() * 0.09,
    buzz: species() < 0.3 ? 30 + species() * 50 : 0,
  }))
  const repeats = 1 + Math.floor(species() * 3)
  const stretch = 0.92 + rand() * 0.16
  const lift = 0.97 + rand() * 0.06
  const total = repeats * syllables.reduce((s, y) => s + y.length + y.rest, 0) * stretch
  const out = new Float32Array(Math.floor((total + 0.15) * sr))
  let at = 0.01
  for (let r = 0; r < repeats; r++) {
    for (const y of syllables) {
      const len = Math.floor(y.length * stretch * sr)
      const start = Math.floor(at * sr)
      const loud = 0.6 + rand() * 0.4
      let phase = 0
      for (let i = 0; i < len; i++) {
        const x = i / len
        const f = (y.from + (y.to - y.from) * x) * (1 + y.bend * Math.sin(Math.PI * x)) * lift
        phase += (TAU * f) / sr
        const flutter = y.buzz ? 0.6 + 0.4 * Math.sin((TAU * y.buzz * i) / sr) : 1
        const env = Math.sin(Math.PI * x ** 0.7) ** 1.5
        out[start + i] += (Math.sin(phase) + 0.08 * Math.sin(2 * phase)) * env * flutter * loud
      }
      at += (y.length + y.rest) * stretch
    }
  }
  return finish(out, 0.6, sr)
}

/** An owl a long way off: "hoo, hoo-hoo". */
export function owl(sr: number, rand: Rand): Float32Array {
  const out = new Float32Array(Math.floor(2.9 * sr))
  const f = 330 + rand() * 60
  const air = resonator(f, 0.02, sr)
  for (const [at, len, gain] of [
    [0.05, 0.55, 1],
    [1.15, 0.22, 0.7],
    [1.5, 0.95, 0.95],
  ]) {
    const start = Math.floor(at * sr)
    const n = Math.floor(len * sr)
    let phase = 0
    for (let i = 0; i < n; i++) {
      const x = i / n
      phase += (TAU * f * (1 + 0.05 * Math.sin(Math.PI * x) - 0.04 * x)) / sr
      const wobble = 1 - 0.15 * Math.sin((TAU * 7 * i) / sr) * x
      const env = Math.sin(Math.PI * x ** 0.6) ** 1.2 * wobble
      const tone = Math.sin(phase) + 0.12 * Math.sin(phase * 2) + 0.05 * Math.sin(phase * 3)
      out[start + i] += (tone + air(rand() * 2 - 1) * 1.5) * env * gain
    }
  }
  return finish(out, 0.6, sr)
}
