import { defineConfig } from '@playwright/test'

const PORT = 3000

export default defineConfig({
  testDir: './tests/e2e',
  // One real WebRTC handshake between two WebGL pages is slow on a CPU-only runner.
  timeout: 180_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  // 'list' prints each test's time in the CI log, so a slow test shows up.
  reporter: process.env.CI ? [['list'], ['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}/Procedural_Park/`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: {
      // Chromium hides host ICE candidates behind mDNS names. Those don't resolve in
      // containers/CI, so two browsers on one machine could never connect.
      args: ['--disable-features=WebRtcHideLocalIpsWithMdns'],
    },
  },
  // Locally: the Vite dev server (the same one `npm run dev` uses). In CI: the built site in
  // `dist/` (the job builds it first), which loads without compiling each module on demand.
  webServer: {
    command: process.env.CI
      ? `npx vite preview --port ${PORT} --strictPort`
      : `npx vite --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/Procedural_Park/`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
