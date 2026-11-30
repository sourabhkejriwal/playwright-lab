import { test, expect } from '../../fixtures';

test.describe('shop-api-order-history', () => {
  test('an order placed through the API shows in the order history', async ({ page, account }) => {
    // page.request shares cookies with the page, so these calls are made as the signed-in account.
    const added = await page.request.post('/api/shop/cart', {
      data: { productId: 'aurora-2-tent', quantity: 1 },
    });
    expect(added.status()).toBe(201);

    const res = await page.request.post('/api/shop/orders', {
      data: {
        shipping: {
          fullName: account.name,
          line1: '42 Alder Way',
          city: 'Portland',
          state: 'OR',
          postalCode: '97205',
          country: 'US',
        },
        delivery: 'standard',
        paymentToken: 'tok_visa',
      },
    });
    expect(res.status()).toBe(201);
    const order = await res.json();
    expect(order.number).toMatch(/^NP-\d{6}$/);
    expect(order).toMatchObject({ status: 'processing', totalCents: 37692, shippingCents: 0 });

    await page.goto('/apps/shop/orders');
    const row = page.getByRole('row').filter({ has: page.getByRole('link', { name: order.number }) });
    await expect(row).toContainText('$376.92');
    await expect(row).toContainText('Processing');

    await row.getByRole('link', { name: order.number }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Order ${order.number}`);
    await expect(page.getByRole('table')).toContainText('Aurora 2 Tent');
    await expect(page.getByTestId('total')).toHaveText('$376.92');
  });
});
