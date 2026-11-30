import { test, expect } from '../../fixtures';

// Matches the products list (with its query string) but not /api/shop/products/{id}.
const PRODUCTS = '**/api/shop/products?*';

test.describe('shop-mock-products-api', () => {
  test('empty and error states, then recovery', async ({ page, account: _ }) => {
    // Routes must be in place before the page makes the request, so set them up before goto().
    await page.route(PRODUCTS, (route) =>
      route.fulfill({ json: { items: [], page: 1, pageSize: 12, total: 0 } }),
    );
    await page.goto('/apps/shop');
    await expect(page.getByRole('heading', { name: 'No products match' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Clear filters' })).toBeVisible();

    await page.unroute(PRODUCTS);
    await page.route(PRODUCTS, (route) =>
      route.fulfill({ status: 500, json: { error: { code: 'internal', message: 'Boom' } } }),
    );
    await page.reload();
    await expect(page.getByRole('alert')).toContainText('couldn’t load products');
    const retry = page.getByRole('button', { name: 'Try again' });
    await expect(retry).toBeVisible();

    // Let real requests through again and recover.
    await page.unroute(PRODUCTS);
    await retry.click();
    await expect(page.getByRole('status')).toHaveText('Showing 12 of 30 products');
    await expect(page.getByRole('alert')).toBeHidden();
  });
});
