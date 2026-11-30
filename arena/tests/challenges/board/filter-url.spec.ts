import { test, expect } from '../../fixtures';

test.describe('board-filter-url', () => {
  test('filters come from the URL and go back into it', async ({ page, account: _ }) => {
    // Deep link straight into a filtered board.
    await page.goto('/apps/board?label=bug');
    await expect(page.getByLabel('Filter by label')).toHaveValue('bug');
    await expect(page.getByRole('article')).toHaveCount(3);
    await expect(page.getByText('Showing 3 of 12 tasks')).toBeVisible();

    // Now drive the filters from the UI and watch the query string follow.
    await page.getByRole('button', { name: 'Clear filters' }).click();
    await expect(page).toHaveURL(/\/apps\/board$/);
    await expect(page.getByRole('article')).toHaveCount(12);

    await page.getByLabel('Assigned to').selectOption({ label: 'Priya Raman' });
    await expect(page).toHaveURL(/assignee=priya/);
    await expect(page.getByRole('article')).toHaveText([
      /Checkout button unresponsive on Safari/,
      /Search results/,
    ]);

    await page.getByRole('searchbox', { name: 'Search tasks' }).fill('safari');
    await expect(page).toHaveURL(/assignee=priya&q=safari/);
    await expect(page.getByRole('article')).toHaveCount(1);

    // The URL is the state: reloading keeps the same view.
    await page.reload();
    await expect(page.getByRole('searchbox', { name: 'Search tasks' })).toHaveValue('safari');
    await expect(page.getByRole('article', { name: 'Checkout button unresponsive on Safari' })).toBeVisible();
  });
});
