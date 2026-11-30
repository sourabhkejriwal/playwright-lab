import { test, expect } from '../../fixtures';

test.describe('shop-submit-review', () => {
  test('rate with the star radios and see the review in the list', async ({ page, account }) => {
    await page.goto('/apps/shop/products/aurora-2-tent');
    const form = page.getByRole('form', { name: 'Write a review' });
    const text = 'Pitched it in the rain in five minutes flat.';

    await form.getByRole('button', { name: 'Submit review' }).click();
    await expect(form.getByText('Choose a rating')).toBeVisible();

    await form.getByRole('radio', { name: '4 stars' }).check();
    await form.getByLabel('Your review').fill(text);
    await form.getByRole('button', { name: 'Submit review' }).click();

    await expect(page.getByRole('status')).toHaveText('Thanks! Your review has been posted.');
    const first = page.getByRole('list', { name: 'Reviews' }).getByRole('listitem').first();
    await expect(first).toContainText('Your review');
    await expect(first).toContainText(account.name);
    await expect(first).toContainText(text);
    await expect(first.getByRole('img', { name: 'Rated 4 out of 5' })).toBeVisible();
  });
});
