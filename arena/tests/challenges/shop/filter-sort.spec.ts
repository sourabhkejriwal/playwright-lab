import { test, expect } from '../../fixtures';
import type { Locator } from '@playwright/test';

/** "$1,234.00" → 1234 for every price in the list. */
async function prices(list: Locator): Promise<number[]> {
  const texts = await list.getByTestId('price').allTextContents();
  return texts.map((t) => Number(t.replace(/[^0-9.]/g, '')));
}

test.describe('shop-filter-sort', () => {
  test('footwear in stock, sorted by price both ways', async ({ page, account: _ }) => {
    await page.goto('/apps/shop');
    const results = page.getByRole('list', { name: 'Products' });
    const count = page.getByRole('status');

    await page.getByRole('checkbox', { name: 'Footwear' }).check();
    await page.getByRole('checkbox', { name: 'In stock only' }).check();
    await page.getByLabel('Sort by').selectOption({ label: 'Price: low to high' });

    // allTextContents() reads once and doesn't retry, so first wait until the list has settled.
    await expect(count).toHaveText('Showing 5 of 5 products');
    await expect(results.getByTestId('price').first()).toHaveText('$49.00');
    const ascending = await prices(results);
    expect(ascending).toHaveLength(5);
    expect(ascending).toEqual([...ascending].sort((a, b) => a - b));

    await page.getByLabel('Sort by').selectOption({ label: 'Price: high to low' });
    await expect(results.getByTestId('price').first()).toHaveText('$159.00');
    const descending = await prices(results);
    expect(descending).toEqual([...descending].sort((a, b) => b - a));

    await expect(page).toHaveURL(/category=footwear/);
    await expect(page).toHaveURL(/inStock=true/);
  });
});
