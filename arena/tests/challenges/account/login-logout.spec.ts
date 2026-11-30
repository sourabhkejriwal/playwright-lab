import { test, expect } from '../../fixtures';

test.describe('account-login-logout', () => {
  test('log in through the form, then log out', async ({ page, newAccount }) => {
    // newAccount() signs up from its own request context, so this page is still logged out.
    const account = await newAccount();

    await page.goto('/login');
    await page.getByLabel('Email').fill(account.email);
    await page.getByLabel('Password').fill(account.password);
    await page.getByRole('button', { name: 'Log in' }).click();

    await expect(page).toHaveURL(/\/challenges/);
    const nav = page.getByRole('navigation', { name: 'Main' });
    await expect(nav.getByRole('link', { name: account.name })).toBeVisible();

    await page.goto('/account');
    await page.getByRole('button', { name: 'Log out' }).click();
    await expect(page.getByRole('status')).toHaveText('You have been logged out.');
    await expect(nav.getByRole('link', { name: 'log in' })).toBeVisible();

    await page.goto('/account');
    await expect(page).toHaveURL(/\/login\?next=%2Faccount/);
  });
});
