import { readFile } from 'node:fs/promises';
import { test, expect } from '../../fixtures';
import type { Page } from '@playwright/test';

/** Clicks "Download CSV" and returns the downloaded file's name and lines. */
async function downloadCsv(page: Page): Promise<{ name: string; lines: string[] }> {
  // Start waiting for the download before the click that triggers it.
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download CSV' }).click();
  const download = await downloadPromise;
  const text = await readFile(await download.path(), 'utf8');
  return { name: download.suggestedFilename(), lines: text.trimEnd().split(/\r?\n/) };
}

test.describe('bank-download-csv', () => {
  test('downloads every transaction, then only credits', async ({ page, account: _ }) => {
    await page.goto('/apps/bank/transactions');

    const all = await downloadCsv(page);
    expect(all.name).toMatch(/^tidepool-transactions-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(all.lines[0]).toBe('Date,Description,Category,Account,Type,Amount,Note');
    expect(all.lines).toHaveLength(36);
    expect(
      all.lines.some((l) =>
        /^\d{4}-\d{2}-\d{2},Kiln Street Ceramics,Shopping,Everyday Checking,debit,-58\.00,$/.test(l),
      ),
    ).toBe(true);

    // The export follows the filters on screen.
    await page.getByRole('radio', { name: 'Credits' }).check();
    await expect(page.getByRole('status')).toHaveText('Showing 1–8 of 8 transactions');
    const credits = await downloadCsv(page);
    const rows = credits.lines.slice(1);
    expect(rows).toHaveLength(8);
    for (const row of rows) expect(row.split(',')[4]).toBe('credit');
  });
});
