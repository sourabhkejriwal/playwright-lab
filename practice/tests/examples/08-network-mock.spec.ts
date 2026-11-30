import { test, expect } from '../../support/fixtures';

// page.route() answers the browser's requests yourself, to test states that are hard to produce for real.
test.describe('mocking the network', () => {
  test('the shop shows an empty state when no products come back', async ({ page, account: _ }) => {
    // Set the route up before the page asks for products.
    await page.route('**/api/shop/products?*', (route) =>
      route.fulfill({ json: { items: [], page: 1, pageSize: 12, total: 0 } }),
    );
    await page.goto('/apps/shop');
    await expect(page.getByRole('heading', { name: 'No products match' })).toBeVisible();
  });
});
