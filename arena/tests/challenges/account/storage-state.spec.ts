import { test, expect, logInWithUi } from '../../fixtures';

test.describe('account-storage-state', () => {
  test('a saved storageState starts a new context already logged in', async ({
    browser,
    page,
    newAccount,
  }) => {
    const account = await newAccount();
    await logInWithUi(page, account);
    await expect(page).toHaveURL(/\/challenges/);

    // Cookies (httpOnly ones included) and localStorage of the logged-in context.
    const state = await page.context().storageState();
    const session = state.cookies.find((c) => c.name === 'arena_session');
    expect(session?.httpOnly).toBe(true);

    // In a real suite: save it once in a setup project and set `use.storageState` to the file.
    const restored = await browser.newContext({ storageState: state });
    const restoredPage = await restored.newPage();
    await restoredPage.goto('/account');
    await expect(restoredPage.getByRole('heading', { name: 'Account', level: 1 })).toBeVisible();
    await expect(restoredPage.getByRole('main')).toContainText(account.email);

    const fresh = await browser.newContext();
    const freshPage = await fresh.newPage();
    await freshPage.goto('/account');
    await expect(freshPage).toHaveURL(/\/login/);

    await Promise.all([restored.close(), fresh.close()]);
  });
});
