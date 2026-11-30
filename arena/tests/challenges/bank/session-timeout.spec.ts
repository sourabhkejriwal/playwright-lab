import { test, expect } from '../../fixtures';

test.describe('bank-session-timeout', () => {
  test('stays signed in when the warning appears', async ({ page, account: _ }) => {
    // ?idle=3 brings the warning forward from 2 minutes to 3 seconds.
    await page.goto('/apps/bank?idle=3');
    const dialog = page.getByRole('dialog', { name: 'Are you still there?' });

    // No sleep: the assertion retries until the dialog shows up (or the expect timeout passes).
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('timer')).toHaveText(/^\d+ seconds?$/);
    const stay = dialog.getByRole('button', { name: 'Stay signed in' });
    await expect(stay).toBeFocused();

    await stay.click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('status')).toHaveText('You are still signed in.');
    await expect(page).toHaveURL(/\/apps\/bank\?idle=3$/);
    expect((await page.request.get('/api/auth/me')).ok()).toBeTruthy();
  });

  test('bonus: signs out when the countdown runs out (with page.clock)', async ({ page, account: _ }) => {
    // Install the fake clock before the page loads, so its timers are under the test's control.
    await page.clock.install();
    await page.goto('/apps/bank');
    // The timer starts when the dashboard becomes interactive; wait for that before moving time.
    await expect(page.getByRole('button', { name: 'Show balances' })).toBeEnabled();

    await page.clock.runFor('02:00');
    const dialog = page.getByRole('dialog', { name: 'Are you still there?' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('timer')).toHaveText('60 seconds');

    await page.clock.runFor('00:30');
    await expect(dialog.getByRole('timer')).toHaveText('30 seconds');

    await page.clock.runFor('00:30');
    await expect(page).toHaveURL(/\/login\?next=%2Fapps%2Fbank$/);
    expect((await page.request.get('/api/auth/me')).status()).toBe(401);
  });
});
