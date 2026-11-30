import { test, expect } from '../../fixtures';

test.describe('widgets-new-tab', () => {
  test('reads values from a target=_blank tab and a delayed tab', async ({ page, account: _ }) => {
    await page.goto('/apps/widgets/tabs');

    // Start listening before the click: the new page can appear before click() returns.
    const labelPromise = page.context().waitForEvent('page');
    await page.getByRole('link', { name: 'Open shipping label' }).click();
    const label = await labelPromise;
    await expect(label.getByRole('heading', { name: 'Shipping label' })).toBeVisible();
    await expect(label.getByText(/^TRK-/)).toHaveText('TRK-1042-1598');
    await label.close();

    // The invoice tab opens 1.5 s after the click; the event promise just resolves later.
    const billing = page.getByRole('region', { name: 'Billing' });
    const invoicePromise = page.context().waitForEvent('page');
    await billing.getByRole('button', { name: 'Generate invoice' }).click();
    await expect(billing.getByRole('status')).toHaveText('Generating invoice INV-2026-0042…');
    const invoice = await invoicePromise;

    await expect(invoice.getByRole('heading', { name: 'Invoice INV-2026-0042' })).toBeVisible();
    await expect(invoice.getByText('Total due:')).toHaveText('Total due: €1,284.50');
    await expect(billing.getByRole('status')).toHaveText('Invoice INV-2026-0042 opened in a new tab.');
  });
});
