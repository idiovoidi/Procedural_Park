import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { GAME_CONFIG } from '@core/constants'
import { describe, expect, it } from 'vitest'
import { birdActivity, cricketActivity, habitatFor } from './Ambience'
import { BARS_PER_SECTION, composeBar, layersAt } from './composer'
import { seeded } from './dsp'
import { EFFECT_NAMES, soundsInEffects } from './effects'
import { MusicPlayer, soundsFor } from './MusicPlayer'
import { MADE_KINDS, makeSound } from './made-sounds'
import { ALL_MOODS, moodFor, SHARED_NOTES } from './moods'
import { RECORDING_NAMES } from './SampleBank'
import { Soundtrack } from './Soundtrack'
import { type Speaker, utter } from './voices'

const FOLDER = 'src/systems/audio/recordings'
const known = (name: string) =>
  RECORDING_NAMES.includes(name) || MADE_KINDS.includes(name.split(':')[0])

describe('the music', () => {
  it('writes the same bar every time for the same mood, bar and seed', () => {
    for (const mood of ALL_MOODS) {
      expect(composeBar(mood, 13, 99)).toEqual(composeBar(mood, 13, 99))
    }
  })

  it('stays on the seven shared notes, inside the bar and inside hearing', () => {
    for (const mood of ALL_MOODS) {
      for (let bar = 0; bar < BARS_PER_SECTION * 16; bar++) {
        for (const note of composeBar(mood, bar, 7)) {
          if (note.part !== 'drum' && note.part !== 'drift') {
            expect(SHARED_NOTES).toContain(((note.midi % 12) + 12) % 12)
            expect(note.midi).toBeGreaterThan(24)
            expect(note.midi).toBeLessThan(103)
          }
          expect(note.beat).toBeGreaterThanOrEqual(0)
          expect(note.beat).toBeLessThan(mood.beats)
          expect(note.velocity).toBeGreaterThan(0)
          expect(note.velocity).toBeLessThanOrEqual(1)
        }
      }
    }
  })

  it('leaves a section empty now and then, so only the park is heard', () => {
    const bars = Array.from({ length: BARS_PER_SECTION * 8 }, (_, i) => i)
    const silent = bars.filter((bar) => layersAt(bar).size === 0)
    expect(silent).toHaveLength(BARS_PER_SECTION)
    for (const bar of silent) expect(composeBar(ALL_MOODS[0], bar, 3)).toEqual([])
  })

  it('changes its tune between seeds', () => {
    const lead = (seed: number) =>
      [8, 9, 10, 11]
        .flatMap((bar) => composeBar(ALL_MOODS[0], bar, seed))
        .filter((n) => n.part === 'lead')
        .map((n) => n.midi)
        .join()
    expect(new Set([1, 2, 3, 4, 5].map(lead)).size).toBeGreaterThan(3)
  })
})

describe('places', () => {
  it('gives every world of the game its own music and background', () => {
    const worlds = GAME_CONFIG.MAPS.EXPEDITIONS.map((w) => w.biome)
    const ids = worlds.map((biome) => moodFor(false, biome, false).id)
    expect(ids).not.toContain('park-day')
    expect(new Set(ids).size).toBe(ids.length)
    expect(habitatFor(false, 'crystal_cave').cave).toBe(1)
    expect(habitatFor(false, 'wetland').frogs).toBeGreaterThan(0)
    // Nothing sings over lava
    expect(habitatFor(false, 'lava').birds).toBe(0)
    // and in the Kinlands each region sounds like the land it is
    expect(habitatFor(false, 'snowfield').birds).toBeLessThan(0.2)
    expect(habitatFor(false, 'savanna').frogs).toBe(0)
    expect(habitatFor(false, 'floating_islands').birds).toBeGreaterThan(0.5)
    expect(habitatFor(false, 'lava').lava).toBe(1)
    expect(habitatFor(false, 'floating_islands').chimes).toBe(1)
    expect(habitatFor(false, 'snow').ice).toBe(1)
    const home = habitatFor(true, 'park')
    expect([home.lava, home.chimes, home.ice]).toEqual([0, 0, 0])
  })

  it('knows snow, sky and lava, and falls back to the park for anything else', () => {
    expect(moodFor(false, 'snow', false).id).toBe('open')
    expect(moodFor(false, 'floating', false).id).toBe('sky')
    expect(moodFor(false, 'volcanic', true).id).toBe('fire-night')
    expect(moodFor(false, 'desert', false).id).toBe('dry')
    expect(moodFor(false, 'candy', true).id).toBe('park-night')
    expect(moodFor(true, 'crystal_cave', false).id).toBe('park-day')
    expect(habitatFor(false, 'candy')).toEqual(habitatFor(true, 'park'))
  })

  it('lets birds have the day and crickets the night', () => {
    expect(birdActivity(6)).toBeGreaterThan(birdActivity(13))
    expect(birdActivity(13)).toBeGreaterThan(0)
    for (const hour of [0, 2, 22, 23.9]) {
      expect(birdActivity(hour)).toBe(0)
      expect(cricketActivity(hour)).toBeGreaterThan(0.5)
    }
    for (const hour of [7, 12, 17]) expect(cricketActivity(hour)).toBe(0)
  })
})

