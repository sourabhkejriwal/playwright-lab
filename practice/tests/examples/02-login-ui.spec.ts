import { test, expect } from '../../support/fixtures';
import { demo } from '../../support/demo-accounts';

// Logging in through the form, with the LoginPage page object (support/pages/LoginPage.ts).
test.describe('login form', () => {
  test.beforeEach(async ({ loginPage }) => {
    await loginPage.goto();
  });

  test('the demo user can log in', async ({ page, loginPage }) => {
    await loginPage.logIn(demo.standard);
    await expect(page).toHaveURL(/\/challenges/);
    await expect(page.getByRole('link', { name: /Demo User/ })).toBeVisible();
  });

  test('a wrong password shows an error', async ({ loginPage }) => {
    await loginPage.logIn({ ...demo.standard, password: 'not-the-password-1' });
    await expect(loginPage.error).toHaveText('Email or password is incorrect.');
  });

  test('the locked demo user is refused', async ({ page, loginPage }) => {
    await loginPage.logIn(demo.locked);
    await expect(loginPage.error).toHaveText('This account is locked. Contact support to unlock it.');
    await expect(page).toHaveURL(/\/login/);
  });
});
