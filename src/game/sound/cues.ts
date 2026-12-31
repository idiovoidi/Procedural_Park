import type { SoundEffect } from '@systems/audio'

/**
 * Which news makes which sound. Everything worth telling the player already goes through one
 * short message on screen, so the sound follows the message: a new message of a known kind is
 * heard without anyone having to remember to play something.
 */

export type Cue = SoundEffect | 'train_arrives' | null

const CUES: ReadonlyArray<readonly [RegExp, Cue]> = [
  // Longer messages first: the first match wins
  [/hatched!/, 'hatch'],
  [/^📖 New species/, 'discovery'],
  [/^🧭 Map unlocked/, 'discovery'],
  [/^🏞/, 'milestone'],
  [/^📜/, 'contract'],
  [/^🌙 Night falls/, 'nightfall'],
  [/^☀️ Dawn/, 'dawn'],
  [/^🚉/, 'train_arrives'],
  [/^🪙 .*sold /, 'sale'],
  [/^🪙|^\+\d+ 🪙/, 'coins'],
  [/^🤝 It trusts/, 'trust'],
  [/^🤝 Trust \d/, null],
  [/^📦 (Crated|Captured|.* is settling)/, 'crate'],
  [/^🥚/, 'egg'],
  [/^🔨 .*([Rr]emoved|taken down)/, 'build_remove'],
  [/^(⚠️|❌|⏳)|crates are full/, 'refuse'],
  [/^(📖|⚔️|🤝|🥇|🏆|🧑‍🌾|👋|🏡 Your friend|🌐|🪤)/, 'notice'],
]

export function cueFor(message: string): Cue {
  return CUES.find(([pattern]) => pattern.test(message))?.[1] ?? null
}
