import { expect, type Page, test } from '@playwright/test'

/**
 * Employees in the real game: hire one from the menu, watch them walk to the pen and work, read
 * who they are, train them, and find them again after a reload.
 */

// biome-ignore lint/suspicious/noExplicitAny: test pokes at the running game
declare const sys: () => any

test.use({ viewport: { width: 700, height: 460 } })

async function ready(page: Page): Promise<void> {
  await page.goto('./')
  await page.waitForSelector('#tool-belt .tb-slot', { timeout: 120_000 })
}

/** What each employee's body is doing, once their figures are here. */
const crew = (page: Page) =>
  page.evaluate(() =>
    [...(sys().employees.crew?.members.values() ?? [])].map((m) => ({
      act: m.worker.act as string,
      grown: m.figure !== null,
    }))
  )

test('a hired keeper walks to the pen, works, is trained, and is still there tomorrow', async ({
  page,
}) => {
  test.setTimeout(300_000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(() => {
    ;(window as unknown as { sys: () => unknown }).sys = () =>
      (window as unknown as { game: { systems: unknown } }).game.systems
  })
  await ready(page)

  await page.evaluate(() => {
    const s = sys()
    if (s.camera.getMode() === 'ride') s.camera.toggleMode()
    s.camera.teleport(3, 10)
    s.currency.addMoney(5000, 'test')
    s.tier.restore({ version: 1, reached: 1 })
    const c = s.build.getController()
    const put = (tool: string, x: number, z: number) => {
      c.setTool(tool)
      if (!c.commit(x, z).ok) throw new Error(`${tool} failed`)
    }
    for (let i = 0; i < 3; i++) {
      const mid = (i + 0.5) * 2
      put('fence', mid, 0)
      put(i === 1 ? 'gate' : 'fence', mid, 6)
      put('fence', 0, mid)
      put('fence', 6, mid)
    }
    put('trough', 1, 1)
    put('bin', 5, 1)
    const genome = s.creatures
      .getAllCreatures()
      .map((i: { genome: { size: string } }) => i.genome)
      .find((g: { size: string }) => g.size === 'small')
    s.roster.add(genome, { name: 'Moss', penId: s.park.getPens()[0].id })
  })
  expect(await crew(page)).toEqual([]) // nobody to show, so nothing of theirs is loaded

  await page.click('#park-nav [data-tool=staff]')
  await page.locator('#staff-panel [data-job=keeper] button').click()
  const row = page.locator('#staff-panel .staff-member')
  await expect(row).toContainText('Level 1 keeper', { timeout: 15_000 })
  await expect(row).toContainText('Pen 1')
  // The vet's job is still locked, with what opens it
  await expect(page.locator('#staff-panel [data-job=vet] .staff-lock')).toBeVisible()

  // An hour of practice later they can learn something new
  await page.evaluate(() => sys().simClock.fastForward(60 * 60))
  await row.locator('button', { hasText: 'Train' }).click()
  await expect(row).toContainText('Level 2 keeper', { timeout: 15_000 })
  await page.keyboard.press('Escape')

  // Their body turns up and sets off. Software rendering is slow, so their steps are hurried on.
  await expect.poll(async () => (await crew(page))[0]?.grown, { timeout: 60_000 }).toBe(true)
  const acts = await page.evaluate(() => {
    const seen = new Set<string>()
    for (let i = 0; i < 1200; i++) {
      sys().employees.update(0.05)
      for (const m of sys().employees.crew.members.values()) seen.add(m.worker.act)
    }
    return [...seen]
  })
  expect(acts).toEqual(expect.arrayContaining(['walk', 'pour']))
  expect(acts).not.toContain('climb') // there is a gate

  // Look at them from close by
  await page.evaluate(() => {
    const s = sys()
    const [m] = s.employees.crew.members.values()
    s.camera.teleport(m.worker.x, m.worker.z + 3)
    s.camera.face(0, 0)
    s.employees.update = () => {} // stand still for the camera
  })
  await expect(page.locator('#park-prompt')).toContainText('Level 2 keeper', { timeout: 20_000 })

  await ready(page)
  await expect
    .poll(() => page.evaluate(() => sys().staff.getTeam().map((e: { level: number }) => e.level)))
    .toEqual([2])

  // Hours in a sleeping tab: the team paid its way, and the player hears what it cost
  const left = await page.evaluate(() => {
    const before = sys().currency.getBalance()
    sys().simClock.fastForward(3 * 60 * 60)
    return { before, after: sys().currency.getBalance() }
  })
  expect(left.after).toBeGreaterThanOrEqual(left.before * 0.75)
  await expect(page.locator('#toast')).toContainText(/ran for 3 h .* on food and .* on wages/)
  await page.click('#park-nav [data-tool=staff]')
  await expect(page.locator('#staff-panel')).toContainText('at least 75% of your coins')
  await expect(page.locator('#staff-panel')).toContainText('Last time the park earned')
  expect(errors.filter((e) => !/favicon|WebGL|GPU stall/i.test(e))).toEqual([])
})
