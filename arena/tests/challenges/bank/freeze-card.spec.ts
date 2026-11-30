import { test, expect } from '../../fixtures';

test.describe('bank-freeze-card', () => {
  test('freezes the card and saves a new spending limit', async ({ page, account: _ }) => {
    await page.goto('/apps/bank/cards');
    const freeze = page.getByRole('switch', { name: 'Freeze card' });
    const limit = page.getByLabel('Monthly spending limit');

    await expect(freeze).not.toBeChecked();
    await freeze.click();
    // toBeChecked() reads aria-checked on a role="switch".
    await expect(freeze).toBeChecked();
    await expect(page.getByRole('status')).toContainText('Your card is frozen');
    await expect(page.getByRole('img', { name: /frozen/ })).toBeVisible();

    // fill() sets a range input's value and fires the input event, like dragging the thumb.
    await limit.fill('2500');
    await page.getByRole('button', { name: 'Save limit' }).click();
    await expect(page.getByRole('status')).toHaveText('Spending limit saved: $2,500 per month.');

    await page.reload();
    await expect(freeze).toBeChecked();
    await expect(limit).toHaveValue('2500');
  });
});
