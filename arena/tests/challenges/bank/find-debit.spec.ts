import { test, expect } from '../../fixtures';

test.describe('bank-find-debit', () => {
  test('filters to debits and pages to Kiln Street Ceramics', async ({ page, account: _ }) => {
    await page.goto('/apps/bank/transactions');
    const kiln = page.getByRole('row').filter({ hasText: 'Kiln Street Ceramics' });
    const next = page.getByRole('button', { name: 'Next' });

    await page.getByRole('radio', { name: 'Debits' }).check();
    await expect(page.getByRole('status')).toHaveText('Showing 1–10 of 27 transactions');
    await expect(page.getByText('Page 1 of 3')).toBeVisible();
    await expect(kiln).toHaveCount(0);

    // Wait for the pager to move on after each click rather than sleeping.
    await next.click();
    await expect(page.getByText('Page 2 of 3')).toBeVisible();
    await next.click();
    await expect(page.getByText('Page 3 of 3')).toBeVisible();

    await expect(kiln).toBeVisible();
    await expect(kiln).toContainText('-$58.00');
    await expect(kiln).toContainText('Shopping');
    await expect(next).toBeDisabled();
    // Every row on this page is a debit.
    await expect(page.getByRole('cell', { name: /^\+\$/ })).toHaveCount(0);
  });
});
