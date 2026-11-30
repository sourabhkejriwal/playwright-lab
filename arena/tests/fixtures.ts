import { test as base, expect, type APIRequestContext, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';

/**
 * Shared fixtures for every arena test.
 *
 * - `account`  : credentials for a brand-new user, created through the real signup API. The browser
 *                context shares the API's cookies, so `page` starts out logged in as that user.
 * - `newAccount()` : make more users on demand (for tests that need two people).
 *
 * Emails end in @inbox.test, so mail sent to them lands in the public test inbox (/inbox),
 * where a test can read one-time codes.
 */
export interface Account {
  name: string;
  email: string;
  password: string;
}

export function makeAccount(prefix = 'pw'): Account {
  const id = randomUUID().slice(0, 8);
  return { name: `Test User ${id}`, email: `${prefix}-${id}@inbox.test`, password: `Passw0rd-${id}` };
}

/** Signs up through the API. With `page.request`, the page is logged in afterwards. */
export async function signUp(request: APIRequestContext, account: Account = makeAccount()): Promise<Account> {
  const res = await request.post('/api/auth/signup', { data: account });
  expect(res.status(), await res.text()).toBe(201);
  return account;
}

/** Logs in through the UI. */
export async function logInWithUi(page: Page, account: Account): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Email').fill(account.email);
  await page.getByLabel('Password').fill(account.password);
  await page.getByRole('button', { name: 'Log in' }).click();
}

export const test = base.extend<{ account: Account; newAccount: () => Promise<Account> }>({
  account: async ({ page }, use) => {
    await use(await signUp(page.request));
  },
  newAccount: async ({ playwright, baseURL }, use) => {
    const contexts: APIRequestContext[] = [];
    await use(async () => {
      const ctx = await playwright.request.newContext({ baseURL });
      contexts.push(ctx);
      return signUp(ctx);
    });
    await Promise.all(contexts.map((c) => c.dispose()));
  },
});

export { expect };
