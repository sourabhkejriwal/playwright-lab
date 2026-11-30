import { test, expect } from '../../fixtures';

test.describe('bank-transfer-confirm', () => {
  test('sends money after accepting the confirm dialog', async ({ page, account: _ }) => {
    await page.goto('/apps/bank/transfers');
    await page.getByLabel('From account').selectOption('Everyday Checking');
    await page.getByLabel('Payee').selectOption('Maya Okafor');
    await page.getByLabel('Amount').fill('250.00');
    await page.getByLabel('Note').fill('Concert tickets');
    await page.getByRole('button', { name: 'Review transfer' }).click();

    const review = page.getByRole('region', { name: 'Review your transfer' });
    await expect(review).toContainText('$250.00');
    await expect(review).toContainText('Maya Okafor');

    // Register the handler before the click that opens the dialog. Without one,
    // Playwright dismisses it, which here would cancel the transfer.
    let dialogType = '';
    let dialogMessage = '';
    page.once('dialog', async (dialog) => {
      dialogType = dialog.type();
      dialogMessage = dialog.message();
      await dialog.accept();
    });
    await review.getByRole('button', { name: 'Send' }).click();

    const status = page.getByRole('status');
    await expect(status).toContainText('Transfer sent');
    expect(dialogType).toBe('confirm');
    expect(dialogMessage).toBe('Send $250.00 to Maya Okafor from Everyday Checking?');
    await expect(status).toContainText(/Reference TP-[A-Z0-9]{6}\./);
    await expect(status).toContainText('Everyday Checking balance: $4,562.37');

    // The transfer is now a transaction too.
    await page
      .getByRole('navigation', { name: 'Tidepool Bank navigation' })
      .getByRole('link', { name: 'Transactions' })
      .click();
    await page.getByLabel('Search').fill('Concert tickets');
    await expect(page.getByRole('status')).toHaveText('Showing 1–1 of 1 transaction');
    const row = page.getByRole('row').filter({ hasText: 'Concert tickets' });
    await expect(row).toContainText('Transfer to Maya Okafor');
    await expect(row).toContainText('-$250.00');
  });
});
