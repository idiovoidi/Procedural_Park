import type { CreatureInstance } from '@systems/creatures'
import { describe, expect, it } from 'vitest'
import { PhotoPay } from './PhotoPay'
import { photoSubject } from './photo-subject'

/** Just enough of a creature for picking a photo's subject. */
function fakeCreature(seed: number): CreatureInstance {
  return { genome: { seed } } as unknown as CreatureInstance
}

describe('photo subject', () => {
  it('is null for an empty frame, which pays nothing', () => {
    expect(photoSubject(null, [])).toBeNull()
    expect(new PhotoPay().claim(photoSubject(null, [])?.seed ?? null, 30, 0)).toBe(0)
  })

  it('marks a wild creature as wild and a pen creature as a resident', () => {
    const wild = fakeCreature(11)
    const resident = fakeCreature(22)
    expect(photoSubject(wild, [resident])).toEqual({ seed: 11, resident: false })
    expect(photoSubject(resident, [resident])).toEqual({ seed: 22, resident: true })
  })

  it('pays for a resident photo once per park day, like a wild creature', () => {
    const resident = fakeCreature(22)
    const residents = [resident]
    const pay = new PhotoPay()
    const subject = photoSubject(resident, residents)
    expect(subject?.resident).toBe(true)

    expect(pay.claim(subject?.seed ?? null, 30, 4)).toBe(30)
    for (let i = 0; i < 5; i++) expect(pay.claim(subject?.seed ?? null, 30, 4)).toBe(0)
    // A better shot pays only the difference, and the next park day pays again
    expect(pay.claim(subject?.seed ?? null, 50, 4)).toBe(20)
    expect(pay.claim(subject?.seed ?? null, 30, 5)).toBe(30)
  })

  it('pays a resident and a wild creature separately', () => {
    const pay = new PhotoPay()
    const resident = fakeCreature(22)
    expect(pay.claim(photoSubject(fakeCreature(11), [resident])?.seed ?? null, 15, 0)).toBe(15)
    expect(pay.claim(photoSubject(resident, [resident])?.seed ?? null, 15, 0)).toBe(15)
  })
})
