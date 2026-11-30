import { defineConfig, devices } from '@playwright/test';

/**
 * Two ways to run:
 *   pnpm test                                   builds the app and tests a local server (in-memory database)
 *   BASE_URL=https://<your-app>.vercel.app pnpm test:challenges   tests a deployed copy, no local server
 */
const port = Number(process.env.PORT ?? 4400);
const remote = process.env.BASE_URL;
const baseURL = remote ?? `http://localhost:${port}`;
const isCI = !!process.env.CI;
// Behind a corporate or sandbox proxy, Playwright's API client doesn't pick HTTPS_PROXY up by itself.
const proxyServer = remote ? process.env.HTTPS_PROXY || process.env.https_proxy : undefined;

export default defineConfig({
  testDir: './tests',
  timeout: 30_000,
  expect: { timeout: 7_000 },
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  workers: isCI ? 2 : '50%',
  reporter: isCI
    ? [['github'], ['list'], ['html', { open: 'never' }]]
    : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    actionTimeout: 10_000,
    navigationTimeout: 15_000,
    // Optional: use an already-installed Chromium instead of the one `playwright install` downloads.
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
    proxy: proxyServer ? { server: proxyServer, bypass: 'localhost,127.0.0.1' } : undefined,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: remote
    ? undefined
    : {
        // A production build on the Node adapter, so what we test is what Vercel runs.
        command: process.env.SKIP_BUILD
          ? 'node dist/server/entry.mjs'
          : 'pnpm build && node dist/server/entry.mjs',
        url: `${baseURL}/api/health`,
        env: {
          HOST: '127.0.0.1',
          PORT: String(port),
          ARENA_INSECURE_COOKIES: '1',
          SIGNUP_RATE_LIMIT: '100000',
          CRON_SECRET: 'local-test-cron-secret',
        },
        reuseExistingServer: !isCI,
        timeout: 180_000,
      },
});
