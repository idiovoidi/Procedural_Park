/**
 * Who the employees are: a name and a favourite kind of creature, both from their number, so the
 * same person looks and is called the same after a reload and in a friend's game.
 */

import { choose, createSeededRandom, hashSeed } from '@systems/creatures/genome'
import type { Archetype } from './jobs'

const NAMES = [
  ...['Ada', 'Amara', 'Bao', 'Beatriz', 'Cleo', 'Dario', 'Dev', 'Edie', 'Emeka', 'Farah'],
  ...['Finn', 'Gwen', 'Hana', 'Hugo', 'Ines', 'Ivo', 'Jonah', 'Juno', 'Kai', 'Kirra'],
  ...['Lena', 'Luca', 'Mabel', 'Mateo', 'Mina', 'Nia', 'Noor', 'Odette', 'Omar', 'Otis'],
  ...['Pia', 'Priya', 'Quinn', 'Ravi', 'Rosa', 'Sana', 'Sol', 'Tama', 'Tess', 'Uma'],
  ...['Vera', 'Wes', 'Wren', 'Yara', 'Yuki', 'Zane', 'Zola'],
]

const KINDS: readonly Archetype[] = ['terrestrial', 'aerial', 'aquatic', 'ethereal', 'crystalline']

export function personFor(
  number: number,
  taken: ReadonlySet<string> = new Set()
): { name: string; favourite: Archetype } {
  const rand = createSeededRandom(hashSeed(number, 0x73746166))
  const favourite = choose(rand, KINDS)
  const free = NAMES.filter((n) => !taken.has(n))
  return { name: choose(rand, free.length > 0 ? free : NAMES), favourite }
}
