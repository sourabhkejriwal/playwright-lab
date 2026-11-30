import { test, expect } from '@playwright/test';
import { DEMO_STATE } from '../../support/demo-accounts';

// Start already logged in: tests/auth.setup.ts saved the demo user's cookies before this file ran.
test.use({ storageState: DEMO_STATE });

test.describe('reusing a saved login', () => {
  test('the account page opens without logging in', async ({ page }) => {
    await page.goto('/account');
    await expect(page.getByRole('heading', { name: 'Account', level: 1 })).toBeVisible();
    await expect(page.getByRole('complementary', { name: 'Demo account' })).toContainText(
      'shared demo account',
    );
  });
});
