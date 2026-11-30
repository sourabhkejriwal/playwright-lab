import { test, expect } from '../../fixtures';

test.describe('widgets-waiting', () => {
  test('waits for late, disabled, loading and re-rendered elements without sleeping', async ({
    page,
    account: _,
  }) => {
    await page.goto('/apps/widgets/waiting');

    // Appears 2 s after the click: toBeVisible() keeps retrying (up to the 7 s expect timeout).
    const summary = page.getByRole('region', { name: 'Weekly summary' });
    await summary.getByRole('button', { name: 'Generate summary' }).click();
    await expect(summary.getByText('18 tasks done, 3 overdue, 5 in review.')).toBeVisible();

    // Disabled during a 3 s countdown. click() would wait for "enabled" too; the assertion makes it explicit.
    const terms = page.getByRole('region', { name: 'Terms of service' });
    const accept = terms.getByRole('button', { name: 'Accept terms' });
    await expect(accept).toBeEnabled();
    await accept.click();
    await expect(terms.getByRole('status')).toHaveText('Terms accepted.');

    // The spinner goes away when the data arrives.
    const inventory = page.getByRole('region', { name: 'Inventory' });
    await expect(inventory.getByRole('progressbar', { name: 'Loading inventory' })).toBeHidden();
    await expect(inventory.getByRole('row').filter({ hasText: 'USB-C hub' })).toContainText('Out of stock');

    // The input's id changes on every load, so locate it by its label, never by #id.
    const coupon = page.getByRole('region', { name: 'Coupon' });
    await coupon.getByLabel('Coupon code').fill('save10');
    await coupon.getByRole('button', { name: 'Apply coupon' }).click();
    await expect(coupon.getByRole('status')).toHaveText('Coupon SAVE10 applied: 10% off your order.');

    // Marking one notification re-renders the list. An ElementHandle grabbed before goes stale;
    // a locator is just a query, run again each time it's used.
    const notifications = page.getByRole('region', { name: 'Notifications' });
    const second = notifications.getByRole('button', {
      name: 'Mark "Priya commented on "Checkout redesign"" as read',
    });
    const staleHandle = await second.elementHandle();
    await notifications.getByRole('button', { name: 'Mark "Build #812 passed on main" as read' }).click();
    expect(await staleHandle?.evaluate((el) => el.isConnected)).toBe(false);
    await second.click();
    await expect(notifications.getByRole('status')).toHaveText('1 unread');
  });
});
