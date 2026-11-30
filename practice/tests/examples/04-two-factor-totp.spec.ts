import { test, expect, totpCode } from '../../support/fixtures';
import { demo, DEMO_TOTP_SECRET } from '../../support/demo-accounts';

// Two-factor with an authenticator app: the test computes the same 6-digit code a phone app would.
test.describe('authenticator-app two-factor', () => {
  test('log in to the TOTP demo user', async ({ page, loginPage }) => {
    await loginPage.goto();
    await loginPage.logIn(demo.totp);
    await expect(loginPage.twoFactorHeading).toBeVisible();

    await loginPage.enterCode(totpCode(DEMO_TOTP_SECRET));
    await expect(page).toHaveURL(/\/challenges/);
  });
});
