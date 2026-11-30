import { test, expect } from '../../fixtures';

test.describe('shop-remove-undo', () => {
  test('undo a removal, then let one expire', async ({ page, account: _ }) => {
    for (const productId of ['peak-beanie', 'tarn-insulated-bottle']) {
      expect((await page.request.post('/api/shop/cart', { data: { productId } })).status()).toBe(201);
    }
    await page.goto('/apps/shop/cart');
    const items = page.getByRole('list', { name: 'Cart items' });
    const beanie = items.getByRole('article', { name: 'Peak Beanie' });
    const bottle = items.getByRole('article', { name: 'Tarn Insulated Bottle' });
    const toast = page.getByRole('status').filter({ hasText: 'Removed' });

    await page.getByRole('button', { name: 'Remove Peak Beanie' }).click();
    await expect(toast).toHaveText(/Removed Peak Beanie from your cart\./);
    await expect(beanie).toBeHidden();
    await expect(page.getByRole('link', { name: 'Cart, 1 item' })).toBeVisible();

    await toast.getByRole('button', { name: 'Undo' }).click();
    await expect(beanie).toBeVisible();
    await expect(page.getByRole('link', { name: 'Cart, 2 items' })).toBeVisible();

    await page.getByRole('button', { name: 'Remove Tarn Insulated Bottle' }).click();
    await expect(toast).toContainText('Removed Tarn Insulated Bottle');
    // The toast lasts 5 seconds: give the assertion longer than that instead of sleeping.
    await expect(toast).toBeHidden({ timeout: 10_000 });

    await page.reload();
    await expect(beanie).toBeVisible();
    await expect(bottle).toBeHidden();
    await expect(items.getByRole('article')).toHaveCount(1);
  });
});
