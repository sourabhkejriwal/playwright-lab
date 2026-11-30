import { test, expect } from '../../fixtures';

test.describe('board-inline-rename', () => {
  test('rename with Enter, cancel with Escape', async ({ page, account: _ }) => {
    await page.goto('/apps/board');
    const title = page.getByRole('heading', { name: 'Write onboarding checklist copy' });

    await title.dblclick();
    const input = page.getByRole('textbox', { name: 'Task title' });
    await expect(input).toBeFocused();
    await input.fill('Write onboarding checklist');
    const saved = page.waitForResponse((res) => res.request().method() === 'PATCH' && res.ok());
    await input.press('Enter');
    await saved;
    await expect(page.getByRole('article', { name: 'Write onboarding checklist' })).toBeVisible();
    await expect(input).toBeHidden();

    // Escape throws the edit away.
    await page.getByRole('heading', { name: 'Write onboarding checklist' }).dblclick();
    await input.fill('This should not stick');
    await input.press('Escape');
    await expect(page.getByRole('article', { name: 'Write onboarding checklist' })).toBeVisible();
    await expect(page.getByRole('article', { name: 'This should not stick' })).toHaveCount(0);

    await page.reload();
    await expect(page.getByRole('article', { name: 'Write onboarding checklist' })).toBeVisible();
  });
});
