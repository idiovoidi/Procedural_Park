import { expect, type Page, test } from '@playwright/test'

// Building from above with a real mouse and keyboard: drag out a pen, undo it, bring it back,
// change tab and piece, remove, and leave. `sys()` is defined in the page (see ready()).
// biome-ignore lint/suspicious/noExplicitAny: test pokes at the running game
declare const sys: () => any

async function ready(page: Page): Promise<string[]> {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(() => {
    ;(window as unknown as { sys: () => unknown }).sys = () =>
      (window as unknown as { game: { systems: unknown } }).game.systems
  })
  await page.goto('./', { waitUntil: 'commit' })
  await page.waitForFunction(
    () => !!(window as unknown as { game?: { systems?: { build?: unknown } } }).game?.systems?.build,
    undefined,
    { timeout: 90_000 }
  )
  await expect(page.locator('#loading')).toBeHidden({ timeout: 60_000 })
  return errors
}

/** Where a point on the ground is on screen. */
const onScreen = (page: Page, x: number, z: number) =>
  page.evaluate(
    ([wx, wz]) => {
      const s = sys()
      const c = s.camera.camera
      const p = c.position.clone().set(wx, s.scene.terrainSystem.getFloorHeightAt(wx, wz), wz).project(c)
      return { x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight }
    },
    [x, z]
  )
const pens = (page: Page) => page.evaluate(() => sys().park.getPens().length)
const coins = (page: Page) => page.evaluate(() => sys().currency.getBalance())

test('building from above: drag out a pen, undo, redo, pick pieces, remove, leave', async ({ page }) => {
  test.setTimeout(180_000)
  const errors = await ready(page)
  await page.evaluate(() => {
    const s = sys()
    s.currency.addMoney(1000, 'test')
    if (s.camera.getMode() === 'ride') s.camera.toggleMode()
  })
  const start = await coins(page)

  await page.keyboard.press('j')
  await expect(page.locator('#build-hud')).toBeVisible()
  // The bar fits the window and shows a price on every piece.
  const bar = await page.locator('#build-hud').boundingBox()
  expect(bar && bar.x >= 0 && bar.x + bar.width <= 1280).toBe(true)
  await expect(page.locator('#build-hud [data-piece=fence]')).toHaveClass(/active/)

  // Hold the camera still over the middle of the plot.
  await page.evaluate(() => {
    sys().build.buildCamera.target = { x: 0, z: 0, yaw: 0, distance: 26 }
  })
  // The swoop up and the easing run on frames, so wait for the camera itself, not for a time.
  const cameraOff = () =>
    page.evaluate(() => {
      const { at, target, swoop } = sys().build.buildCamera
      return Math.max(swoop, ...['x', 'z', 'yaw', 'distance'].map((k) => Math.abs(at[k] - target[k])))
    })
  await expect.poll(cameraOff, { timeout: 60_000 }).toBeLessThan(0.02)
  const a = await onScreen(page, -4, -4)
  const b = await onScreen(page, 4, 2)
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2)
  await page.mouse.move(b.x, b.y)
  await expect(page.locator('#build-hud .bh-status')).toContainText('4 × 3 pen: 14 fences')
  expect(await pens(page)).toBe(0) // nothing is built until the button comes up
  await page.mouse.up()
  await expect.poll(() => pens(page)).toBe(1)
  await expect(page.locator('#toast')).toContainText('The pen is closed')
  const built = await coins(page)
  expect(built).toBeLessThan(start)

  await page.keyboard.press('Control+z')
  await expect.poll(() => pens(page)).toBe(0)
  expect(await coins(page)).toBe(start)
  await page.keyboard.press('Control+y')
  await expect.poll(() => pens(page)).toBe(1)
  expect(await coins(page)).toBe(built)

  // Keys: Shift and a digit for the tab, a digit for the piece, X for Remove and back.
  await page.keyboard.press('Shift+Digit3')
  await expect(page.locator('#build-hud [data-tab=food]')).toHaveClass(/active/)
  await page.keyboard.press('1')
  await expect(page.locator('#build-hud [data-piece=trough]')).toHaveClass(/active/)
  const cell = await onScreen(page, 1, -1)
  await page.mouse.click(cell.x, cell.y)
  await expect.poll(() => page.evaluate(() => sys().park.getPens()[0].props.trough)).toBe(1)
  await page.mouse.click(cell.x, cell.y, { button: 'right' })
  await expect.poll(() => page.evaluate(() => sys().park.getPens()[0].props.trough)).toBe(0)
  await page.keyboard.press('x')
  await expect(page.locator('#build-hud [data-tool=remove]')).toHaveClass(/active/)
  await page.keyboard.press('x')
  await expect(page.locator('#build-hud [data-piece=trough]')).toHaveClass(/active/)

  // Escape leaves, without opening Settings, and the player is back on their feet.
  await page.keyboard.press('Escape')
  await expect(page.locator('#build-hud')).toBeHidden()
  await expect(page.locator('#settings-panel')).toBeHidden()
  await expect(page.locator('#tool-belt')).toBeVisible()
  expect(errors).toEqual([])
})
