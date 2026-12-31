import { describe, expect, it } from 'vitest'
import { readingTime, readMark } from './toast'

describe('readMark', () => {
  it('turns the mark into an icon and a tone', () => {
    expect(readMark('⚠️ Needs 40 coins')).toEqual({
      icon: 'warn',
      tone: 'warn',
      words: 'Needs 40 coins',
    })
    expect(readMark('🧺 Collected 12').words).toBe('Collected 12')
    expect(readMark('🌸 It is gone').icon).toBe('plant')
    expect(readMark('🐾 That one belongs to a park').icon).toBe('paw')
  })

  it('leaves plain words and coins alone', () => {
    expect(readMark('Undid: 14 fences')).toEqual({
      icon: null,
      tone: 'plain',
      words: 'Undid: 14 fences',
    })
    expect(readMark('🥚 Started (🪙 -40)').words).toContain('🪙')
  })
})

describe('readingTime', () => {
  it('gives a long message longer', () => {
    expect(readingTime('a'.repeat(80))).toBeGreaterThan(readingTime('Saved') + 2000)
  })
})
