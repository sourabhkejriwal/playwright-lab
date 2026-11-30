import * as OTPAuth from 'otpauth';
import { test, expect, logInWithUi } from '../../fixtures';

test.describe('account-login-totp', () => {
  test('log in with a code from the authenticator app', async ({ page, account }) => {
    // Setup through the API: the `account` fixture's page.request is logged in as the new user.
    const setup = await page.request.post('/api/account/totp/setup');
    expect(setup.ok()).toBeTruthy();
    const totp = new OTPAuth.TOTP({
      secret: OTPAuth.Secret.fromBase32((await setup.json()).secret),
      algorithm: 'SHA1',
      digits: 6,
      period: 30,
    });
    const enable = await page.request.post('/api/account/totp/enable', { data: { code: totp.generate() } });
    expect(enable.ok()).toBeTruthy();
    await page.request.post('/api/auth/logout');

    await logInWithUi(page, account);
    await expect(page.getByRole('heading', { name: 'Two-factor authentication' })).toBeVisible();

    // Each 30-second step works once, and enabling just used the current one. The server accepts one step
    // either side of now, so the code for the next step is valid and hasn't been used.
    await page.getByLabel('Authentication code').fill(totp.generate({ timestamp: Date.now() + 30_000 }));
    await page.getByRole('button', { name: 'Verify' }).click();

    await expect(page).toHaveURL(/\/challenges/);
    expect((await page.request.get('/api/auth/me')).status()).toBe(200);
  });
});
