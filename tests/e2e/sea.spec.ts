import { expect, test } from '@playwright/test'

/**
 * The underwater world in the real game: travel to Coraldeep, dive, win over a sea
 * creature at depth and crate it, then find it swimming in a glass tank at home, after a reload too.
 */

// biome-ignore lint/suspicious/noExplicitAny: test pokes at the running game
declare const sys: () => any

test.use({ viewport: { width: 480, height: 320 } })

test('dive at Coraldeep and bring a sea creature home', async ({ page }) => {
  test.setTimeout(240_000)
  const errors: string[] = []
  await page.addInitScript(() => {
    ;(window as unknown as { sys: () => unknown }).sys = () =>
      (window as unknown as { game: { systems: unknown } }).game.systems
  })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error' && /shader|program/i.test(m.text())) errors.push(m.text())
  })
  await page.goto('./')
  await page.waitForSelector('#tool-belt .tb-slot', { timeout: 120_000 })
  await page.waitForFunction(() => sys().scene.parkStructures.getGlobe(), null, { timeout: 60_000 })

  // A pen that is mostly pond, ready for whatever comes home.
  await page.evaluate(() => {
    const { park, currency, maps } = sys()
    currency.addMoney(5000, 'test')
    for (let i = 0; i < 5; i++) {
      park.addFence({ x: i, z: 0, axis: 'h' })
      park.addFence({ x: i, z: 5, axis: 'h' })
      park.addFence({ x: 0, z: i, axis: 'v' })
      park.addFence({ x: 5, z: i, axis: 'v' })
      for (let j = 0; j < 4; j++) park.setWater({ x: i, z: j }, 'deep')
    }
    maps.unlocked.add('coraldeep')
    maps.travel('coraldeep')
  })
  expect(await page.evaluate(() => sys().camera.isSwimming())).toBe(false) // dry on the sandbar

  // Off the beach, down by the sea floor: Space swims up for as long as it is held.
  await page.evaluate(() => sys().camera.teleport(2, -62))
  await expect
    .poll(() => page.evaluate(() => sys().camera.isSwimming()), { timeout: 60_000 })
    .toBe(true)
  const height = () => page.evaluate(() => sys().camera.getPlayerPosition().y)
  const floor = await height()
  expect(floor).toBeLessThan(-10)
  await page.keyboard.down(' ')
  await expect.poll(height, { timeout: 60_000 }).toBeGreaterThan(floor + 1.5)
  await page.keyboard.up(' ')

  // Swim up to a creature of the sea and crate it.
  const caught = await page.evaluate(() => {
    const s = sys()
    const target = s.creatures.getCreatures().find(
      (c: { genome: Record<string, unknown>; group: { visible: boolean } }) =>
        c.group.visible &&
        ['ray', 'turtle', 'jelly', 'nautilus', 'seahorse', 'squid'].includes(
          c.genome.bodyPlan as string
        ) &&
        c.genome.temperament !== 'aggressive' &&
        (c.genome.size === 'small' || c.genome.size === 'medium' || c.genome.size === 'tiny')
    )
    if (!target) throw new Error('no sea creature about')
    const system = s.capture.getSystem()
    for (let i = 0; i < 80; i++) system.feed(target, 'berry')
    const p = target.group.position
    const at = s.camera.camera.position
    at.set(p.x + 1, p.y + 0.5, p.z)
    s.capture.tryCapture()
    return { crates: s.maps.getTripCrates(), seed: target.genome.seed, depth: p.y }
  })
  expect(caught.crates).toBe(1)
  expect(caught.depth).toBeLessThan(-1)

  // Home: the pond it settles into has become a tank, and it swims inside.
  const home = () =>
    page.evaluate((seed) => {
      const s = sys()
      const tanks = s.scene.scene.children.filter((o: { name: string }) => o.name === 'SeaTank')
      const it = s.residents
        .getInstances()
        .find((c: { genome: { seed: number } }) => c.genome.seed === seed)
      return { tanks: tanks.length, y: it?.group.position.y ?? null, map: s.maps.getCurrentId() }
    }, caught.seed)
  await page.evaluate(() => sys().maps.travel('hub'))
  await expect.poll(home, { timeout: 60_000 }).toMatchObject({ tanks: 1, map: 'hub' })
  const swimming = await home()
  expect(swimming.y).toBeGreaterThan(0.2)
  expect(swimming.y).toBeLessThan(3.2)
  expect(await page.evaluate(() => sys().camera.isSwimming())).toBe(false)

  // It is all still there after a save and a reload.
  await page.keyboard.press('F5')
  await page.waitForTimeout(500)
  await page.goto('./')
  await page.waitForSelector('#tool-belt .tb-slot', { timeout: 120_000 })
  await expect.poll(home, { timeout: 60_000 }).toMatchObject({ tanks: 1, map: 'hub' })

  expect(errors.filter((e) => !/favicon|GPU stall/i.test(e))).toEqual([])
})
