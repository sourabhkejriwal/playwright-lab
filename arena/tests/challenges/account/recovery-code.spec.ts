import * as OTPAuth from 'otpauth';
import { test, expect, logInWithUi } from '../../fixtures';

test.describe('account-recovery-code', () => {
  test('a recovery code signs you in once', async ({ page, account }) => {
    // Turn on two-factor through the API and keep the recovery codes it returns.
    const setup = await page.request.post('/api/account/totp/setup');
    const secret = OTPAuth.Secret.fromBase32((await setup.json()).secret);
    const code = new OTPAuth.TOTP({ secret, algorithm: 'SHA1', digits: 6, period: 30 }).generate();
    const enable = await page.request.post('/api/account/totp/enable', { data: { code } });
    const { recoveryCodes } = (await enable.json()) as { recoveryCodes: string[] };
    expect(recoveryCodes).toHaveLength(10);
    await page.request.post('/api/auth/logout');

    const signInWithRecoveryCode = async () => {
      await logInWithUi(page, account);
      await page.getByRole('button', { name: 'Use a recovery code' }).click();
      await page.getByLabel('Recovery code').fill(recoveryCodes[0]!);
      await page.getByRole('button', { name: 'Verify' }).click();
    };

    await signInWithRecoveryCode();
    await expect(page).toHaveURL(/\/challenges/);

    await page.request.post('/api/auth/logout');
    await signInWithRecoveryCode();
    await expect(page.getByRole('alert')).toHaveText('That recovery code is not valid or was already used.');
    await expect(page).toHaveURL(/\/login/);
  });
});
