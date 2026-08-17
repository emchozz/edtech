import { defineConfig, devices } from '@playwright/test'

const PORT = 3111
const baseURL = `http://localhost:${PORT}`

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  // The store is in memory and shared by the whole server process, so the UI
  // tests run one at a time rather than racing each other through one store.
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'line' : 'list',
  use: {
    baseURL,
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: {
    command: 'pnpm dev',
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    // Nuxt takes a per-directory dev lock, so the test server refuses to start
    // if a development server is already running for browsing. They listen on
    // different ports and hold separate in-memory stores, so bypassing the lock
    // is safe here.
    env: { PORT: String(PORT), NUXT_IGNORE_LOCK: '1' },
  },
})
