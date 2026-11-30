import { test as setup, expect } from '@playwright/test';
import { demo, DEMO_STATE } from '../support/demo-accounts';

/**
 * Runs once before the other tests (see `projects` in playwright.config.ts): logs in as the standard demo user
 * through the API and saves the cookies to .auth/demo.json. A test that starts from that file is already
 * logged in, without spending time on the login form. See examples/03-storage-state.spec.ts.
 */
setup('log in as the demo user once', async ({ request }) => {
  const res = await request.post('/api/auth/login', { data: demo.standard });
  expect(res.ok(), await res.text()).toBeTruthy();
  await request.storageState({ path: DEMO_STATE });
});
