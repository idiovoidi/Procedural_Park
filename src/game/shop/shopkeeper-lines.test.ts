import { describe, expect, it } from 'vitest'
import { type ShopTalk, shopkeeperLine } from './shopkeeper-lines'

const quiet: ShopTalk = {
  hour: 9,
  night: false,
  owned: 3,
  hungry: null,
  bag: 12,
  coins: 500,
  cheapest: 10,
  visits: 2,
}

describe('what the shopkeeper says', () => {
  it('puts a hungry creature first, by name, with the food that suits it', () => {
    const line = shopkeeperLine({ ...quiet, bag: 0, hungry: { name: 'Pip', food: 'Wild Berry' } })
    expect(line).toContain('Pip’s trough is empty')
    expect(line).toContain('Wild Berry')
  })

  it('welcomes a new player, then helps with an empty bag or an empty purse', () => {
    expect(shopkeeperLine({ ...quiet, owned: 0, visits: 0 })).toContain('New here?')
    expect(shopkeeperLine({ ...quiet, owned: 0, visits: 5 })).not.toContain('New here?')
    expect(shopkeeperLine({ ...quiet, bag: 0 })).toContain('bag is empty')
    expect(shopkeeperLine({ ...quiet, bag: 0, coins: 5 })).toContain('Photos pay well')
  })

  it('knows the time of day', () => {
    expect(shopkeeperLine({ ...quiet, hour: 8 })).toMatch(/^Morning!/)
    expect(shopkeeperLine({ ...quiet, hour: 14 })).toMatch(/^Afternoon!/)
    expect(shopkeeperLine({ ...quiet, hour: 19 })).toMatch(/^Evening!/)
    expect(shopkeeperLine({ ...quiet, hour: 23, night: true })).toMatch(/^Still up\?/)
  })

  it('has something else to say each visit, always short', () => {
    for (const night of [false, true]) {
      const lines = Array.from({ length: 12 }, (_, visits) =>
        shopkeeperLine({ ...quiet, night, visits })
      )
      for (let i = 1; i < lines.length; i++) expect(lines[i]).not.toBe(lines[i - 1])
      for (const line of lines) expect(line.length).toBeLessThan(110)
    }
  })
})
