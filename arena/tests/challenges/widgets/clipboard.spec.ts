import { test, expect } from '../../fixtures';

test.describe('widgets-clipboard', () => {
  // Reading the clipboard needs permission; only Chromium lets Playwright grant these two.
  test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

  test('copies the referral link', async ({ page, browserName, account: _ }) => {
    test.skip(browserName !== 'chromium', 'Clipboard permissions can only be granted in Chromium.');
    await page.goto('/apps/widgets/forms');
    const invite = page.getByRole('region', { name: 'Invite friends' });

    await invite.getByRole('button', { name: 'Copy link' }).click();
    await expect(invite.getByRole('status')).toHaveText('Copied!');

    // Read it back the way a page would.
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toBe('https://arena.example.test/r/WIDGET-42');
    await expect(invite.getByLabel('Referral link')).toHaveValue(copied);
  });
});
