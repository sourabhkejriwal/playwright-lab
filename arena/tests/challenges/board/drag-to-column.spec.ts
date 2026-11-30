import { test, expect } from '../../fixtures';

test.describe('board-drag-to-column', () => {
  test('a card dragged to another column stays there after a reload', async ({ page, account: _ }) => {
    await page.goto('/apps/board');
    const todo = page.getByRole('region', { name: 'To do' });
    const inProgress = page.getByRole('region', { name: 'In progress' });
    const card = todo.getByRole('article', { name: 'Fix password reset link expiring early' });
    await expect(inProgress.getByRole('article')).toHaveCount(3);

    // Start waiting for the save before the drag, so the response cannot slip past unnoticed.
    const saved = page.waitForResponse(
      (res) => res.url().includes('/api/board/tasks/') && res.url().endsWith('/move'),
    );
    await card.dragTo(inProgress);
    expect((await saved).ok()).toBeTruthy();

    await expect(
      inProgress.getByRole('article', { name: 'Fix password reset link expiring early' }),
    ).toBeVisible();
    await expect(inProgress.getByRole('article')).toHaveCount(4);
    await expect(page.getByRole('status', { name: 'Sync status' })).toHaveText('All changes saved');

    // The order lives on the server, not just in the page.
    await page.reload();
    await expect(
      inProgress.getByRole('article', { name: 'Fix password reset link expiring early' }),
    ).toBeVisible();
    await expect(todo.getByRole('article')).toHaveCount(3);
  });
});
