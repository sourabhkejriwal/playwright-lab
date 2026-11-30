import { test, expect } from '../../fixtures';

test.describe('bank-reveal-balances', () => {
  test('balances stay masked until "Show balances" is pressed', async ({ page, account: _ }) => {
    await page.goto('/apps/bank');

    // Scope each check to one account card, found by the text it contains.
    const cards = page.getByRole('list', { name: 'Accounts' }).getByRole('listitem');
    const checking = cards.filter({ hasText: 'Everyday Checking' });
    const savings = cards.filter({ hasText: 'High-Yield Savings' });
    const toggle = page.getByRole('button', { name: 'Show balances' });

    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await expect(checking).toContainText('••••••');
    await expect(cards.filter({ hasText: '$' })).toHaveCount(0);

    await toggle.click();
    // A toggle button keeps its name; its state lives in aria-pressed.
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await expect(checking).toContainText('$4,812.37');
    await expect(savings).toContainText('$12,650.00');
    await expect(page.getByText('Total balance')).toContainText('$17,462.37');

    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await expect(checking).not.toContainText('$4,812.37');
    await expect(checking).toContainText('••••••');
  });
});
