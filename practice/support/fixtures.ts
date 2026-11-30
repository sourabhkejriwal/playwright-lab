import { test as base, expect, type APIRequestContext } from '@playwright/test';
import * as OTPAuth from 'otpauth';
import { randomUUID } from 'node:crypto';
import { LoginPage } from './pages/LoginPage';
import type { Credentials } from './demo-accounts';

export interface Account extends Credentials {
  name: string;
}

/** Credentials for a new, unique user. Emails end in @inbox.test, so their mail lands in the public test inbox. */
export function newAccountDetails(): Account {
  const id = randomUUID().slice(0, 8);
  return { name: `Practice ${id}`, email: `practice-${id}@inbox.test`, password: `Passw0rd-${id}` };
}

/** A six-digit authenticator code. `offsetSteps: 1` gives the next 30-second step's code. */
export function totpCode(secret: string, offsetSteps = 0): string {
  const totp = new OTPAuth.TOTP({ secret: OTPAuth.Secret.fromBase32(secret), digits: 6, period: 30 });
  return totp.generate({ timestamp: Date.now() + offsetSteps * 30_000 });
}

/** Reads the public test inbox (only addresses ending in @inbox.test have one). */
export class Inbox {
  constructor(private readonly request: APIRequestContext) {}

  /**
   * Waits for an email whose subject contains `subject` and that arrived after `since`, then returns the first
   * 6-digit code (or the first link, with `pick: 'link'`) in its text.
   */
  async waitFor(
    address: string,
    subject: string,
    { since = Date.now() - 2_000, pick = 'code' }: { since?: number; pick?: 'code' | 'link' } = {},
  ): Promise<string> {
    let found = '';
    await expect
      .poll(
        async () => {
          const res = await this.request.get(`/api/inbox/${address}/latest`, { params: { subject } });
          if (!res.ok()) return '';
          const mail = await res.json();
          if (new Date(mail.createdAt).getTime() < since) return '';
          const pattern = pick === 'code' ? /\b\d{6}\b/ : /https?:\/\/\S+/;
          found = mail.text.match(pattern)?.[0] ?? '';
          return found;
        },
        { message: `waiting for "${subject}" in ${address}`, timeout: 15_000 },
      )
      .not.toBe('');
    return found;
  }
}

/**
 * Import `test` and `expect` from this file instead of '@playwright/test' to get:
 * - `account`: a brand-new user, signed up through the API. `page` is already logged in as them.
 * - `loginPage`: the LoginPage page object.
 * - `inbox`: helpers for the public test inbox.
 */
export const test = base.extend<{ account: Account; loginPage: LoginPage; inbox: Inbox }>({
  account: async ({ page }, use) => {
    const account = newAccountDetails();
    // page.request shares cookies with the page, so signing up here logs the page in too.
    const res = await page.request.post('/api/auth/signup', { data: account });
    expect(res.status(), await res.text()).toBe(201);
    await use(account);
  },
  loginPage: async ({ page }, use) => {
    await use(new LoginPage(page));
  },
  inbox: async ({ request }, use) => {
    await use(new Inbox(request));
  },
});

export { expect };
