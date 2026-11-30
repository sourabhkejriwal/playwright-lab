import { test, expect } from '../../support/fixtures';

// The `account` fixture signs up a brand-new user, so the bank shows its known starting data and no one else
// can change it while the test runs.
test.describe('a fresh account', () => {
  test('bank balances are hidden until revealed', async ({ page, account: _ }) => {
    await page.goto('/apps/bank');
    const cards = page.getByRole('list', { name: 'Accounts' }).getByRole('listitem');
    const checking = cards.filter({ hasText: 'Everyday Checking' });

    await expect(checking).toContainText('••••••');
    await page.getByRole('button', { name: 'Show balances' }).click();
    await expect(checking).toContainText('$4,812.37');
  });
});
