import { test, expect } from '../../fixtures';

test.describe('shop-load-more', () => {
  test('click Load more until every product is shown', async ({ page, account: _ }) => {
    await page.goto('/apps/shop');
    const items = page.getByRole('list', { name: 'Products' }).getByRole('listitem');
    const loadMore = page.getByRole('button', { name: 'Load more' });

    await expect(items).toHaveCount(12);
    let shown = 12;
    // isVisible() doesn't wait, which is what a loop condition needs; the assertion inside does the waiting.
    while (await loadMore.isVisible()) {
      await loadMore.click();
      shown = Math.min(shown + 12, 30);
      await expect(items).toHaveCount(shown);
    }

    await expect(items).toHaveCount(30);
    await expect(page.getByRole('status')).toHaveText('Showing 30 of 30 products');
    await expect(loadMore).toBeHidden();
  });
});
