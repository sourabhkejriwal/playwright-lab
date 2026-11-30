import { test, expect } from '../../fixtures';

test.describe('shop-declined-card', () => {
  test('a declined card places no order and keeps the cart', async ({ page, account }) => {
    expect((await page.request.post('/api/shop/cart', { data: { productId: 'peak-beanie' } })).status()).toBe(
      201,
    );
    await page.goto('/apps/shop/checkout');

    await page.getByLabel('Full name').fill(account.name);
    await page.getByLabel('Street address').fill('42 Alder Way');
    await page.getByLabel('Town or city').fill('Portland');
    await page.getByLabel('State').fill('OR');
    await page.getByLabel('ZIP code').fill('97205');
    await page.getByRole('button', { name: 'Continue to delivery' }).click();
    await page.getByRole('button', { name: 'Continue to payment' }).click();

    const card = page.getByTitle('Secure card payment').contentFrame();
    await card.getByLabel('Card number').fill('4000 0000 0000 0002');
    await card.getByLabel('Expiry date').fill('12 / 30');
    await card.getByLabel('Security code').fill('123');
    await card.getByLabel('Name on card').fill(account.name);
    await page.getByRole('button', { name: 'Place order' }).click();

    await expect(page.getByRole('alert')).toHaveText('Your card was declined');
    await expect(page).toHaveURL(/\/apps\/shop\/checkout$/);
    await expect(page.getByRole('link', { name: 'Cart, 1 item' })).toBeVisible();

    // The API agrees: still only the two orders every account starts with.
    const orders = await page.request.get('/api/shop/orders');
    expect((await orders.json()).total).toBe(2);
  });
});
