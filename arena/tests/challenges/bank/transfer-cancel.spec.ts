import { test, expect } from '../../fixtures';

test.describe('bank-transfer-cancel', () => {
  test('dismissing the confirm dialog sends nothing', async ({ page, account: _ }) => {
    await page.goto('/apps/bank/transfers');
    await page.getByLabel('From account').selectOption('Everyday Checking');
    await page.getByLabel('Payee').selectOption('Theo Lindqvist');
    await page.getByLabel('Amount').fill('75.00');
    await page.getByRole('button', { name: 'Review transfer' }).click();

    let dialogMessage = '';
    page.once('dialog', async (dialog) => {
      dialogMessage = dialog.message();
      // dismiss() is what the "Cancel" button of a confirm() does.
      await dialog.dismiss();
    });
    await page.getByRole('button', { name: 'Send' }).click();

    await expect(page.getByRole('status')).toHaveText('Transfer cancelled. No money was sent.');
    expect(dialogMessage).toBe('Send $75.00 to Theo Lindqvist from Everyday Checking?');
    // Back on the form, with what was typed still there.
    await expect(page.getByLabel('Amount')).toHaveValue('75.00');
    const balances = page.getByRole('list', { name: 'Account balances' });
    await expect(balances.getByRole('listitem').filter({ hasText: 'Everyday Checking' })).toContainText(
      '$4,812.37',
    );

    // page.request carries the page's session cookie, so it sees the same account.
    const transfers = await page.request.get('/api/bank/transfers');
    expect(transfers.ok()).toBeTruthy();
    expect((await transfers.json()).total).toBe(0);

    const accounts = await page.request.get('/api/bank/accounts');
    const { items } = (await accounts.json()) as { items: { kind: string; balanceCents: number }[] };
    expect(items.find((a) => a.kind === 'checking')?.balanceCents).toBe(481237);
  });
});
