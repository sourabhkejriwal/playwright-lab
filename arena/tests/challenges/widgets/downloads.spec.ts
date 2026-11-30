import { readFile } from 'node:fs/promises';
import type { Download, Locator, Page } from '@playwright/test';
import { test, expect } from '../../fixtures';

/** Clicks a button and returns the download it starts. */
async function downloadFrom(page: Page, button: Locator): Promise<Download> {
  const downloadPromise = page.waitForEvent('download');
  await button.click();
  return downloadPromise;
}

const text = async (download: Download) => readFile(await download.path(), 'utf8');

test.describe('widgets-downloads', () => {
  test('checks the name and contents of each download', async ({ page, account }) => {
    await page.goto('/apps/widgets/downloads');
    const exports = page.getByRole('region', { name: 'Exports' });

    const contacts = await downloadFrom(page, exports.getByRole('button', { name: 'Export contacts (CSV)' }));
    expect(contacts.suggestedFilename()).toBe('contacts.csv');
    const csv = await text(contacts);
    expect(csv.split('\n')[0]).toBe('name,email,company,city');
    expect(csv).toContain('Ada Lovelace,ada@example.test');

    const settings = await downloadFrom(
      page,
      exports.getByRole('button', { name: 'Export settings (JSON)' }),
    );
    expect(settings.suggestedFilename()).toBe('settings-export.json');
    expect(JSON.parse(await text(settings))).toMatchObject({ account: account.email, version: 2 });

    // The server names this file with today's UTC date.
    const notes = await downloadFrom(page, exports.getByRole('button', { name: "Download today's notes" }));
    const today = new Date().toISOString().slice(0, 10);
    expect(notes.suggestedFilename()).toBe(`meeting-notes-${today}.txt`);
    expect(await text(notes)).toContain(`Meeting notes, ${today}`);

    // This one starts about 2 s after the click; waitForEvent simply waits longer.
    const report = page.getByRole('region', { name: 'Annual report' });
    const reportPromise = page.waitForEvent('download');
    await report.getByRole('button', { name: 'Download annual report' }).click();
    await expect(report.getByRole('status')).toHaveText('Preparing the annual report…');
    await expect(report.getByRole('button', { name: 'Preparing…' })).toBeDisabled();
    const annual = await reportPromise;
    expect(annual.suggestedFilename()).toBe('annual-report.csv');
    expect((await text(annual)).trim().split('\n')).toHaveLength(5);
    await expect(report.getByRole('status')).toHaveText('Your annual report has downloaded.');
  });
});
