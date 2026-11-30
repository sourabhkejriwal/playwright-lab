import { test, expect } from '../../fixtures';

test.describe('widgets-flaky-retry', () => {
  test('retries through the UI until the rates load', async ({ page, account: _ }) => {
    await page.goto('/apps/widgets/network');
    const rates = page.getByRole('region', { name: 'Exchange rates' });

    // The automatic first load fails.
    await expect(rates.getByRole('alert')).toContainText("Couldn't load exchange rates");

    // toPass() re-runs the whole block until it passes: click Retry, then give the table a second to show.
    await expect(async () => {
      await rates.getByRole('button', { name: 'Retry' }).click({ timeout: 2_000 });
      await expect(rates.getByRole('table')).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 15_000 });

    await expect(rates.getByRole('status')).toHaveText('Rates loaded after 3 attempts.');
    await expect(rates.getByRole('row').filter({ hasText: 'USD' })).toContainText('1.0842');
  });

  test('retries the API until it answers 200', async ({ page, account: _ }) => {
    const url = '/api/widgets/flaky?key=api-check';
    const first = await page.request.get(url);
    expect(first.status()).toBe(503);
    expect((await first.json()).error.code).toBe('service_unavailable');

    let body: { attempt?: number } = {};
    await expect(async () => {
      const res = await page.request.get(url);
      expect(res.status()).toBe(200);
      body = await res.json();
    }).toPass({ intervals: [250, 500, 1_000], timeout: 10_000 });
    expect(body.attempt).toBe(3);
  });
});
