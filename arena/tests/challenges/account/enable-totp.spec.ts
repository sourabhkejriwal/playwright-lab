import * as OTPAuth from 'otpauth';
import { test, expect } from '../../fixtures';

test.describe('account-enable-totp', () => {
  test('turn on authenticator-app two-factor with a code generated in the test', async ({
    page,
    account,
  }) => {
    await page.goto('/account');
    const security = page.getByRole('region', { name: 'Security' });
    await expect(security.getByText('Two-factor authentication: Off')).toBeVisible();
    await security.getByRole('button', { name: 'Set up authenticator app' }).click();

    // The test plays the authenticator app: read the key a person would type in when they can't scan the QR.
    await expect(security.getByRole('img', { name: 'QR code for your authenticator app' })).toBeVisible();
    const key = await security.getByLabel('Setup key').inputValue();
    expect(key).toMatch(/^[A-Z2-7]{32}$/);
    const totp = new OTPAuth.TOTP({
      secret: OTPAuth.Secret.fromBase32(key),
      algorithm: 'SHA1',
      digits: 6,
      period: 30,
    });

    await security.getByLabel('Authentication code').fill(totp.generate());
    await security.getByRole('button', { name: 'Activate authenticator app' }).click();

    await expect(security.getByText('Two-factor authentication: On (authenticator app)')).toBeVisible();
    await expect(security.getByRole('list', { name: 'Recovery codes' }).getByRole('listitem')).toHaveCount(
      10,
    );

    const me = await page.request.get('/api/auth/me');
    expect((await me.json()).user).toMatchObject({ email: account.email, totpEnabled: true });
  });
});
