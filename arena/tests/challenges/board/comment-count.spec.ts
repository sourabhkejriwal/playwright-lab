import { test, expect } from '../../fixtures';

test.describe('board-comment-count', () => {
  test('a new comment raises the count in the drawer and on the card', async ({ page, account: _ }) => {
    await page.goto('/apps/board');
    const card = page.getByRole('article', { name: 'Redesign pricing page hero' });
    await expect(card).toContainText('1 comment');

    await card.getByRole('button', { name: 'WEB-5 details' }).click();
    const drawer = page.getByRole('dialog', { name: 'Redesign pricing page hero' });
    await expect(drawer.getByRole('heading', { name: 'Comments (1)' })).toBeVisible();
    await expect(page).toHaveURL(/task=WEB-5/);

    await drawer.getByLabel('Add a comment').fill('Looks great, ship it.');
    await drawer.getByRole('button', { name: 'Post comment' }).click();
    await expect(drawer.getByRole('heading', { name: 'Comments (2)' })).toBeVisible();
    await expect(drawer.getByRole('list', { name: 'Comments' }).getByRole('listitem').last()).toContainText(
      'Looks great, ship it.',
    );

    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await expect(card).toContainText('2 comments');
  });
});
