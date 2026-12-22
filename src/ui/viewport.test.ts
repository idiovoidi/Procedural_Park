import { describe, expect, it } from 'vitest'
import { fitClasses } from './viewport'

describe('fitClasses', () => {
  it('has nothing to say about a roomy window', () => {
    expect(fitClasses(1280, 720, 1)).toEqual([])
  })

  it('treats a big window at the largest size like a small one', () => {
    expect(fitClasses(1280, 720, 1.5)).toEqual(['fit-mid', 'fit-small', 'fit-short'])
  })

  it('knows a phone, upright and on its side', () => {
    expect(fitClasses(390, 844, 1)).toContain('fit-phone')
    expect(fitClasses(390, 844, 1)).not.toContain('fit-short')
    expect(fitClasses(740, 360, 1)).toContain('fit-short')
  })

  it('survives a nonsense scale', () => {
    expect(fitClasses(1280, 720, Number.NaN)).toEqual([])
  })
})
