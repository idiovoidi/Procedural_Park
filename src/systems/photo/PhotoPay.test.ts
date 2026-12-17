import { describe, expect, it } from 'vitest'
import { PhotoPay } from './PhotoPay'

describe('photo pay', () => {
  it('pays nothing for a photo with no creature in it', () => {
    const pay = new PhotoPay()
    expect(pay.claim(null, 5, 0)).toBe(0)
  })

  it('pays each creature once a day, however often it is photographed', () => {
    const pay = new PhotoPay()
    expect(pay.claim(7, 15, 0)).toBe(15)
    for (let i = 0; i < 20; i++) expect(pay.claim(7, 15, 0)).toBe(0)
    expect(pay.paidToday(7, 0)).toBe(15)
  })

  it('pays the difference for a better shot the same day, and nothing for a worse one', () => {
    const pay = new PhotoPay()
    expect(pay.claim(7, 15, 0)).toBe(15)
    expect(pay.claim(7, 5, 0)).toBe(0)
    expect(pay.claim(7, 50, 0)).toBe(35)
    expect(pay.claim(7, 50, 0)).toBe(0)
  })

  it('pays each creature separately', () => {
    const pay = new PhotoPay()
    expect(pay.claim(1, 30, 0)).toBe(30)
    expect(pay.claim(2, 30, 0)).toBe(30)
  })

  it('starts fresh on a new park day', () => {
    const pay = new PhotoPay()
    pay.claim(7, 50, 0)
    expect(pay.paidToday(7, 1)).toBe(0)
    expect(pay.claim(7, 15, 1)).toBe(15)
  })

  it('caps what tapping T can earn: one pass over the creatures, not one per press', () => {
    const pay = new PhotoPay()
    let earned = 0
    for (let press = 0; press < 1000; press++) earned += pay.claim(press % 10, 5, 0)
    expect(earned).toBe(10 * 5)
  })

  it('round-trips through a save and refuses bad data', () => {
    const a = new PhotoPay()
    a.claim(3, 30, 4)
    const b = new PhotoPay()
    expect(b.restore(JSON.parse(JSON.stringify(a.serialize())))).toBe(true)
    expect(b.claim(3, 30, 4)).toBe(0)

    const c = new PhotoPay()
    c.claim(3, 30, 4)
    expect(c.restore({ version: 2, day: 4, paid: [] })).toBe(false)
    expect(c.claim(3, 30, 4)).toBe(30) // a refused restore clears, so nothing stale sticks
    expect(new PhotoPay().restore(null)).toBe(false)
    const d = new PhotoPay()
    expect(d.restore({ version: 1, day: 1, paid: [[1, 30], ['x', 5], [2, -1], 'junk'] })).toBe(true)
    expect(d.paidToday(1, 1)).toBe(30)
    expect(d.paidToday(2, 1)).toBe(0)
  })
})
