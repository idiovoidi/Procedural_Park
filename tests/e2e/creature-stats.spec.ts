import { expect, test } from '@playwright/test'

/**
 * The creature stats page in the real game: X opens it on the creature being looked at, the page
 * follows the family links, and the Ranch Book opens it too. What the page says about each kind of
 * creature is unit-tested in src/game/managers/creature-stats.test.ts.
 */

// biome-ignore lint/suspicious/noExplicitAny: test pokes at the running game
declare const sys: () => any

test.use({ viewport: { width: 640, height: 420 } })

test('X opens the stats of the creature in view, and links lead on', async ({ page }) => {
  test.setTimeout(240_000)
  const errors: string[] = []
  await page.addInitScript(() => {
    ;(window as unknown as { sys: () => unknown }).sys = () =>
      (window as unknown as { game: { systems: unknown } }).game.systems
  })
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('./')
  await page.waitForSelector('#tool-belt .tb-slot', { timeout: 120_000 })
  await expect(page.locator('#loading')).toBeHidden({ timeout: 60_000 })

  // A parent and its young in a small pen, and the player standing south of it.
  await page.evaluate(() => {
    const s = sys()
    s.currency.addMoney(500, 'test')
    const c = s.build.getController()
    c.setTool('fence')
    for (let i = 0; i < 2; i++) {
      const mid = i * 2 + 1
      for (const [x, z] of [
        [mid, 0],
        [mid, 4],
        [0, mid],
        [4, mid],
      ]) {
        if (!c.commit(x, z).ok) throw new Error('fence failed')
      }
    }
    const penId = s.park.getPens()[0].id
    const genome = s.creatures.getCreatures()[0].genome
    const elder = s.roster.add(genome, { name: 'Elder', penId })
    s.roster.add(genome, { name: '<b>Kid</b>', parentIds: [elder.id, 'c999'], ageStage: 'hatchling' })
    if (s.camera.getMode() === 'ride') s.camera.toggleMode()
    s.camera.freeRoamPosition.set(2, 1.6, 9)
    s.camera.pitch = s.camera.pitchTarget = 0
  })

  // Keep looking at it while it wanders, until the prompt names it.
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const s = sys()
          const at = s.residents.getInstances()[0].group.position
          const eye = s.camera.camera.position
          s.camera.yaw = s.camera.yawTarget = Math.atan2(eye.x - at.x, eye.z - at.z)
          return document.querySelector('#park-prompt .pp-title')?.textContent ?? ''
        }),
      { timeout: 60_000 }
    )
    .toContain('Elder')

  const stats = page.locator('#creature-stats')
  await page.keyboard.press('x')
  await expect(stats).toBeVisible({ timeout: 30_000 })
  await expect(stats).toHaveAttribute('aria-label', 'Elder')
  await expect(stats).toContainText('Yours')
  await expect(stats.locator('canvas')).toBeVisible()

  // To its young, by name. The name is shown as it is typed, never as HTML.
  await stats.locator('button.cs-link').evaluate((b) => (b as HTMLElement).click())
  await expect(stats.locator('h2')).toHaveText('<b>Kid</b>')
  await expect(stats).toContainText('one has left the park')
  await page.keyboard.press('x')
  await expect(stats).toBeHidden()

  // From the Ranch Book, for one that lives in no pen, and back again.
  await page.keyboard.press('k')
  const book = page.locator('#ranch-book')
  await expect(book).toBeVisible({ timeout: 30_000 })
  const kidStats = book.locator('.rb-row', { hasText: 'Kid' }).locator('button', { hasText: 'Stats' })
  await kidStats.evaluate((b) => (b as HTMLElement).click())
  await expect(stats).toBeVisible()
  await expect(stats).toContainText('needs a closed pen')
  await stats.locator('button', { hasText: 'Ranch book' }).evaluate((b) => (b as HTMLElement).click())
  await expect(book).toBeVisible()
  await expect(stats).toBeHidden()

  // Once the creature is sold there is nothing left to show.
  await kidStats.evaluate((b) => (b as HTMLElement).click())
  await expect(stats).toBeVisible()
  await page.evaluate(() => sys().roster.remove(sys().roster.list()[1].id))
  await expect(stats).toBeHidden()

  expect(errors.filter((e) => !/favicon|WebGL|GPU stall/i.test(e))).toEqual([])
})
