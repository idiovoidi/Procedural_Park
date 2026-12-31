import { expect, test } from '@playwright/test'

/**
 * The living world in the real game: open it, meet its creatures, read a story stone, take one
 * home, stay away while seasons pass, and find it changed but remembered after a reload.
 */

// biome-ignore lint/suspicious/noExplicitAny: test pokes at the running game
declare const sys: () => any

test.use({ viewport: { width: 640, height: 420 } })

test('visit the Kinlands, read a story stone, crate a creature, and come back to a changed land', async ({
  page,
}) => {
  test.setTimeout(240_000)
  const errors: string[] = []
  await page.addInitScript(() => {
    ;(window as unknown as { sys: () => unknown }).sys = () =>
      (window as unknown as { game: { systems: unknown } }).game.systems
  })
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('./')
  await page.waitForSelector('#tool-belt .tb-slot', { timeout: 120_000 })

  // Nothing of it exists until it is opened
  expect(await page.evaluate(() => sys().kinlands.getSession())).toBeNull()
  await page.evaluate(() => {
    const s = sys()
    s.currency.addMoney(5000, 'test')
    s.maps.unlock('kinlands', s.currency, { ownedSpecies: 50, tier: 4 })
  })
  await page.waitForFunction(() => sys().kinlands.getSession(), null, { timeout: 30_000 })
  await page.click('#park-nav [data-tool=maps]')
  await page.click('#map-panel [data-map=kinlands] button:has-text("Travel")')
  await expect
    .poll(() => page.evaluate(() => sys().maps.getCurrentId()), { timeout: 60_000 })
    .toBe('kinlands')

  // Its people are out and about round the player, on dry land, and the card says what this is
  await expect(page.locator('#kin-news')).toContainText('evolve by themselves', { timeout: 30_000 })
  const arrived = await page.evaluate(() => {
    const s = sys()
    const session = s.kinlands.getSession()
    return {
      bodies: session.getHerd().count(),
      camps: session.getWorld().state.camps.length,
      season: session.getWorld().season,
    }
  })
  expect(arrived.bodies).toBeGreaterThan(0)
  expect(arrived.camps).toBeGreaterThan(3)

  // The card opens the board, and so does a story stone
  await page.keyboard.press('e')
  await expect(page.locator('#kinlands-board')).toBeVisible({ timeout: 30_000 })
  await expect(page.locator('#kinlands-board .kin-chip').first()).toBeVisible()
  await page.click('#kinlands-board [aria-label="Close"]')
  await expect(page.locator('#kinlands-board')).toBeHidden()

  // Beside the camp with the most to spare, make a friend and crate it
  const spared = await page.evaluate(async () => {
    const s = sys()
    const session = s.kinlands.getSession()
    const { camps } = session.getWorld().state
    const size = (id: number) =>
      camps.find((c: { id: number }) => c.id === id)?.members.length ?? 0
    // From the biggest camp, and in its prime. A season may turn at any moment: the old die then,
    // and one on its way to its den for the last time can't be crated any more
    type Body = { campId: number; leaving: boolean; member: { age: number } }
    const [body] = [...session.getHerd().list()]
      .filter(({ leaving, member }: Body) => !leaving && member.age >= 2 && member.age <= 6)
      .sort((a: Body, b: Body) => size(b.campId) - size(a.campId))
    if (body && size(body.campId) >= 5) {
      const { creature } = body
      const system = s.capture.getSystem()
      for (let i = 0; i < 80; i++) system.feed(creature, 'berry')
      // Right beside it, and as soon as we are there: the herd is on the move
      const { camera } = s.camera
      const away = () =>
        Math.hypot(camera.position.x - creature.anchor.x, camera.position.z - creature.anchor.z)
      for (let i = 0; i < 200 && away() > 1; i++) {
        s.camera.teleport(creature.anchor.x + 0.2, creature.anchor.z)
        await new Promise((r) => requestAnimationFrame(r))
      }
      const from = { x: camera.position.x, z: camera.position.z }
      const button = document.querySelector<HTMLButtonElement>('#tool-belt [data-tool=crate]')
      const kit = s.capture.getEncounter()
      // Why, should the crate stay empty
      const scene = {
        nearest: system.nearest(s.creatures.getCreatures(), from, 99)?.genome.seed,
        check: system.check(creature, from),
        refusal: s.kinlands.refusal(creature),
        coins: s.currency.getBalance(),
        button: button && !button.disabled,
        kit: kit && { out: kit.isOut(), busy: kit.isBusy() },
        mode: s.camera.getMode(),
      }
      button?.click()
      const said = document.getElementById('toast')?.textContent
      return {
        seed: creature.genome.seed,
        people: session.getWorld().population(),
        story: JSON.stringify({ ...scene, said, kitAfter: s.capture.getEncounter()?.isOut() }),
      }
    }
    throw new Error('no camp has five')
  })
  const after = await page.evaluate(() => {
    const s = sys()
    const { state } = s.kinlands.getSession().getWorld()
    return {
      owned: s.roster.list().map((c: { genome: { seed: number } }) => c.genome.seed),
      living: state.camps.flatMap((c: { members: { seed: number }[] }) =>
        c.members.map((m) => m.seed)
      ),
    }
  })
  expect(errors).toEqual([])
  expect(after.owned, spared.story).toEqual([spared.seed])
  expect(after.living).not.toContain(after.owned[0])
  expect(spared.people).toBeGreaterThan(0)

  // Meet a group on its way to another region, and ask where it is going
  const travellers = await page.evaluate(() => {
    const s = sys()
    const session = s.kinlands.getSession()
    const world = session.getWorld()
    type Trek = { id: number; why: string; leg: number; route: number[] }
    const far = () =>
      world.state.treks.find((t: Trek) => t.why !== 'room' && t.route.length - t.leg > 3)
    for (let i = 0; i < 600 && !far(); i++) world.step()
    const place = session.getHerd().placeOf(far())
    s.camera.teleport(place.x, place.z)
    return far().id
  })
  await expect
    .poll(
      () =>
        page.evaluate(
          (id) =>
            [...sys().kinlands.getSession().getHerd().list()].filter((b) => b.campId === id).length,
          travellers
        ),
      { timeout: 30_000 }
    )
    .toBeGreaterThan(1)
  // They walk on meanwhile, so keep up with them
  await expect
    .poll(
      () =>
        page.evaluate((id) => {
          const { camera, kinlands } = sys()
          const words = kinlands.passing()
          const session = kinlands.getSession()
          const trek = session.getWorld().state.treks.find((t: { id: number }) => t.id === id)
          const place = session.getHerd().placeOf(trek)
          camera.teleport(place.x, place.z)
          if (words) kinlands.use()
          return words
        }, travellers),
      { timeout: 30_000 }
    )
    .toMatch(/^See why the .+s are going to /)
  await expect(page.locator('#kinlands-board .kin-journey').first()).toBeVisible()
  await page.click('#kinlands-board [aria-label="Close"]')

  // A creature that is killed is gone, and its camp takes fright
  const fright = await page.evaluate(() => {
    const { kinlands } = sys()
    const session = kinlands.getSession()
    const { camps } = session.getWorld().state
    for (const { creature, campId } of session.getHerd().list()) {
      const camp = camps.find((c: { id: number }) => c.id === campId)
      if (!camp || camp.members.length < 2) continue
      // One that has just died of itself is still walking off, but no longer counts
      const { seed } = creature.genome
      if (!camp.members.some((m: { seed: number }) => m.seed === seed)) continue
      const before = { fear: camp.fear, members: camp.members.length }
      kinlands.onHurt(creature, true)
      return { fear: camp.fear - before.fear, members: camp.members.length - before.members }
    }
    return null
  })
  if (fright) {
    expect(fright.fear).toBeGreaterThan(0)
    expect(fright.members).toBe(-1)
  }

  // Home, and time goes by
  await page.click('#park-nav [data-tool=maps]')
  await page.click('#map-panel [data-map=hub] button:has-text("Return home")')
  await expect
    .poll(() => page.evaluate(() => sys().maps.getCurrentId()), { timeout: 60_000 })
    .toBe('hub')
  await page.evaluate(() => sys().kinlands.getSession().addTicks(30 * 200))
  await page.waitForFunction(
    (from) => sys().kinlands.getSession().getWorld().season >= from + 200,
    arrived.season,
    { timeout: 60_000 }
  )
  const left = await page.evaluate(() => sys().kinlands.getSession().getWorld().season)

  // All of it is there after a reload
  await page.evaluate(() =>
    (window as unknown as { game: { saveLoad: { autosave(): void } } }).game.saveLoad.autosave()
  )
  await page.reload()
  await page.waitForFunction(() => sys().kinlands?.getSession(), null, { timeout: 60_000 })
  expect(
    await page.evaluate(() => sys().kinlands.getSession().getWorld().season)
  ).toBeGreaterThanOrEqual(left)
  await page.evaluate(() => sys().maps.travel('kinlands'))
  await expect(page.locator('#kin-news')).toContainText('seasons went by', { timeout: 60_000 })

  expect(errors.filter((e) => !/favicon|WebGL|GPU stall/i.test(e))).toEqual([])
})
