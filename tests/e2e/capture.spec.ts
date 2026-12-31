import { expect, test } from '@playwright/test'

/**
 * Throwing a crate in the real game, with the real keys: take one out, throw it at a creature that
 * trusts the player (so it is sure to hold), and find the creature in the ranch.
 */

// biome-ignore lint/suspicious/noExplicitAny: test pokes at the running game
declare const sys: () => any

test.use({ viewport: { width: 640, height: 420 } })

test('throw a crate at a wild creature and catch it', async ({ page }) => {
  test.setTimeout(240_000)
  const errors: string[] = []
  await page.addInitScript(() => {
    ;(window as unknown as { sys: () => unknown }).sys = () =>
      (window as unknown as { game: { systems: unknown } }).game.systems
  })
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('./')
  await page.waitForSelector('#tool-belt .tb-slot', { timeout: 120_000 })

  // A creature that would walk in, but stands too far off for that: thirteen metres straight ahead.
  const before = await page.evaluate(async () => {
    const s = sys()
    await s.capture.preload()
    if (s.camera.getMode() === 'ride') s.camera.toggleMode()
    const target = s.creatures
      .getCreatures()
      .find(
        (c: { group: { visible: boolean }; anatomy: { locomotion: string } }) =>
          c.group.visible && c.anatomy.locomotion === 'walk'
      )
    const system = s.capture.getSystem()
    for (let i = 0; i < 200; i++) system.feed(target, 'berry')
    for (const c of s.creatures.getCreatures()) if (c !== target) c.anchor.x += 400
    // Hold it still and in line, whatever the frame rate
    const w = window as unknown as { target: unknown; aim: () => void }
    w.target = target
    w.aim = () => {
      const eye = s.camera.getPlayerPosition()
      const { position } = target.group
      const x = position.x - eye.x
      const z = position.z - eye.z
      s.camera.yaw = s.camera.yawTarget = Math.atan2(-x, -z)
      s.camera.pitch = s.camera.pitchTarget = Math.atan2(
        position.y + 0.3 - eye.y,
        Math.hypot(x, z)
      )
    }
    s.camera.teleport(target.anchor.x + 12, target.anchor.z)
    w.aim()
    return { owned: s.roster.count(), coins: s.currency.getBalance() }
  })

  await page.keyboard.press('y')
  await expect(page.locator('#crate-board')).toBeVisible()
  await expect(page.locator('#park-prompt')).toBeHidden()
  // Putting it away and taking it out again costs nothing
  await page.click('#tool-belt [data-tool=crate]')
  await expect(page.locator('#crate-board')).toBeHidden()
  await page.keyboard.press('y')

  await expect
    .poll(
      () =>
        page.evaluate(() => {
          ;(window as unknown as { aim: () => void }).aim()
          return document.querySelector('#crate-ring b')?.textContent
        }),
      { timeout: 60_000 }
    )
    .toBe('100%')
  await page.keyboard.press('y')
  // It wanders a little: line up and throw again if the crate came down beside it
  await expect
    .poll(
      async () => {
        const inPlay = await page.evaluate(() => {
          ;(window as unknown as { aim: () => void }).aim()
          return sys().capture.getEncounter().isBusy()
        })
        if (!inPlay) await page.keyboard.press('y')
        return page.evaluate(() => sys().roster.count())
      },
      { timeout: 120_000, intervals: [1500] }
    )
    .toBe(before.owned + 1)
  const after = await page.evaluate(() => ({
    coins: sys().currency.getBalance(),
    out: sys().capture.getEncounter().isOut(),
  }))
  expect(after.coins).toBe(before.coins - 25)
  await expect
    .poll(
      () =>
        page.evaluate(() =>
          sys()
            .creatures.getCreatures()
            .includes((window as unknown as { target: unknown }).target)
        ),
      { timeout: 60_000 }
    )
    .toBe(false)
  expect(errors).toEqual([])
})
