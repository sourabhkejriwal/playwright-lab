import { defineConfig, devices } from '@playwright/test';

// Reads ARENA_URL (and anything else) from a .env file next to this config, if there is one.
try {
  process.loadEnvFile();
} catch {
  // No .env file: fine, the defaults below apply.
}

/** The arena to test: the live site by default, or ARENA_URL (e.g. http://localhost:4321). */
export const ARENA_URL = process.env.ARENA_URL || 'https://playwright-lab-arena.vercel.app';

const isCI = !!process.env.CI;
const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;

export default defineConfig({
  testDir: './tests',
  // Each test gets 30 s; assertions retry for up to 7 s before failing.
  timeout: 30_000,
  expect: { timeout: 7_000 },
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  workers: isCI ? 2 : undefined,
  reporter: [['list'], ['html', { open: 'never' }]],

  use: {
    baseURL: ARENA_URL,
    // Record a trace when a test is retried; open it with `npx playwright show-trace <file>`.
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    actionTimeout: 10_000,
    // Behind a company proxy? Playwright's API client doesn't read HTTPS_PROXY on its own.
    proxy: proxy ? { server: proxy, bypass: 'localhost,127.0.0.1' } : undefined,
    // Optional: use a browser that's already installed instead of `npx playwright install`.
    launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
  },

  projects: [
    // Runs first: logs in once and saves the session to .auth/ for tests that reuse it.
    { name: 'setup', testMatch: /.*\.setup\.ts/ },
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
      dependencies: ['setup'],
    },
    // More browsers: uncomment, then `npx playwright install firefox webkit`.
    // { name: 'firefox', use: { ...devices['Desktop Firefox'] }, dependencies: ['setup'] },
    // { name: 'webkit', use: { ...devices['Desktop Safari'] }, dependencies: ['setup'] },
  ],
});
