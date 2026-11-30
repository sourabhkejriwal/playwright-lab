import { test, expect } from '../../fixtures';

test.describe('board-delete-undo', () => {
  test('undo brings a deleted task back; without undo it stays gone', async ({ page, account: _ }) => {
    await page.goto('/apps/board');
    const todo = page.getByRole('region', { name: 'To do' });
    const toast = page.getByRole('status', { name: 'Notifications' });

    await page.getByRole('button', { name: 'Actions for WEB-3' }).click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    await expect(todo.getByRole('article', { name: 'Add dark mode toggle to settings' })).toHaveCount(0);
    await expect(toast).toContainText('Deleted WEB-3.');

    await toast.getByRole('button', { name: 'Undo' }).click();
    await expect(toast).toHaveText('Restored WEB-3.');
    await expect(todo.getByRole('article', { name: 'Add dark mode toggle to settings' })).toBeVisible();

    // This time let the toast run out: it disappears after 5 seconds, which is within the timeout we give.
    await page.getByRole('button', { name: 'Actions for WEB-4' }).click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    await expect(toast).toContainText('Deleted WEB-4.');
    await expect(toast.getByRole('button', { name: 'Undo' })).toBeHidden({ timeout: 8_000 });

    await page.reload();
    await expect(todo.getByRole('article', { name: 'Add dark mode toggle to settings' })).toBeVisible();
    await expect(
      todo.getByRole('article', { name: 'Upgrade build tooling to the latest major' }),
    ).toHaveCount(0);
    await expect(todo.getByRole('article')).toHaveCount(3);
  });
});
