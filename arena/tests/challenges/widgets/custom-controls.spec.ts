import { test, expect } from '../../fixtures';

test.describe('widgets-custom-controls', () => {
  test('drives a date picker, slider, switch and custom select', async ({ page, account: _ }) => {
    // Fix "today" before the page loads, so which dates are in the past never depends on the real date.
    await page.clock.setFixedTime(new Date('2026-03-10T10:00:00'));
    await page.goto('/apps/widgets/forms');
    const prefs = page.getByRole('region', { name: 'Delivery preferences' });

    await prefs.getByRole('button', { name: 'Choose date' }).click();
    const calendar = page.getByRole('dialog', { name: 'Choose delivery date' });
    await expect(calendar.getByRole('heading')).toHaveText('March 2026');
    await expect(calendar.getByRole('button', { name: '9 March 2026', exact: true })).toBeDisabled();
    await expect(calendar.getByRole('button', { name: 'Previous month' })).toBeDisabled();
    await calendar.getByRole('button', { name: 'Next month' }).click();
    await expect(calendar.getByRole('heading')).toHaveText('April 2026');
    await calendar.getByRole('button', { name: '15 April 2026', exact: true }).click();
    await expect(calendar).toBeHidden();
    await expect(prefs.getByLabel('Delivery date')).toHaveValue('2026-04-15');

    // fill() sets a range input's value and fires the input event, like dragging the thumb would.
    await prefs.getByLabel('Monthly budget').fill('320');
    await expect(prefs.getByText('€320 per month')).toBeVisible();

    const notifications = prefs.getByRole('switch', { name: 'Email notifications' });
    await expect(notifications).not.toBeChecked();
    await notifications.click();
    await expect(notifications).toBeChecked();

    const speed = prefs.getByRole('combobox', { name: 'Shipping speed' });
    await speed.click();
    await page.getByRole('option', { name: 'Express (1–2 days)' }).click();
    await expect(speed).toHaveText('Express (1–2 days)');

    await prefs.getByRole('button', { name: 'Save preferences' }).click();
    await expect(prefs.getByRole('status')).toHaveText(
      'Saved: delivery on 2026-04-15, budget €320 per month, email notifications on, shipping Express (1–2 days).',
    );
  });
});
