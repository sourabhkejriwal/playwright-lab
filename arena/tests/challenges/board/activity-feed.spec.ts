import { test, expect } from '../../fixtures';

test.describe('board-activity-feed', () => {
  test('wait for the slow feed, then for it to show your own change', async ({ page, account: _ }) => {
    await page.goto('/apps/board');
    const activity = page.getByRole('region', { name: 'Activity' });
    const items = activity.getByRole('list', { name: 'Recent activity' }).getByRole('listitem');

    // The feed takes about 1.5 s. A web-first assertion simply waits for it; no sleeps needed.
    await expect(activity.getByRole('status')).toHaveText('Loading activity…');
    await expect(items.first()).toContainText('Kenji Mori commented on WEB-6');
    await expect(activity.getByRole('status')).toHaveCount(0);

    // A change reloads the feed. Waiting for that response is another way to sync with the page.
    const feed = page.waitForResponse('**/api/board/activity');
    await page.getByRole('button', { name: 'Actions for WEB-2' }).click();
    await page.getByRole('menuitem', { name: 'Move to Done' }).click();
    await feed;
    await expect(items.first()).toContainText('moved WEB-2 to Done');
    await expect(page.getByRole('region', { name: 'Done' }).getByRole('article')).toHaveCount(4);
  });
});
