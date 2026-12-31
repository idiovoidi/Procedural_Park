import { expect, type Page, test } from '@playwright/test'

/**
 * The soundtrack in the real game: silent and undownloaded until the player's first click, then
 * playing; asleep while muted or in a hidden tab; the volumes in Settings are kept.
 */

// biome-ignore lint/suspicious/noExplicitAny: test pokes at the running game
type Win = any

// Small viewport: software-rendered WebGL on a CPU-only runner is slow.
test.use({ viewport: { width: 640, height: 420 } })

async function ready(page: Page) {
  const audio: string[] = []
  page.on('request', (r) => {
    if (/\.mp3|soundtrack/.test(r.url())) audio.push(r.url())
  })
  await page.addInitScript(() => {
    const w = window as Win
    w.contexts = []
    const Real = window.AudioContext
    window.AudioContext = class extends Real {
      constructor(options?: AudioContextOptions) {
        super(options)
        w.contexts.push(this)
      }
    }
  })
  await page.goto('./')
  await page.waitForSelector('#tool-belt button.tb-slot', { timeout: 120_000 })
  await expect(page.locator('#loading')).toHaveClass(/hidden/)
  return audio
}

const states = (page: Page) =>
  page.evaluate(() => (window as Win).contexts.map((c: AudioContext) => c.state))
const mood = (page: Page) =>
  page.evaluate(() => (window as Win).game.systems.audio.getMoodId() as string | null)
const setHidden = (page: Page, hidden: boolean) =>
  page.evaluate((value) => {
    Object.defineProperty(document, 'hidden', { value, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)

test('starts on the first click, sleeps when muted or hidden, and keeps the volumes', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const audio = await ready(page)
  expect(await states(page)).toEqual([])
  expect(audio).toEqual([])

  await page.locator('canvas').first().click({ position: { x: 300, y: 200 } })
  await expect.poll(() => states(page)).toEqual(['running'])
  await expect.poll(() => mood(page)).toMatch(/^park-/)
  expect(audio.length).toBeGreaterThan(0)

  await setHidden(page, true)
  await expect.poll(() => states(page)).toEqual(['suspended'])
  await setHidden(page, false)
  await expect.poll(() => states(page)).toEqual(['running'])

  await page.keyboard.press('0')
  await expect.poll(() => states(page)).toEqual(['suspended'])
  await expect(page.locator('#soundOn')).not.toBeChecked()
  await page.keyboard.press('0')
  await expect.poll(() => states(page)).toEqual(['running'])

  await page.locator('#soundMusic').evaluate((node) => {
    const slider = node as HTMLInputElement
    slider.value = '20'
    slider.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await page.keyboard.press('0')
  await page.reload()
  await page.waitForSelector('#tool-belt button.tb-slot', { timeout: 120_000 })
  await expect(page.locator('#soundMusic')).toHaveValue('20')
  await expect(page.locator('#soundOn')).not.toBeChecked()
  // Muted: a click wakes nothing
  await page.locator('canvas').first().click({ position: { x: 300, y: 200 } })
  await page.waitForTimeout(500)
  expect(await states(page)).toEqual([])
  expect(errors.filter((e) => !/favicon|WebGL|GPU stall/i.test(e))).toEqual([])
})
