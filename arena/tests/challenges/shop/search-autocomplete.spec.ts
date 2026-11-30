import { test, expect } from '../../fixtures';

test.describe('shop-search-autocomplete', () => {
  test('pick a suggestion with the keyboard', async ({ page, account: _ }) => {
    await page.goto('/apps/shop');
    const search = page.getByRole('combobox', { name: 'Search products' });
    const suggestions = page.getByRole('listbox', { name: 'Suggestions' });

    await search.fill('trek');
    // Suggestions arrive after a debounce and a request: assertions retry until they do.
    await expect(suggestions).toBeVisible();
    await expect(search).toHaveAttribute('aria-expanded', 'true');
    await expect(suggestions.getByRole('option')).toHaveCount(3);

    await search.press('ArrowDown');
    await search.press('ArrowDown');
    const picked = suggestions.getByRole('option', { name: 'Trekker Low Hiker' });
    await expect(picked).toHaveAttribute('aria-selected', 'true');
    // Focus stays in the input; aria-activedescendant points at the highlighted option.
    await expect(search).toBeFocused();
    await expect(search).toHaveAttribute('aria-activedescendant', (await picked.getAttribute('id'))!);

    await search.press('Enter');
    await expect(page).toHaveURL(/\/apps\/shop\/products\/trekker-low-hiker$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Trekker Low Hiker');
  });

  test('Escape closes the suggestions', async ({ page, account: _ }) => {
    await page.goto('/apps/shop');
    const search = page.getByRole('combobox', { name: 'Search products' });
    await search.fill('boot');
    await expect(page.getByRole('listbox', { name: 'Suggestions' })).toBeVisible();
    await search.press('Escape');
    await expect(page.getByRole('listbox', { name: 'Suggestions' })).toBeHidden();
    await expect(search).toHaveAttribute('aria-expanded', 'false');
  });
});
