import * as OTPAuth from 'otpauth';
import { test, expect, logInWithUi } from '../fixtures';

const PASSWORD = 'Demo-pass-1';
const TOTP_SECRET = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
const demo = {
  standard: { name: 'Demo User', email: 'demo@inbox.test', password: PASSWORD },
  totp: { name: 'Demo TOTP User', email: 'demo-totp@inbox.test', password: PASSWORD },
  emailCode: { name: 'Demo Email-Code User', email: 'demo-email@inbox.test', password: PASSWORD },
  locked: { name: 'Demo Locked User', email: 'demo-locked@inbox.test', password: PASSWORD },
};
const totp = new OTPAuth.TOTP({ secret: OTPAuth.Secret.fromBase32(TOTP_SECRET), digits: 6, period: 30 });

test.describe('demo accounts', () => {
  test('login and signup pages list the demo accounts', async ({ page }) => {
    for (const path of ['/login', '/signup']) {
      await page.goto(path);
      const list = page.getByRole('list', { name: 'Demo accounts' });
      await expect(list.getByRole('listitem')).toHaveCount(4);
      await expect(list).toContainText('demo-totp@inbox.test');
      await expect(page.getByRole('region', { name: 'demo accounts' })).toContainText(PASSWORD);
    }
  });

  test('the standard demo user logs in, and its security settings are locked', async ({ page }) => {
    await logInWithUi(page, demo.standard);
    await expect(page).toHaveURL(/\/challenges/);
    await page.goto('/account');
    await expect(page.getByRole('complementary', { name: 'Demo account' })).toContainText(
      'shared demo account',
    );
    await expect(page.getByRole('heading', { name: 'Security' })).toBeHidden();

    for (const path of ['/api/account/password', '/api/account/totp/setup', '/api/tokens']) {
      const res = await page.request.post(path, {
        data: { currentPassword: PASSWORD, newPassword: 'Other-pass-2', name: 'x' },
      });
      expect(res.status(), path).toBe(403);
      expect((await res.json()).error.code).toBe('demo_account');
    }
  });

  test('the locked demo user is refused with a clear message', async ({ page }) => {
    await logInWithUi(page, demo.locked);
    await expect(page.getByRole('alert')).toHaveText('This account is locked. Contact support to unlock it.');
  });

  test('two people can log in to the TOTP demo user with the same code', async ({ browser }) => {
    const code = totp.generate();
    for (let i = 0; i < 2; i++) {
      const context = await browser.newContext();
      const page = await context.newPage();
      await logInWithUi(page, demo.totp);
      await page.getByLabel('Authentication code').fill(code);
      await page.getByRole('button', { name: 'Verify' }).click();
      await expect(page).toHaveURL(/\/challenges/);
      await context.close();
    }
  });

  test('the email-code demo user reads its code from the public inbox', async ({ page, request }) => {
    const started = Date.now();
    await logInWithUi(page, demo.emailCode);
    // Email is this account's only method, so the form sends a code straight away.
    await expect(page.getByRole('heading', { name: 'Two-factor authentication' })).toBeVisible();

    let code = '';
    await expect
      .poll(async () => {
        const res = await request.get(`/api/inbox/${demo.emailCode.email}/latest?subject=sign-in code`);
        if (!res.ok()) return '';
        const mail = await res.json();
        if (new Date(mail.createdAt).getTime() < started - 1000) return '';
        code = mail.text.match(/\b\d{6}\b/)?.[0] ?? '';
        return code;
      })
      .toMatch(/^\d{6}$/);
    await page.getByLabel('Authentication code').fill(code);
    await page.getByRole('button', { name: 'Verify' }).click();
    await expect(page).toHaveURL(/\/challenges/);
  });

  test('a demo password reset sends nothing', async ({ request }) => {
    const before = await request.get(`/api/inbox/${demo.standard.email}`);
    const count = (await before.json()).messages.filter((m: { subject: string }) =>
      /Reset/.test(m.subject),
    ).length;
    expect(
      (await request.post('/api/auth/forgot-password', { data: { email: demo.standard.email } })).ok(),
    ).toBe(true);
    const after = await request.get(`/api/inbox/${demo.standard.email}`);
    expect(
      (await after.json()).messages.filter((m: { subject: string }) => /Reset/.test(m.subject)),
    ).toHaveLength(count);
  });

  test('the daily cleanup resets demo app data but keeps the demo accounts', async ({ page, request }) => {
    test.skip(!!process.env.BASE_URL, 'needs the local server, which knows the cron secret');
    await logInWithUi(page, demo.standard);
    await expect(page).toHaveURL(/\/challenges/);
    // Visiting the bank seeds this account's bank data.
    await page.goto('/apps/bank');
    await expect(page.getByRole('heading', { name: /Welcome back/ })).toBeVisible();

    const res = await request.get('/api/cron/cleanup', {
      headers: { authorization: 'Bearer local-test-cron-secret' },
    });
    expect(res.status(), await res.text()).toBe(200);
    expect((await res.json()).resetDemoTables).toBeGreaterThan(0);

    // The account still works, and the bank seeds itself again on the next visit.
    await page.goto('/apps/bank');
    await expect(page.getByRole('heading', { name: /Welcome back/ })).toBeVisible();
    expect((await page.request.get('/api/auth/me')).status()).toBe(200);
  });
});
