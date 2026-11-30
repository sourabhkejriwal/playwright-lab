import { test, expect } from '../../support/fixtures';

// Two-factor with email codes, read from the public test inbox through its API.
// This uses a fresh account rather than the shared demo-email@inbox.test user, so other people logging in to
// the demo at the same moment can't send their codes into this test's inbox.
test.describe('email-code two-factor', () => {
  test('turn on email codes, then log in with one', async ({ page, account, inbox, loginPage }) => {
    // Turn email codes on through the API (page.request is logged in as `account`).
    let since = Date.now();
    expect((await page.request.post('/api/account/email-otp/start')).ok()).toBeTruthy();
    const setupCode = await inbox.waitFor(account.email, 'security code', { since });
    expect((await page.request.post('/api/account/email-otp/enable', { data: { code: setupCode } })).ok()).toBeTruthy();
    await page.request.post('/api/auth/logout');

    // Log in through the UI. Email is the only method, so the form sends a code straight away.
    since = Date.now();
    await loginPage.goto();
    await loginPage.logIn(account);
    await expect(loginPage.twoFactorHeading).toBeVisible();
    const loginCode = await inbox.waitFor(account.email, 'sign-in code', { since });
    await loginPage.enterCode(loginCode);
    await expect(page).toHaveURL(/\/challenges/);
  });
});
