import { expect, type Page, test } from '@playwright/test'

/**
 * The shopkeeper in the real game: walk up to the counter, get a line and a prompt, and open the
 * shop by key, controller and touch. The shop's own key still works from anywhere.
 */

// biome-ignore lint/suspicious/noExplicitAny: test pokes at the running game
declare const sys: () => any

async function ready(page: Page, url = './'): Promise<string[]> {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(() => {
    ;(window as unknown as { sys: () => unknown }).sys = () =>
      (window as unknown as { game: { systems: unknown } }).game.systems
  })
  await page.goto(url)
  await page.waitForSelector('#tool-belt button.tb-slot', { timeout: 120_000, state: 'attached' })
  await page.waitForFunction(
    () => sys().scene.parkStructures.getStructures().getObjectByName('Shopkeeper'),
    null,
    { timeout: 90_000 }
  )
  return errors
}

/** Stand `away` metres in front of the counter, facing the shopkeeper or with your back to them. */
const stand = (page: Page, away: number, back = false) =>
  page.evaluate(
    ({ away, back }) => {
      const s = sys()
      if (s.camera.getMode() === 'ride') s.camera.toggleMode()
      const keeper = s.scene.parkStructures.getStructures().getObjectByName('Shopkeeper')
      const turn = keeper.rotation.y
      s.camera.teleport(
        keeper.position.x + Math.sin(turn) * away,
        keeper.position.z + Math.cos(turn) * away
      )
      s.camera.face(turn + (back ? Math.PI : 0), 0)
    },
    { away, back }
  )

const shopOpen = (page: Page) => page.evaluate(() => sys().ui.getFoodStore().isOpen())
const relevant = (errors: string[]) =>
  errors.filter((e) => !/favicon|WebGL|GPU stall/i.test(e))

test('walk up to the shopkeeper, hear a line, open the shop and buy', async ({ page }) => {
  test.setTimeout(240_000)
  const errors = await ready(page)
  const prompt = page.locator('#park-prompt')

  await stand(page, 9)
  await page.waitForTimeout(1000)
  await expect(prompt.locator('.pp-said')).toHaveCount(0)

  await stand(page, 3)
  await expect(prompt.locator('.pp-title')).toHaveText('Marlow')
  await expect(prompt.locator('.pp-said')).toContainText('New here?')
  await expect(prompt.locator('.pp-use')).toContainText('See what’s in the shop')

  // Turned away, E is the park's usual key again
  await stand(page, 3, true)
  await expect(prompt.locator('.pp-said')).toHaveCount(0)
  await stand(page, 3)
  await expect(prompt.locator('.pp-said')).toHaveCount(1)

  await page.keyboard.press('e')
  await expect.poll(() => shopOpen(page)).toBe(true)
  const berries = () =>
    page.evaluate(
      () => sys().food.getInventory().find((f: { id: string }) => f.id === 'berry')?.quantity ?? 0
    )
  const before = await berries()
  await page.evaluate(() => sys().currency.addMoney(100, 'test'))
  await page
    .locator('[data-item-id="berry"] button')
    .first()
    .evaluate((b) => (b as HTMLElement).click())
  await expect.poll(berries).toBe(before + 1)
  await page.keyboard.press('Escape')
  await expect.poll(() => shopOpen(page)).toBe(false)

  // A controller's B button opens it and closes it, without the creature stats B shows elsewhere
  await page.evaluate(() => sys().input.pressAction('world.use'))
  await expect.poll(() => shopOpen(page)).toBe(true)
  await page.evaluate(() => sys().input.pressAction('world.use'))
  await expect.poll(() => shopOpen(page)).toBe(false)
  await expect(page.locator('#creature-stats')).toBeHidden()

  // O works from the other side of the park
  await page.evaluate(() => sys().camera.teleport(0, 20))
  await page.keyboard.press('o')
  await expect.poll(() => shopOpen(page)).toBe(true)
  expect(relevant(errors)).toEqual([])
})

test.describe('touch', () => {
  test.use({ viewport: { width: 700, height: 360 }, hasTouch: true })

  test('tapping the prompt opens the shop', async ({ page }) => {
    test.setTimeout(240_000)
    const errors = await ready(page, './?touch=1')
    await stand(page, 3)
    const prompt = page.locator('#park-prompt')
    await expect(prompt.locator('.pp-said')).toHaveCount(1)
    const box = await prompt.boundingBox()
    if (!box) throw new Error('the prompt is not on screen')
    expect(box.y).toBeGreaterThan(0)
    expect(box.x).toBeGreaterThanOrEqual(0)
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height - 14)
    await expect.poll(() => shopOpen(page)).toBe(true)
    expect(relevant(errors)).toEqual([])
  })
})
