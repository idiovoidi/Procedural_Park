import { expect, test } from '@playwright/test'

/**
 * Weapons in the real game, with the real keys: buy one from the rack, wear a wild creature down,
 * and see that it takes another pull of the trigger to kill it. Pens are safe.
 */

// biome-ignore lint/suspicious/noExplicitAny: test pokes at the running game
declare const sys: () => any

test.use({ viewport: { width: 640, height: 420 } })

test('buy a weapon, wear a creature down, and go on until it dies', async ({ page }) => {
  test.setTimeout(240_000)
  const errors: string[] = []
  await page.addInitScript(() => {
    ;(window as unknown as { sys: () => unknown }).sys = () =>
      (window as unknown as { game: { systems: unknown } }).game.systems
  })
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('./')
  await page.waitForSelector('#tool-belt .tb-slot', { timeout: 120_000 })

  await page.evaluate(async () => {
    const s = sys()
    await s.capture.preload()
    if (s.camera.getMode() === 'ride') s.camera.toggleMode()
    s.currency.addMoney(1000, 'test')
    type Wild = {
      group: { visible: boolean; position: { x: number; y: number; z: number } }
      anchor: { x: number; z: number }
      anatomy: { locomotion: string }
      genome: { temperament: string; seed: number }
    }
    const list: Wild[] = s.creatures.getCreatures()
    const target = list.find((c) => c.group.visible && c.anatomy.locomotion === 'walk') as Wild
    for (const c of list) if (c !== target) c.anchor.x += 400
    const w = window as unknown as { target: Wild; aim: () => void }
    w.target = target
    // Right in front of it, looking at its middle, wherever it has gone
    w.aim = () => {
      const { x, y, z } = target.group.position
      s.camera.teleport(target.anchor.x + 3, target.anchor.z)
      const eye = s.camera.getPlayerPosition()
      s.camera.face(Math.PI / 2, Math.atan2(y + 0.4 - eye.y, Math.hypot(x - eye.x, z - eye.z)))
    }
    w.aim()
  })

  await page.keyboard.press('y')
  await page.keyboard.press('4')
  await expect(page.locator('#kit-bar [data-kit=spear]')).toHaveClass(/active/)
  // Not owned yet: its key opens the rack
  await page.keyboard.press('7')
  const card = page.locator('#weapon-rack [data-weapon=rifle]')
  await expect(card).toBeVisible()
  const coins = await page.evaluate(() => sys().currency.getBalance())
  await card.locator('.btn').click()
  await expect(card).toHaveClass(/owned/)
  expect(await page.evaluate(() => sys().currency.getBalance())).toBe(coins - 900)
  await card.locator('.btn').click()
  await expect(page.locator('#kit-bar [data-kit=rifle]')).toHaveClass(/active/)

  // Tired already, to keep the test short
  await page.evaluate(() => {
    const { target } = window as unknown as { target: { anchor: { x: number; z: number } } }
    const wild = sys().capture.getEncounter().wild(target)
    wild.hurt(wild.stats.maxHp * 0.8, target.anchor, target.anchor)
  })
  const mood = () =>
    page.evaluate(() => {
      const w = window as unknown as { target: unknown; aim: () => void }
      w.aim()
      return sys().capture.getEncounter().wild(w.target).getMood()
    })
  const pull = async () => {
    const now = await mood()
    await page.keyboard.up('y')
    await page.keyboard.down('y')
    return now
  }
  await expect.poll(pull, { timeout: 90_000, intervals: [600] }).toBe('wornOut')
  // It goes no further by itself, however long the trigger is held from before
  await page.keyboard.up('y')
  await expect(page.locator('#weapon-sight')).toHaveAttribute('data-aim', /mortal|target/)
  await expect.poll(pull, { timeout: 60_000, intervals: [600] }).toBe('dead')
  await page.keyboard.up('y')

  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const s = sys()
          const { target } = window as unknown as { target: { genome: { seed: number } } }
          const { gone } = s.capture.getArsenal().serialize()
          return (
            !s.creatures.getCreatures().includes(target) &&
            gone.some(([seed]: [number]) => seed === target.genome.seed)
          )
        }),
      { timeout: 60_000 }
    )
    .toBe(true)
  expect(errors).toEqual([])
})