describe('sounds', () => {
  it('has a recording or a maker behind every name it uses', () => {
    const names = new Set([...soundsInEffects(), ...ALL_MOODS.flatMap(Soundtrack.soundsOf)])
    expect([...names].filter((n) => !known(n))).toEqual([])
    expect(EFFECT_NAMES.length).toBeGreaterThan(20)
  })

  it('makes clean sounds: something to hear, no breaks, no overload', () => {
    // A low rate keeps this quick; the recipes are the same at any rate
    for (const kind of MADE_KINDS) {
      const name = kind.startsWith('echo')
        ? kind
        : `${kind}:${/air|brake|cricket|bird|owl/.test(kind) ? 1 : 69}`
      for (const channel of makeSound(name, 22050)) {
        let peak = 0
        let broken = 0
        for (const v of channel) {
          if (!Number.isFinite(v)) broken++
          peak = Math.max(peak, Math.abs(v))
        }
        expect(broken, name).toBe(0)
        expect(peak, name).toBeGreaterThan(0.01)
        expect(peak, name).toBeLessThanOrEqual(1.001)
      }
    }
    expect(() => makeSound('kazoo:60', 22050)).toThrow()
  }, 30_000)

  it('credits every recording in CREDITS.md, and nothing that is not there', () => {
    const credits = readFileSync(`${FOLDER}/CREDITS.md`, 'utf8')
    const rows = credits.split('\n').filter((l) => l.startsWith('| `'))
    const credited = rows.flatMap((l) =>
      [...l.split('|')[1].matchAll(/`([^`]+\.mp3)`/g)].map((m) => m[1])
    )
    const files = readdirSync(FOLDER).filter((f) => f.endsWith('.mp3'))
    expect(credited.sort()).toEqual(files.sort())
    for (const row of rows) {
      expect(row).toMatch(/https:\/\//)
      expect(row).toMatch(/CC0/)
    }
    expect(existsSync(`${FOLDER}/CREDITS.md`)).toBe(true)
  })
})

describe('creature voices', () => {
  const archetypes = ['aerial', 'aquatic', 'terrestrial', 'crystalline', 'ethereal'] as const
  const speaker = (patch: Partial<Speaker>): Speaker => ({
    archetype: 'terrestrial',
    bodyPlan: 'quadruped',
    size: 'medium',
    seed: 4,
    temperament: 'curious',
    ...patch,
  })

  it('gives every kind and size a voice the game has', () => {
    for (const archetype of archetypes) {
      for (const size of ['tiny', 'small', 'medium', 'large', 'huge'] as const) {
        for (const bodyPlan of ['quadruped', 'hexapod'] as const) {
          for (let seed = 0; seed < 12; seed++) {
            for (const meaning of ['call', 'happy', 'angry', 'startled'] as const) {
              const said = utter(speaker({ archetype, size, bodyPlan, seed }), meaning, seeded(1))
              expect(said.length).toBeGreaterThan(0)
              for (const s of said) {
                expect(known(s.sound), s.sound).toBe(true)
                expect(s.rate).toBeGreaterThan(0.2)
                expect(s.rate).toBeLessThan(4)
              }
            }
          }
        }
      }
    }
  })

  it('makes bigger creatures deeper, and the same creature the same', () => {
    const rate = (size: Speaker['size']) => utter(speaker({ size }), 'call', () => 0.5)[0].rate
    expect(rate('huge')).toBeLessThan(rate('large'))
    expect(rate('small')).toBeGreaterThan(rate('medium'))
    expect(utter(speaker({}), 'call', () => 0.5)).toEqual(utter(speaker({}), 'call', () => 0.5))
  })
})

describe('MusicPlayer', () => {
  it('picks up from now after a sleep instead of playing everything it missed', () => {
    const played: number[] = []
    const ctx = { currentTime: 0 }
    const note = (_kind: string, _midi: number, o: { at: number }) => {
      played.push(o.at)
      return null
    }
    const mixer = { ctx, note, play: (_n: string, o: { at: number }) => note('', 0, o) } as never
    const player = new MusicPlayer(mixer, { get: () => null } as never, ALL_MOODS[0], seeded(3))
    player.update()
    const first = played.length
    expect(first).toBeGreaterThan(0)
    ctx.currentTime = 900 // a quarter of an hour in a hidden tab
    player.update()
    const after = played.slice(first)
    expect(after.length).toBeLessThan(80)
    expect(Math.min(...after)).toBeGreaterThanOrEqual(900)
    expect(soundsFor(ALL_MOODS[0]).length).toBeGreaterThan(5)
  })
})
