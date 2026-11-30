import { test, expect } from '../../fixtures';

test.describe('api-seed-then-ui', () => {
  test('set up data through the API, check it in the browser', async ({ page, account: _ }) => {
    // Arrange through the API: fast, and independent of the UI under test.
    const res = await page.request.post('/api/board/tasks', {
      data: {
        title: 'Seeded through the API',
        status: 'review',
        labels: ['api'],
        assignee: 'ava',
        priority: 'urgent',
      },
    });
    expect(res.status()).toBe(201);
    const { key } = await res.json();

    // Assert through the UI: the same session cookie means the page sees the same board.
    await page.goto('/apps/board');
    const review = page.getByRole('region', { name: 'Review' });
    const card = review.getByRole('article', { name: 'Seeded through the API' });
    await expect(card).toBeVisible();
    await expect(card).toContainText(key);
    await expect(card).toContainText('Urgent');
    await expect(card).toContainText('Assigned to Ava Lindqvist');
    await expect(review.getByRole('article')).toHaveCount(3);

    // The custom label shows up as a filter option, and filtering by it finds the task.
    await page.getByLabel('Filter by label').selectOption('api');
    await expect(page.getByRole('article')).toHaveCount(1);
    await expect(page).toHaveURL(/label=api/);
  });
});
