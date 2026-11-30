import { test, expect } from '../../fixtures';

test.describe('bank-statement-new-tab', () => {
  test('reads the Statement ID from the tab the View link opens', async ({ page, account: _ }) => {
    await page.goto('/apps/bank/statements');
    const view = page.getByRole('link', { name: /^View .+ statement$/ }).first();
    await expect(view).toHaveAttribute('target', '_blank');

    // Start waiting for the new tab before clicking, so the event can't be missed.
    const popupPromise = page.waitForEvent('popup');
    await view.click();
    const popup = await popupPromise;
    await popup.waitForLoadState();

    await expect(popup.getByRole('heading', { level: 1 })).toHaveText(/^Statement for /);
    // This challenge practises getByTestId.
    const statementId = popup.getByTestId('statement-id');
    await expect(statementId).toHaveText(/^stm_/);
    const id = (await statementId.textContent())!.trim();
    await expect(popup).toHaveURL(new RegExp(`/apps/bank/statements/${id}$`));

    const res = await page.request.get(`/api/bank/statements/${id}`);
    expect(res.status()).toBe(200);
    expect((await res.json()).statement.id).toBe(id);

    // The original tab didn't navigate.
    await expect(page).toHaveURL(/\/apps\/bank\/statements$/);
    await popup.close();
  });
});
