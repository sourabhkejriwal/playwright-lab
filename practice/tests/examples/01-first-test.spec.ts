import { test, expect } from '@playwright/test';

// The simplest possible tests: open a page, find things the way a user sees them, check what's there.
test.describe('first steps', () => {
  test('the home page loads', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/arena/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Practice Playwright');
  });

  test('filter the challenge list', async ({ page }) => {
    await page.goto('/challenges');
    await page.getByLabel('difficulty').selectOption('hard');
    await page.getByRole('button', { name: 'Apply filters' }).click();

    // The filters live in the URL, and every card shown is a hard one.
    await expect(page).toHaveURL(/difficulty=hard/);
    // Each card is a list item with a heading. Cards also hold a nested list of skill tags, whose items would
    // match getByRole('listitem') too, so keep only the items that contain a heading.
    const cards = page
      .getByRole('list', { name: 'Challenges' })
      .getByRole('listitem')
      .filter({ has: page.getByRole('heading') });
    await expect(cards.first()).toBeVisible();
    for (const card of await cards.all()) {
      await expect(card).toContainText('hard');
    }
  });
});
