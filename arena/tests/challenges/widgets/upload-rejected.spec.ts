import { test, expect } from '../../fixtures';

test.describe('widgets-upload-rejected', () => {
  test('refuses the wrong type and oversized files', async ({ page, account: _ }) => {
    await page.goto('/apps/widgets/uploads');

    // The real input is hidden; a button opens the chooser. Catch the chooser and hand it the files.
    const chooserPromise = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Browse files' }).click();
    const chooser = await chooserPromise;
    expect(chooser.isMultiple()).toBe(true);
    await chooser.setFiles([
      { name: 'scan.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7 not really') },
      { name: 'huge.csv', mimeType: 'text/csv', buffer: Buffer.alloc(1024 * 1024 + 1, 'a') },
      { name: 'ok.txt', mimeType: 'text/plain', buffer: Buffer.from('fine\n') },
    ]);

    const uploaded = page.getByRole('region', { name: 'Uploaded files' });
    const alert = uploaded.getByRole('alert');
    await expect(alert.getByRole('listitem')).toHaveText([
      'scan.pdf: only .csv and .txt files are allowed.',
      'huge.csv: files must be 1 MB or smaller.',
    ]);
    const rows = uploaded.getByRole('table', { name: 'Uploaded files' }).getByRole('row');
    await expect(rows.filter({ hasText: 'ok.txt' })).toBeVisible();
    await expect(rows).toHaveCount(2); // the header row and ok.txt

    // The server applies the same rules, whatever the browser does.
    const res = await page.request.post('/api/widgets/uploads', {
      multipart: { file: { name: 'scan.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') } },
    });
    expect(res.status()).toBe(422);
    expect((await res.json()).error.code).toBe('unsupported_type');
  });
});
