import { test, expect } from '../../fixtures';

test.describe('widgets-popup-message', () => {
  test('a popup posts the chosen address back to its opener', async ({ page, account: _ }) => {
    await page.goto('/apps/widgets/tabs');
    const checkout = page.getByRole('region', { name: 'Checkout' });

    // 'popup' fires on the opener for window.open() and target=_blank alike.
    const popupPromise = page.waitForEvent('popup');
    await checkout.getByRole('button', { name: 'Choose delivery address' }).click();
    const popup = await popupPromise;
    await expect(popup.getByRole('heading', { name: 'Address book' })).toBeVisible();

    // The popup closes itself shortly after posting the message: listen for that before clicking.
    const closed = popup.waitForEvent('close');
    await popup.getByRole('button', { name: 'Use Office address' }).click();
    await closed;
    expect(popup.isClosed()).toBe(true);

    await expect(checkout.getByRole('status')).toHaveText(
      'Delivering to Office: 22 Canal Street, Leeds LS1 4AB',
    );
  });
});
