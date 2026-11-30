import { test, expect } from '../../fixtures';

test.describe('shop-coupon-codes', () => {
  test('valid, expired and invalid codes', async ({ page, account: _ }) => {
    // Set up through the API: faster than clicking through the shop, and not what this test is about.
    const res = await page.request.post('/api/shop/cart', {
      data: { productId: 'trailbreak-fleece', size: 'M', quantity: 1 },
    });
    expect(res.status()).toBe(201);

    await page.goto('/apps/shop/cart');
    const code = page.getByLabel('Coupon code');
    const apply = page.getByRole('button', { name: 'Apply' });
    await expect(page.getByTestId('subtotal')).toHaveText('$79.00');
    await expect(page.getByTestId('shipping')).toHaveText('$7.95');
    await expect(page.getByTestId('tax')).toHaveText('$6.32');
    await expect(page.getByTestId('total')).toHaveText('$93.27');

    await code.fill('SAVE10');
    await apply.click();
    await expect(page.getByRole('status').filter({ hasText: 'SAVE10 applied' })).toBeVisible();
    await expect(page.getByTestId('discount')).toHaveText('−$7.90');
    await expect(page.getByTestId('total')).toHaveText('$84.74');

    await code.fill('EXPIRED20');
    await apply.click();
    await expect(page.getByRole('alert')).toHaveText('This code has expired');

    await code.fill('NOPE');
    await apply.click();
    await expect(page.getByRole('alert')).toHaveText('Invalid code');
    // A rejected code leaves the applied one alone.
    await expect(page.getByTestId('total')).toHaveText('$84.74');

    await code.fill('FREESHIP');
    await apply.click();
    await expect(page.getByTestId('shipping')).toHaveText('Free');
    await expect(page.getByTestId('discount')).toBeHidden();
    await expect(page.getByTestId('total')).toHaveText('$85.32');
  });
});
