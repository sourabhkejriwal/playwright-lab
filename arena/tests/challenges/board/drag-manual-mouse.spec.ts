import { test, expect } from '../../fixtures';

test.describe('board-drag-manual-mouse', () => {
  test('drop a card above a specific card with low-level mouse moves', async ({ page, account: _ }) => {
    await page.goto('/apps/board');
    const done = page.getByRole('region', { name: 'Done' });
    const source = page
      .getByRole('region', { name: 'Review' })
      .getByRole('article', { name: 'Search results ignore accents' });
    const target = done.getByRole('article', { name: 'Set up error monitoring alerts' });
    await expect(done.getByRole('article').first()).toHaveAccessibleName('Set up error monitoring alerts');

    const from = await source.boundingBox();
    const to = await target.boundingBox();
    if (!from || !to) throw new Error('Both cards must be on screen');

    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    // A small first move gets past the board's drag threshold; then glide to the top quarter of the target
    // card, which means "drop above it". `steps` sends the intermediate pointermove events a real hand would.
    await page.mouse.move(from.x + from.width / 2 + 10, from.y + from.height / 2 + 10);
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 4, { steps: 12 });
    const saved = page.waitForResponse((res) => res.url().endsWith('/move') && res.ok());
    await page.mouse.up();
    await saved;

    const cards = done.getByRole('article');
    await expect(cards).toHaveCount(4);
    await expect(cards.nth(0)).toHaveAccessibleName('Search results ignore accents');
    await expect(cards.nth(1)).toHaveAccessibleName('Set up error monitoring alerts');

    await page.reload();
    await expect(cards.nth(0)).toHaveAccessibleName('Search results ignore accents');
    await expect(page.getByRole('region', { name: 'Review' }).getByRole('article')).toHaveCount(1);
  });
});
