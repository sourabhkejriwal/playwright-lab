import { test, expect } from '../../fixtures';

interface Named {
  id: string;
  name: string;
}

test.describe('bank-api-transfer', () => {
  test('a transfer made through the API shows up in the app', async ({ page, account: _ }) => {
    // page.request shares the page's cookies: these calls are made as the signed-in user.
    const accounts: Named[] = (await (await page.request.get('/api/bank/accounts')).json()).items;
    const payees: Named[] = (await (await page.request.get('/api/bank/payees')).json()).items;
    const checking = accounts.find((a) => a.name === 'Everyday Checking')!;
    const maya = payees.find((p) => p.name === 'Maya Okafor')!;

    const res = await page.request.post('/api/bank/transfers', {
      data: { fromAccountId: checking.id, payeeId: maya.id, amountCents: 4200, note: 'Lunch via API' },
    });
    expect(res.status()).toBe(201);
    const body = await res.json();
    expect(body.status).toBe('completed');
    expect(body.transfer.reference).toMatch(/^TP-[A-Z0-9]{6}$/);
    expect(body.account.balanceCents).toBe(477037);
    const reference: string = body.transfer.reference;

    await page.goto('/apps/bank/transfers');
    const transfer = page
      .getByRole('list', { name: 'Recent transfers' })
      .getByRole('listitem')
      .filter({ hasText: reference });
    await expect(transfer).toContainText('Maya Okafor');
    await expect(transfer).toContainText('$42.00');
    await expect(transfer).toContainText('Completed');
    await expect(
      page
        .getByRole('list', { name: 'Account balances' })
        .getByRole('listitem')
        .filter({ hasText: 'Everyday Checking' }),
    ).toContainText('$4,770.37');

    await page.goto('/apps/bank/transactions');
    await page.getByLabel('Search').fill('Lunch via API');
    await expect(page.getByRole('status')).toHaveText('Showing 1–1 of 1 transaction');
    const row = page.getByRole('row').filter({ hasText: 'Lunch via API' });
    await expect(row).toContainText('Transfer to Maya Okafor');
    await expect(row).toContainText('-$42.00');
  });
});
