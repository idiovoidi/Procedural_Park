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
  await page.click('#kit-bar [data-kit=away]')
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

test('fight a wild creature beside one of your own', async ({ page }) => {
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
    type Wild = {
      group: { visible: boolean; position: { x: number; y: number; z: number } }
      anchor: { x: number; z: number }
      anatomy: { locomotion: string }
      genome: { temperament: string }
    }
    const list: Wild[] = s.creatures.getCreatures()
    const walks = (c: Wild) => c.group.visible && c.anatomy.locomotion === 'walk'
    const target = list.find((c) => walks(c) && c.genome.temperament !== 'shy') as Wild
    const mate = list.find((c) => c !== target) as Wild
    s.roster.add(mate.genome, { name: 'Juno' })
    for (const c of list) if (c !== target) c.anchor.x += 400
    s.camera.teleport(target.anchor.x + 8, target.anchor.z)
    const w = window as unknown as { target: Wild; aim: () => void }
    w.target = target
    w.aim = () => {
      const eye = s.camera.getPlayerPosition()
      const x = target.group.position.x - eye.x
      const z = target.group.position.z - eye.z
      s.camera.yaw = s.camera.yawTarget = Math.atan2(-x, -z)
      s.camera.pitch = s.camera.pitchTarget = Math.atan2(
        target.group.position.y + 0.3 - eye.y,
        Math.hypot(x, z)
      )
    }
    w.aim()
  })
  const strength = () =>
    page.evaluate(() => {
      const w = window as unknown as { target: unknown; aim: () => void }
      w.aim()
      return sys().capture.getEncounter().wild(w.target).getStrength()
    })

  await page.keyboard.press('y')
  await expect(page.locator('#kit-bar')).toContainText('Juno')
  // Keys pick the tools instead of opening menus
  await page.keyboard.press('2')
  await expect(page.locator('#kit-bar [data-kit=net]')).toHaveClass(/active/)
  await page.keyboard.press('q')
  await expect(page.locator('#kit-bar [data-kit=dart]')).toHaveClass(/active/)
  await page.keyboard.press('f')
  await expect(page.locator('#kit-bar [data-kit=partner]')).toHaveClass(/active/)
  await expect.poll(strength, { timeout: 90_000, intervals: [1000] }).toBeLessThan(0.95)
  await expect(page.locator('#fight-tags .ft-bar').first()).toBeAttached()

  // Put away: it goes home and the belt is back
  await page.click('#kit-bar [data-kit=away]')
  await expect(page.locator('#kit-bar')).toBeHidden()
  await expect(page.locator('#tool-belt')).toBeVisible()
  expect(await page.evaluate(() => sys().capture.getEncounter().companion.body)).toBeNull()
  expect(errors).toEqual([])
})
